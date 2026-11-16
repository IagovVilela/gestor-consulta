import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PortalTokenService, PortalTokenPayload } from './portal-token.service';
import { AgendarDto } from './dto/agendar.dto';
import { AcessarDto } from './dto/acessar.dto';
import { AlterarConsultaDto } from './dto/alterar-consulta.dto';
import { VerificarOtpDto } from './dto/verificar-otp.dto';
import { ConsentDto } from './dto/consent.dto';
import { FormResponseDto } from './dto/form-response.dto';
import { NpsDto } from './dto/nps.dto';
import { SlotsService } from '../../common/services/slots.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import {
  generateOtpCode,
  hashCpf,
  hashOtpCode,
  timingSafeEqualHex,
} from './otp.util';
import * as crypto from 'crypto';

const STATUS_ABERTOS = ['AGENDADA', 'CONFIRMADA'] as const;
const OTP_TTL_MS = 10 * 60_000;
const GENERIC_OTP_MSG =
  'Se os dados estiverem corretos, enviamos um código de verificação.';

@Injectable()
export class PortalService {
  private readonly logger = new Logger(PortalService.name);

  constructor(
    private prisma: PrismaService,
    private tokens: PortalTokenService,
    private slots: SlotsService,
    private flags: FeatureFlagsService,
  ) {}

  async getClinica(slug: string) {
    const clinica = await this.findClinica(slug);
    const profissionais = await this.prisma.profissionais.findMany({
      where: { clinicaId: clinica.id, active: true },
      include: { especialidades: true },
      orderBy: { nomeCompleto: 'asc' },
    });
    const otpEnabled = await this.flags.isEnabled(clinica.id, 'portal_otp');

    return {
      nome: clinica.nome,
      telefone: clinica.telefone,
      endereco: clinica.endereco,
      logoUrl: clinica.logoUrl,
      corPrimaria: clinica.corPrimaria,
      corSecundaria: clinica.corSecundaria,
      otpEnabled,
      profissionais: profissionais.map((profissional) => ({
        id: profissional.id,
        nome: profissional.nomeCompleto,
        crm: profissional.crm,
        especialidade: profissional.especialidades?.nome || null,
      })),
    };
  }

  /**
   * Painel TV da recepção — público por slug, sem PII sensível.
   * Exibe apenas nome abreviado do paciente e profissional.
   */
  async tvPanel(slug: string) {
    const clinica = await this.findClinica(slug);
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date();
    end.setHours(23, 59, 59, 999);

    const consultas = await this.prisma.consultas.findMany({
      where: {
        clinicaId: clinica.id,
        archived: false,
        dataHora: { gte: start, lte: end },
        status: {
          in: ['CHEGOU', 'EM_ESPERA', 'EM_ATENDIMENTO', 'CONFIRMADA'],
        },
      },
      include: {
        pacientes: { select: { nome: true } },
        profissionais: { select: { nomeCompleto: true } },
        resource: { select: { name: true } },
        appointment_type: { select: { name: true, color: true } },
      },
      orderBy: [{ status: 'asc' }, { dataHora: 'asc' }],
    });

    const toItem = (c: (typeof consultas)[number]) => ({
      id: c.id,
      paciente: this.abbreviateName(c.pacientes?.nome || 'Paciente'),
      profissional: c.profissionais?.nomeCompleto || '—',
      sala: c.resource?.name || null,
      tipo: c.appointment_type?.name || 'Consulta',
      cor: c.appointment_type?.color || null,
      horario: c.dataHora.toISOString(),
      status: c.status,
    });

    const emAtendimento = consultas
      .filter((c) => c.status === 'EM_ATENDIMENTO')
      .map(toItem);
    const emEspera = consultas
      .filter((c) => c.status === 'EM_ESPERA' || c.status === 'CHEGOU')
      .map(toItem);
    const proximos = consultas
      .filter((c) => c.status === 'CONFIRMADA')
      .slice(0, 8)
      .map(toItem);

    // “Chamada” atual: primeiro em atendimento; senão o primeiro da espera
    const chamada = emAtendimento[0] || null;

    return {
      clinica: {
        nome: clinica.nome,
        logoUrl: clinica.logoUrl,
        corPrimaria: clinica.corPrimaria || '#0F766E',
        corSecundaria: clinica.corSecundaria || '#134E4A',
      },
      serverTime: new Date().toISOString(),
      chamada,
      emAtendimento,
      emEspera,
      proximos,
    };
  }

  private abbreviateName(fullName: string): string {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'Paciente';
    if (parts.length === 1) return parts[0];
    const first = parts[0];
    const lastInitial = parts[parts.length - 1].charAt(0).toUpperCase();
    return `${first} ${lastInitial}.`;
  }

  async horarios(slug: string, profissionalId: string, data: string, ignoreConsultaId?: string) {
    const clinica = await this.findClinica(slug);
    await this.findProfissional(clinica.id, profissionalId);
    const dia = this.parseData(data);
    const slots = await this.slotsDisponiveis(
      clinica.id,
      profissionalId,
      dia,
      ignoreConsultaId,
    );
    return { horarios: slots };
  }

  async agendar(slug: string, dto: AgendarDto) {
    const clinica = await this.findClinica(slug);
    const profissional = await this.findProfissional(clinica.id, dto.profissionalId);
    const quando = this.combinar(dto.data, dto.hora);
    await this.assertHorarioLivre(profissional.id, quando);

    const paciente = await this.resolverPaciente(clinica.id, dto, profissional.id);

    const consulta = await this.prisma.consultas.create({
      data: {
        id: crypto.randomUUID(),
        pacienteId: paciente.id,
        profissionalId: profissional.id,
        clinicaId: clinica.id,
        dataHora: quando,
        status: 'AGENDADA',
        observacoes: dto.observacoes?.trim() || null,
        porConvenio: false,
        updatedAt: new Date(),
      },
      include: {
        profissionais: { include: { especialidades: true } },
      },
    });

    return {
      token: this.tokens.sign(paciente.id, clinica.id),
      paciente: { nome: paciente.nome },
      consulta: this.toPublicConsulta(consulta),
    };
  }

  async acessar(slug: string, dto: AcessarDto) {
    const clinica = await this.findClinica(slug);
    const otpRequired = await this.flags.isEnabled(clinica.id, 'portal_otp');
    const paciente = await this.findPacientePorCpf(dto.cpf);

    if (
      !paciente ||
      !(await this.pacienteNaClinica(
        paciente.id,
        clinica.id,
        paciente.clinicaId,
      ))
    ) {
      if (otpRequired) {
        // Anti-enumeração: mesma resposta genérica
        return { requiresOtp: true, message: GENERIC_OTP_MSG };
      }
      throw new NotFoundException(
        'Não encontramos um cadastro com esses dados nesta clínica.',
      );
    }

    try {
      this.assertNascimento(paciente.dataNascimento, dto.dataNascimento);
    } catch {
      if (otpRequired) {
        return { requiresOtp: true, message: GENERIC_OTP_MSG };
      }
      throw new BadRequestException(
        'Data de nascimento não confere com o cadastro.',
      );
    }

    if (!paciente.dataNascimento) {
      await this.prisma.pacientes.update({
        where: { id: paciente.id },
        data: {
          dataNascimento: this.parseDateOnly(dto.dataNascimento),
          updatedAt: new Date(),
        },
      });
    }

    if (otpRequired) {
      const code = generateOtpCode();
      const salt = clinica.id;
      const cpfHash = hashCpf(dto.cpf, salt);
      await this.prisma.patient_otps.updateMany({
        where: { clinicaId: clinica.id, cpfHash, active: true },
        data: { active: false },
      });
      await this.prisma.patient_otps.create({
        data: {
          id: crypto.randomUUID(),
          clinicaId: clinica.id,
          cpfHash,
          pacienteId: paciente.id,
          codeHash: hashOtpCode(code, salt),
          channel: paciente.telefone ? 'SMS' : 'EMAIL',
          expiresAt: new Date(Date.now() + OTP_TTL_MS),
        },
      });
      this.logger.log(
        `OTP gerado para paciente ${paciente.id.slice(0, 8)}… (dry-run)`,
      );
      const payload: Record<string, unknown> = {
        requiresOtp: true,
        message: GENERIC_OTP_MSG,
      };
      if (process.env.NODE_ENV !== 'production') {
        payload.debugCode = code;
      }
      return payload;
    }

    const consultas = await this.listarConsultas(paciente.id, clinica.id);
    return {
      token: this.tokens.sign(paciente.id, clinica.id),
      paciente: { nome: paciente.nome },
      consultas,
    };
  }

  async verificarOtp(slug: string, dto: VerificarOtpDto) {
    const clinica = await this.findClinica(slug);
    const salt = clinica.id;
    const cpfHash = hashCpf(dto.cpf, salt);
    const otp = await this.prisma.patient_otps.findFirst({
      where: {
        clinicaId: clinica.id,
        cpfHash,
        active: true,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Resposta uniforme em falha (anti-enumeração)
    const fail = () => {
      throw new BadRequestException('Código inválido ou expirado.');
    };

    if (!otp || !otp.pacienteId) {
      fail();
    }

    if (otp!.attempts >= otp!.maxAttempts) {
      await this.prisma.patient_otps.update({
        where: { id: otp!.id },
        data: { active: false },
      });
      fail();
    }

    const ok = timingSafeEqualHex(
      otp!.codeHash,
      hashOtpCode(dto.code, salt),
    );
    if (!ok) {
      await this.prisma.patient_otps.update({
        where: { id: otp!.id },
        data: { attempts: otp!.attempts + 1 },
      });
      fail();
    }

    await this.prisma.patient_otps.update({
      where: { id: otp!.id },
      data: { consumedAt: new Date(), active: false },
    });

    const paciente = await this.prisma.pacientes.findUnique({
      where: { id: otp!.pacienteId! },
    });
    if (!paciente) fail();

    const consultas = await this.listarConsultas(paciente!.id, clinica.id);
    return {
      token: this.tokens.sign(paciente!.id, clinica.id),
      paciente: { nome: paciente!.nome },
      consultas,
    };
  }

  async recordConsent(slug: string, auth: string | undefined, dto: ConsentDto) {
    const { clinica, pacienteId } = await this.sessao(slug, auth);
    return this.prisma.consent_records.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: clinica.id,
        pacienteId,
        type: dto.type,
        version: dto.version || '1',
        granted: dto.granted,
      },
    });
  }

  async listFormTemplates(slug: string) {
    const clinica = await this.findClinica(slug);
    await this.ensureDefaultForms(clinica.id);
    return this.prisma.form_templates.findMany({
      where: { clinicaId: clinica.id, active: true },
      select: {
        id: true,
        code: true,
        name: true,
        schemaJson: true,
      },
    });
  }

  async submitForm(slug: string, auth: string | undefined, dto: FormResponseDto) {
    const { clinica, pacienteId } = await this.sessao(slug, auth);
    const template = await this.prisma.form_templates.findFirst({
      where: {
        clinicaId: clinica.id,
        code: dto.templateCode,
        active: true,
      },
    });
    if (!template) throw new NotFoundException('Formulário não encontrado');
    return this.prisma.form_responses.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: clinica.id,
        templateId: template.id,
        pacienteId,
        consultaId: dto.consultaId,
        answersJson: JSON.stringify(dto.answers),
      },
    });
  }

  async submitNps(slug: string, auth: string | undefined, dto: NpsDto) {
    const { clinica, pacienteId } = await this.sessao(slug, auth);
    return this.prisma.nps_responses.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: clinica.id,
        pacienteId,
        consultaId: dto.consultaId,
        score: dto.score,
        comment: dto.comment,
      },
    });
  }

  async listDependents(slug: string, auth?: string) {
    const { clinica, pacienteId } = await this.sessao(slug, auth);
    return this.prisma.dependent_links.findMany({
      where: { clinicaId: clinica.id, guardianId: pacienteId, active: true },
      include: {
        dependent: { select: { id: true, nome: true, dataNascimento: true } },
      },
    });
  }

  private async ensureDefaultForms(clinicaId: string) {
    const existing = await this.prisma.form_templates.findUnique({
      where: { clinicaId_code: { clinicaId, code: 'PRE_CONSULTA' } },
    });
    if (existing) return;
    await this.prisma.form_templates.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId,
        code: 'PRE_CONSULTA',
        name: 'Pré-consulta / anamnese',
        schemaJson: JSON.stringify([
          { id: 'queixa', label: 'Queixa principal', type: 'text', required: true },
          { id: 'alergias', label: 'Alergias', type: 'text', required: false },
          { id: 'medicamentos', label: 'Medicamentos em uso', type: 'text', required: false },
        ]),
        updatedAt: new Date(),
      },
    });
  }

  async minhasConsultas(slug: string, auth?: string) {
    const { clinica, pacienteId } = await this.sessao(slug, auth);
    const paciente = await this.prisma.pacientes.findUnique({ where: { id: pacienteId } });
    return {
      paciente: { nome: paciente?.nome || '' },
      consultas: await this.listarConsultas(pacienteId, clinica.id),
    };
  }

  async alterar(slug: string, consultaId: string, dto: AlterarConsultaDto, auth?: string) {
    const { clinica, pacienteId } = await this.sessao(slug, auth);
    const consulta = await this.consultaDoPaciente(consultaId, clinica.id, pacienteId);
    this.assertPodeAlterar(consulta.status, consulta.dataHora);

    const profissionalId = dto.profissionalId || consulta.profissionalId;
    await this.findProfissional(clinica.id, profissionalId);
    const quando = this.combinar(dto.data, dto.hora);
    await this.assertHorarioLivre(profissionalId, quando, consulta.id);

    const atualizada = await this.prisma.consultas.update({
      where: { id: consulta.id },
      data: {
        profissionalId,
        dataHora: quando,
        observacoes: dto.observacoes !== undefined ? dto.observacoes.trim() || null : consulta.observacoes,
        updatedAt: new Date(),
      },
      include: {
        profissionais: { include: { especialidades: true } },
      },
    });

    return this.toPublicConsulta(atualizada);
  }

  async cancelar(slug: string, consultaId: string, auth?: string) {
    const { clinica, pacienteId } = await this.sessao(slug, auth);
    const consulta = await this.consultaDoPaciente(consultaId, clinica.id, pacienteId);
    this.assertPodeAlterar(consulta.status, consulta.dataHora);

    const atualizada = await this.prisma.consultas.update({
      where: { id: consulta.id },
      data: { status: 'CANCELADA', updatedAt: new Date() },
      include: {
        profissionais: { include: { especialidades: true } },
      },
    });

    return this.toPublicConsulta(atualizada);
  }

  private async sessao(slug: string, auth?: string) {
    const clinica = await this.findClinica(slug);
    const payload = this.tokens.verify(auth);
    if (payload.clinicaId !== clinica.id) {
      throw new NotFoundException('Clínica não encontrada');
    }
    return { clinica, pacienteId: payload.pacienteId, payload: payload as PortalTokenPayload };
  }

  private async findClinica(slug: string) {
    const clinica = await this.prisma.clinicas.findFirst({
      where: { slug, active: true },
    });
    if (!clinica) {
      throw new NotFoundException('Clínica não encontrada');
    }
    return clinica;
  }

  private async findProfissional(clinicaId: string, profissionalId: string) {
    const profissional = await this.prisma.profissionais.findFirst({
      where: { id: profissionalId, clinicaId, active: true },
      include: { especialidades: true },
    });
    if (!profissional) {
      throw new BadRequestException('Profissional não disponível nesta clínica');
    }
    return profissional;
  }

  private async resolverPaciente(clinicaId: string, dto: AgendarDto, profissionalId: string) {
    const existente = await this.findPacientePorCpf(dto.cpf);

    if (!existente) {
      return this.prisma.pacientes.create({
        data: {
          id: crypto.randomUUID(),
          nome: dto.nome.trim(),
          cpf: dto.cpf,
          dataNascimento: this.parseDateOnly(dto.dataNascimento),
          telefone: dto.telefone.trim(),
          email: dto.email?.trim() || null,
          clinicaId,
          medicoPreferencialId: profissionalId,
          updatedAt: new Date(),
        },
      });
    }

    if (existente.clinicaId && existente.clinicaId !== clinicaId) {
      throw new BadRequestException('Este CPF já está cadastrado em outra clínica. Procure a recepção.');
    }

    this.assertNascimento(existente.dataNascimento, dto.dataNascimento);

    return this.prisma.pacientes.update({
      where: { id: existente.id },
      data: {
        clinicaId,
        telefone: dto.telefone.trim(),
        email: dto.email?.trim() || existente.email,
        dataNascimento: existente.dataNascimento || this.parseDateOnly(dto.dataNascimento),
        medicoPreferencialId: existente.medicoPreferencialId || profissionalId,
        updatedAt: new Date(),
      },
    });
  }

  private async findPacientePorCpf(cpf: string) {
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM pacientes
      WHERE cpf IS NOT NULL
        AND REPLACE(REPLACE(REPLACE(REPLACE(cpf, '.', ''), '-', ''), '/', ''), ' ', '') = ${cpf}
      LIMIT 1
    `;
    if (!rows.length) return null;
    return this.prisma.pacientes.findUnique({ where: { id: rows[0].id } });
  }

  private async pacienteNaClinica(pacienteId: string, clinicaId: string, pacienteClinicaId: string | null) {
    if (pacienteClinicaId === clinicaId) return true;
    const consulta = await this.prisma.consultas.findFirst({
      where: { pacienteId, clinicaId },
      select: { id: true },
    });
    return !!consulta;
  }

  private assertNascimento(stored: Date | null, input: string) {
    if (!stored) return;
    const iso = stored.toISOString().slice(0, 10);
    const local = this.formatData(stored);
    if (iso !== input && local !== input) {
      throw new BadRequestException('Data de nascimento não confere com o cadastro.');
    }
  }

  private async listarConsultas(pacienteId: string, clinicaId: string) {
    const consultas = await this.prisma.consultas.findMany({
      where: { pacienteId, clinicaId, archived: false },
      include: { profissionais: { include: { especialidades: true } } },
      orderBy: { dataHora: 'desc' },
    });
    return consultas.map((consulta) => this.toPublicConsulta(consulta));
  }

  private async consultaDoPaciente(id: string, clinicaId: string, pacienteId: string) {
    const consulta = await this.prisma.consultas.findFirst({
      where: { id, clinicaId, pacienteId },
    });
    if (!consulta) {
      throw new NotFoundException('Agendamento não encontrado');
    }
    return consulta;
  }

  private assertPodeAlterar(status: string, dataHora: Date) {
    const aberta = STATUS_ABERTOS.includes(status as (typeof STATUS_ABERTOS)[number]);
    if (!aberta || dataHora.getTime() <= Date.now()) {
      throw new BadRequestException('Este agendamento não pode mais ser alterado ou cancelado.');
    }
  }

  private async assertHorarioLivre(profissionalId: string, quando: Date, ignoreConsultaId?: string) {
    const profissional = await this.prisma.profissionais.findUnique({
      where: { id: profissionalId },
      select: { clinicaId: true },
    });
    if (!profissional) {
      throw new BadRequestException('Profissional inválido');
    }

    try {
      await this.slots.assertHorarioLivre(
        profissional.clinicaId,
        profissionalId,
        quando,
        ignoreConsultaId,
      );
    } catch (error: any) {
      if (error instanceof BadRequestException) {
        throw new BadRequestException(
          error.message === 'Horário fora do expediente da clínica/profissional ou já ocupado'
            ? 'Horário indisponível'
            : error.message,
        );
      }
      throw error;
    }
  }

  private async slotsDisponiveis(
    clinicaId: string,
    profissionalId: string,
    dia: Date,
    ignoreConsultaId?: string,
  ) {
    return this.slots.disponiveis(
      clinicaId,
      profissionalId,
      dia,
      ignoreConsultaId,
    );
  }

  private toPublicConsulta(consulta: {
    id: string;
    dataHora: Date;
    status: string;
    observacoes: string | null;
    profissionalId: string;
    profissionais?: { nomeCompleto: string; especialidades?: { nome: string } | null } | null;
  }) {
    const podeAlterar =
      STATUS_ABERTOS.includes(consulta.status as (typeof STATUS_ABERTOS)[number]) &&
      consulta.dataHora.getTime() > Date.now();

    return {
      id: consulta.id,
      dataHora: consulta.dataHora,
      status: consulta.status,
      observacoes: consulta.observacoes,
      profissionalId: consulta.profissionalId,
      profissional: consulta.profissionais?.nomeCompleto || '',
      especialidade: consulta.profissionais?.especialidades?.nome || null,
      podeAlterar,
    };
  }

  private parseData(value: string): Date {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException('Data inválida');
    }
    return this.combinar(value, '00:00');
  }

  private parseDateOnly(value: string): Date {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day));
  }

  private combinar(data: string, hora: string): Date {
    const [year, month, day] = data.split('-').map(Number);
    const [hours, minutes] = hora.split(':').map(Number);
    return new Date(year, month - 1, day, hours, minutes, 0, 0);
  }

  private formatData(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }

  private formatHora(date: Date): string {
    return this.horaFromMinutos(date.getHours() * 60 + date.getMinutes());
  }

  private minutos(hora: string): number {
    const [hours, minutes] = hora.split(':').map(Number);
    return hours * 60 + minutes;
  }

  private horaFromMinutos(total: number): string {
    const hours = String(Math.floor(total / 60)).padStart(2, '0');
    const minutes = String(total % 60).padStart(2, '0');
    return `${hours}:${minutes}`;
  }
}
