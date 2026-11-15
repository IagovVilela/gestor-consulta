import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SlotsService } from '../../common/services/slots.service';
import { CreateAgendaDto } from './dto/create-agenda.dto';
import { UpdateAgendaDto } from './dto/update-agenda.dto';
import {
  DEFAULT_APPOINTMENT_TYPES,
  ReceptionAction,
  resolveReceptionTransition,
} from './reception-flow';
import * as crypto from 'crypto';

@Injectable()
export class AgendaService {
  constructor(
    private prisma: PrismaService,
    private slots: SlotsService,
  ) {}

  async findAll(filters: {
    dataInicio?: Date;
    dataFim?: Date;
    profissionalId?: string;
    resourceId?: string;
    status?: string;
    clinicaId?: string;
  }) {
    const where: any = { archived: false };

    if (filters.dataInicio && filters.dataFim) {
      const dataInicio = new Date(filters.dataInicio);
      dataInicio.setHours(0, 0, 0, 0);
      const dataFim = new Date(filters.dataFim);
      dataFim.setHours(23, 59, 59, 999);
      where.dataHora = { gte: dataInicio, lte: dataFim };
    }

    if (filters.profissionalId) where.profissionalId = filters.profissionalId;
    if (filters.resourceId) where.resourceId = filters.resourceId;
    if (filters.status) where.status = filters.status as any;
    if (filters.clinicaId) where.clinicaId = filters.clinicaId;

    return this.prisma.consultas.findMany({
      where,
      include: {
        pacientes: true,
        profissionais: { include: { especialidades: true } },
        appointment_type: true,
        resource: true,
      },
      orderBy: { dataHora: 'asc' },
    });
  }

  async create(createDto: CreateAgendaDto) {
    const dataHora = new Date(createDto.dataHora);
    const clinicaId = await this.resolveClinicaId(
      createDto.clinicaId,
      createDto.profissionalId,
    );

    const isEncaixe = createDto.encaixe === true;
    if (!isEncaixe) {
      await this.assertAgendaRules(clinicaId, dataHora);
    }
    await this.assertNotOnHoliday(clinicaId, dataHora);
    await this.assertNotOnLeave(
      clinicaId,
      createDto.profissionalId,
      dataHora,
    );

    if (!isEncaixe) {
      await this.slots.assertHorarioLivre(
        clinicaId,
        createDto.profissionalId,
        dataHora,
      );
    }

    let durationMin = createDto.durationMin;
    let teleconsulta = createDto.teleconsulta ?? false;
    let encaixe = createDto.encaixe ?? false;

    if (createDto.appointmentTypeId) {
      const type = await this.prisma.appointment_types.findFirst({
        where: {
          id: createDto.appointmentTypeId,
          clinicaId,
          active: true,
        },
      });
      if (!type) throw new BadRequestException('Tipo de agendamento inválido');
      durationMin = durationMin ?? type.durationMin;
      if (type.code === 'TELECONSULTA') teleconsulta = true;
      if (type.code === 'ENCAIXE') encaixe = true;
    }

    if (createDto.resourceId) {
      const resource = await this.prisma.resources.findFirst({
        where: { id: createDto.resourceId, clinicaId, active: true },
      });
      if (!resource) throw new BadRequestException('Recurso inválido');
    }

    if (createDto.sessionPackageId) {
      await this.consumeSessionPackage(
        createDto.sessionPackageId,
        clinicaId,
        createDto.pacienteId,
      );
    }

    return this.prisma.consultas.create({
      data: {
        id: crypto.randomUUID(),
        pacienteId: createDto.pacienteId,
        profissionalId: createDto.profissionalId,
        clinicaId,
        dataHora,
        status: createDto.status || 'AGENDADA',
        observacoes: createDto.observacoes,
        nomeConvenio: createDto.porConvenio ? createDto.nomeConvenio : null,
        valor: createDto.porConvenio ? 0 : createDto.valor,
        porConvenio: createDto.porConvenio ?? false,
        appointmentTypeId: createDto.appointmentTypeId,
        resourceId: createDto.resourceId,
        durationMin,
        encaixe,
        teleconsulta,
        sessionPackageId: createDto.sessionPackageId,
        recurrenceGroupId: createDto.recurrenceGroupId,
        updatedAt: new Date(),
      } as any,
      include: {
        pacientes: true,
        profissionais: true,
        appointment_type: true,
        resource: true,
      },
    });
  }

  async update(id: string, updateDto: UpdateAgendaDto, clinicaId?: string) {
    await this.assertConsultaAccess(id, clinicaId);
    const data: any = { ...updateDto };
    if (updateDto.dataHora) data.dataHora = new Date(updateDto.dataHora);
    return this.prisma.consultas.update({
      where: { id },
      data,
      include: {
        pacientes: true,
        profissionais: true,
        appointment_type: true,
        resource: true,
      },
    });
  }

  async remove(id: string, clinicaId?: string) {
    return this.applyReception(id, 'cancelar', clinicaId);
  }

  async confirmar(id: string, clinicaId?: string) {
    return this.applyReception(id, 'confirmar', clinicaId);
  }

  async applyReception(
    id: string,
    action: ReceptionAction,
    clinicaId?: string,
  ) {
    const consulta = await this.assertConsultaAccess(id, clinicaId);
    const { status, timestampField } = resolveReceptionTransition(
      consulta.status,
      action,
    );
    const now = new Date();
    return this.prisma.consultas.update({
      where: { id },
      data: {
        status,
        [timestampField]: now,
        updatedAt: now,
      },
      include: {
        pacientes: true,
        profissionais: true,
        appointment_type: true,
        resource: true,
      },
    });
  }

  async receptionBoard(clinicaId: string, date?: string) {
    const day = date ? new Date(date) : new Date();
    const start = new Date(day);
    start.setHours(0, 0, 0, 0);
    const end = new Date(day);
    end.setHours(23, 59, 59, 999);

    const consultas = await this.prisma.consultas.findMany({
      where: {
        clinicaId,
        archived: false,
        dataHora: { gte: start, lte: end },
        status: {
          in: [
            'AGENDADA',
            'CONFIRMADA',
            'CHEGOU',
            'EM_ESPERA',
            'EM_ATENDIMENTO',
          ],
        },
      },
      include: {
        pacientes: true,
        profissionais: true,
        appointment_type: true,
        resource: true,
      },
      orderBy: { dataHora: 'asc' },
    });

    const columns = {
      agendados: consultas.filter((c) =>
        ['AGENDADA', 'CONFIRMADA'].includes(c.status),
      ),
      chegou: consultas.filter((c) => c.status === 'CHEGOU'),
      espera: consultas.filter((c) => c.status === 'EM_ESPERA'),
      atendimento: consultas.filter((c) => c.status === 'EM_ATENDIMENTO'),
    };

    return { date: start.toISOString().slice(0, 10), columns };
  }

  async reagendar(id: string, novaDataHora: Date, clinicaId?: string) {
    const consulta = await this.assertConsultaAccess(id, clinicaId);
    await this.assertAgendaRules(consulta.clinicaId, novaDataHora);
    await this.assertNotOnHoliday(consulta.clinicaId, novaDataHora);
    await this.assertNotOnLeave(
      consulta.clinicaId,
      consulta.profissionalId,
      novaDataHora,
    );
    if (!consulta.encaixe) {
      await this.slots.assertHorarioLivre(
        consulta.clinicaId,
        consulta.profissionalId,
        novaDataHora,
        id,
      );
    }
    return this.prisma.consultas.update({
      where: { id },
      data: { dataHora: novaDataHora, updatedAt: new Date() },
      include: {
        pacientes: true,
        profissionais: true,
        appointment_type: true,
      },
    });
  }

  async getHorarios(profissionalId: string, data: string, clinicaId?: string) {
    if (!profissionalId || !data) {
      throw new BadRequestException('profissionalId e data são obrigatórios');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
      throw new BadRequestException('Data inválida. Use YYYY-MM-DD');
    }

    const resolvedClinicaId = await this.resolveClinicaId(
      clinicaId,
      profissionalId,
    );
    const [year, month, day] = data.split('-').map(Number);
    const dia = new Date(year, month - 1, day, 0, 0, 0, 0);

    const holiday = await this.prisma.holidays.findFirst({
      where: {
        clinicaId: resolvedClinicaId,
        active: true,
        date: dia,
      },
    });
    if (holiday) return { horarios: [], holiday: holiday.name };

    const leave = await this.prisma.professional_leaves.findFirst({
      where: {
        clinicaId: resolvedClinicaId,
        profissionalId,
        active: true,
        startAt: { lte: new Date(year, month - 1, day, 23, 59, 59) },
        endAt: { gte: dia },
      },
    });
    if (leave) return { horarios: [], leave: leave.reason || true };

    const horarios = await this.slots.disponiveis(
      resolvedClinicaId,
      profissionalId,
      dia,
    );
    return { horarios };
  }

  /** @deprecated use getHorarios — mantido para compatibilidade */
  async getDisponibilidade(profissionalId: string, data: Date) {
    const profissional = await this.prisma.profissionais.findUnique({
      where: { id: profissionalId },
      select: { clinicaId: true },
    });
    if (!profissional) {
      throw new BadRequestException('Profissional inválido');
    }
    return this.slots.disponiveis(
      profissional.clinicaId,
      profissionalId,
      data,
    );
  }

  // ── Appointment types ──────────────────────────────────────────

  async ensureDefaultTypes(clinicaId: string) {
    const now = new Date();
    for (const t of DEFAULT_APPOINTMENT_TYPES) {
      const existing = await this.prisma.appointment_types.findUnique({
        where: { clinicaId_code: { clinicaId, code: t.code } },
      });
      if (!existing) {
        await this.prisma.appointment_types.create({
          data: {
            id: crypto.randomUUID(),
            clinicaId,
            code: t.code,
            name: t.name,
            durationMin: t.durationMin,
            color: t.color,
            updatedAt: now,
          },
        });
      }
    }
  }

  async listTypes(clinicaId: string) {
    await this.ensureDefaultTypes(clinicaId);
    return this.prisma.appointment_types.findMany({
      where: { clinicaId, active: true },
      orderBy: { name: 'asc' },
    });
  }

  async createType(
    clinicaId: string,
    data: { code: string; name: string; durationMin?: number; color?: string },
  ) {
    return this.prisma.appointment_types.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId,
        code: data.code.toUpperCase(),
        name: data.name,
        durationMin: data.durationMin ?? 30,
        color: data.color,
        updatedAt: new Date(),
      },
    });
  }

  // ── Resources ──────────────────────────────────────────────────

  async listResources(clinicaId: string) {
    return this.prisma.resources.findMany({
      where: { clinicaId, active: true },
      orderBy: { name: 'asc' },
    });
  }

  async createResource(
    clinicaId: string,
    data: { name: string; type?: string },
  ) {
    return this.prisma.resources.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId,
        name: data.name,
        type: data.type || 'SALA',
        updatedAt: new Date(),
      },
    });
  }

  async softDeleteResource(id: string, clinicaId: string) {
    const r = await this.prisma.resources.findFirst({
      where: { id, clinicaId },
    });
    if (!r) throw new NotFoundException('Recurso não encontrado');
    return this.prisma.resources.update({
      where: { id },
      data: { active: false, updatedAt: new Date() },
    });
  }

  // ── Waitlist ───────────────────────────────────────────────────

  async listWaitlist(clinicaId: string) {
    return this.prisma.waitlist_entries.findMany({
      where: { clinicaId, active: true, status: { in: ['WAITING', 'OFFERED'] } },
      include: { pacientes: true, profissionais: true },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async addWaitlist(
    clinicaId: string,
    data: {
      pacienteId: string;
      profissionalId?: string;
      periodStart?: string;
      periodEnd?: string;
      notes?: string;
      priority?: number;
    },
  ) {
    return this.prisma.waitlist_entries.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId,
        pacienteId: data.pacienteId,
        profissionalId: data.profissionalId,
        periodStart: data.periodStart ? new Date(data.periodStart) : null,
        periodEnd: data.periodEnd ? new Date(data.periodEnd) : null,
        notes: data.notes,
        priority: data.priority ?? 0,
        updatedAt: new Date(),
      },
      include: { pacientes: true, profissionais: true },
    });
  }

  async offerWaitlistSlot(
    entryId: string,
    clinicaId: string,
    consultaId: string,
    offerMinutes = 30,
  ) {
    const entry = await this.prisma.waitlist_entries.findFirst({
      where: { id: entryId, clinicaId, active: true },
    });
    if (!entry) throw new NotFoundException('Entrada não encontrada');
    const consulta = await this.assertConsultaAccess(consultaId, clinicaId);
    if (consulta.status === 'CANCELADA' || consulta.status === 'FALTA') {
      throw new BadRequestException('Consulta indisponível para oferta');
    }
    const until = new Date(Date.now() + offerMinutes * 60_000);
    return this.prisma.waitlist_entries.update({
      where: { id: entryId },
      data: {
        status: 'OFFERED',
        offeredConsultaId: consultaId,
        offeredUntil: until,
        updatedAt: new Date(),
      },
      include: { pacientes: true },
    });
  }

  async acceptWaitlistOffer(entryId: string, clinicaId: string) {
    const entry = await this.prisma.waitlist_entries.findFirst({
      where: { id: entryId, clinicaId, active: true, status: 'OFFERED' },
    });
    if (!entry?.offeredConsultaId) {
      throw new BadRequestException('Nenhuma oferta ativa');
    }
    if (entry.offeredUntil && entry.offeredUntil < new Date()) {
      await this.prisma.waitlist_entries.update({
        where: { id: entryId },
        data: { status: 'EXPIRED', updatedAt: new Date() },
      });
      throw new BadRequestException('Oferta expirada');
    }
    await this.prisma.consultas.update({
      where: { id: entry.offeredConsultaId },
      data: {
        pacienteId: entry.pacienteId,
        status: 'CONFIRMADA',
        confirmedAt: new Date(),
        updatedAt: new Date(),
      },
    });
    return this.prisma.waitlist_entries.update({
      where: { id: entryId },
      data: { status: 'ACCEPTED', active: false, updatedAt: new Date() },
      include: { pacientes: true },
    });
  }

  async cancelWaitlist(entryId: string, clinicaId: string) {
    const entry = await this.prisma.waitlist_entries.findFirst({
      where: { id: entryId, clinicaId },
    });
    if (!entry) throw new NotFoundException('Entrada não encontrada');
    return this.prisma.waitlist_entries.update({
      where: { id: entryId },
      data: {
        status: 'CANCELLED',
        active: false,
        updatedAt: new Date(),
      },
    });
  }

  // ── Holidays & leaves ──────────────────────────────────────────

  async listHolidays(clinicaId: string) {
    return this.prisma.holidays.findMany({
      where: { clinicaId, active: true },
      orderBy: { date: 'asc' },
    });
  }

  async createHoliday(
    clinicaId: string,
    data: { date: string; name: string },
  ) {
    const date = new Date(data.date);
    date.setHours(0, 0, 0, 0);
    return this.prisma.holidays.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId,
        date,
        name: data.name,
        updatedAt: new Date(),
      },
    });
  }

  async listLeaves(clinicaId: string, profissionalId?: string) {
    return this.prisma.professional_leaves.findMany({
      where: {
        clinicaId,
        active: true,
        ...(profissionalId ? { profissionalId } : {}),
      },
      include: { profissionais: true },
      orderBy: { startAt: 'asc' },
    });
  }

  async createLeave(
    clinicaId: string,
    data: {
      profissionalId: string;
      startAt: string;
      endAt: string;
      reason?: string;
    },
  ) {
    return this.prisma.professional_leaves.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId,
        profissionalId: data.profissionalId,
        startAt: new Date(data.startAt),
        endAt: new Date(data.endAt),
        reason: data.reason,
        updatedAt: new Date(),
      },
    });
  }

  async createBatchBlock(
    clinicaId: string,
    data: {
      profissionalId: string;
      startAt: string;
      endAt: string;
      reason?: string;
    },
  ) {
    return this.createLeave(clinicaId, data);
  }

  // ── Agenda rules ───────────────────────────────────────────────

  async getOrCreateRules(clinicaId: string) {
    let rules = await this.prisma.clinica_agenda_rules.findUnique({
      where: { clinicaId },
    });
    if (!rules) {
      rules = await this.prisma.clinica_agenda_rules.create({
        data: {
          id: crypto.randomUUID(),
          clinicaId,
          updatedAt: new Date(),
        },
      });
    }
    return rules;
  }

  async updateRules(
    clinicaId: string,
    data: Partial<{
      minAntecedenciaHoras: number;
      maxAntecedenciaDias: number;
      cancelamentoLimiteHoras: number;
      maxAgendamentosSimultaneos: number;
      retornoGratuitoDias: number;
    }>,
  ) {
    await this.getOrCreateRules(clinicaId);
    return this.prisma.clinica_agenda_rules.update({
      where: { clinicaId },
      data: { ...data, updatedAt: new Date() },
    });
  }

  // ── Session packages ───────────────────────────────────────────

  async listPackages(clinicaId: string, pacienteId?: string) {
    return this.prisma.session_packages.findMany({
      where: {
        clinicaId,
        active: true,
        ...(pacienteId ? { pacienteId } : {}),
      },
      include: { pacientes: true, profissionais: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPackage(
    clinicaId: string,
    data: {
      pacienteId: string;
      profissionalId?: string;
      totalSessions: number;
      name?: string;
    },
  ) {
    return this.prisma.session_packages.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId,
        pacienteId: data.pacienteId,
        profissionalId: data.profissionalId,
        totalSessions: data.totalSessions,
        name: data.name,
        updatedAt: new Date(),
      },
    });
  }

  // ── iCal export (basic) ────────────────────────────────────────

  async exportIcal(clinicaId: string, dataInicio: Date, dataFim: Date) {
    const consultas = await this.findAll({
      clinicaId,
      dataInicio,
      dataFim,
    });
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//GestorConsulta//Agenda//PT',
      'CALSCALE:GREGORIAN',
    ];
    for (const c of consultas) {
      const start = this.toIcalDate(c.dataHora);
      const endDate = new Date(c.dataHora);
      endDate.setMinutes(endDate.getMinutes() + (c.durationMin || 30));
      const end = this.toIcalDate(endDate);
      const summary = `${c.pacientes?.nome || 'Consulta'} — ${c.profissionais?.nomeCompleto || ''}`;
      lines.push(
        'BEGIN:VEVENT',
        `UID:${c.id}@gestorconsulta`,
        `DTSTAMP:${this.toIcalDate(new Date())}`,
        `DTSTART:${start}`,
        `DTEND:${end}`,
        `SUMMARY:${summary.replace(/[,;\\]/g, ' ')}`,
        `STATUS:${c.status}`,
        'END:VEVENT',
      );
    }
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  // ── Helpers ────────────────────────────────────────────────────

  private toIcalDate(d: Date) {
    return d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '');
  }

  private async consumeSessionPackage(
    packageId: string,
    clinicaId: string,
    pacienteId: string,
  ) {
    const pkg = await this.prisma.session_packages.findFirst({
      where: { id: packageId, clinicaId, pacienteId, active: true },
    });
    if (!pkg) throw new BadRequestException('Pacote de sessões inválido');
    if (pkg.usedSessions >= pkg.totalSessions) {
      throw new BadRequestException('Pacote de sessões esgotado');
    }
    await this.prisma.session_packages.update({
      where: { id: packageId },
      data: {
        usedSessions: pkg.usedSessions + 1,
        updatedAt: new Date(),
        active: pkg.usedSessions + 1 < pkg.totalSessions,
      },
    });
  }

  private async assertAgendaRules(clinicaId: string, dataHora: Date) {
    const rules = await this.getOrCreateRules(clinicaId);
    const now = new Date();
    const diffMs = dataHora.getTime() - now.getTime();
    const diffHoras = diffMs / 3_600_000;
    if (diffHoras < rules.minAntecedenciaHoras) {
      throw new BadRequestException(
        `Agendamento exige antecedência mínima de ${rules.minAntecedenciaHoras}h`,
      );
    }
    const maxMs = rules.maxAntecedenciaDias * 24 * 3_600_000;
    if (diffMs > maxMs) {
      throw new BadRequestException(
        `Agendamento não pode ser feito com mais de ${rules.maxAntecedenciaDias} dias de antecedência`,
      );
    }
  }

  private async assertNotOnHoliday(clinicaId: string, dataHora: Date) {
    const day = new Date(dataHora);
    day.setHours(0, 0, 0, 0);
    const holiday = await this.prisma.holidays.findFirst({
      where: { clinicaId, date: day, active: true },
    });
    if (holiday) {
      throw new BadRequestException(`Dia bloqueado: ${holiday.name}`);
    }
  }

  private async assertNotOnLeave(
    clinicaId: string,
    profissionalId: string,
    dataHora: Date,
  ) {
    const leave = await this.prisma.professional_leaves.findFirst({
      where: {
        clinicaId,
        profissionalId,
        active: true,
        startAt: { lte: dataHora },
        endAt: { gte: dataHora },
      },
    });
    if (leave) {
      throw new BadRequestException(
        leave.reason
          ? `Profissional indisponível: ${leave.reason}`
          : 'Profissional em folga/bloqueio neste horário',
      );
    }
  }

  private async assertConsultaAccess(id: string, clinicaId?: string) {
    const consulta = await this.prisma.consultas.findUnique({ where: { id } });
    if (!consulta) throw new NotFoundException('Consulta não encontrada');
    if (clinicaId && consulta.clinicaId !== clinicaId) {
      throw new ForbiddenException('Acesso negado a esta consulta');
    }
    return consulta;
  }

  private async resolveClinicaId(
    clinicaId: string | undefined,
    profissionalId: string,
  ) {
    if (clinicaId) return clinicaId;
    const profissional = await this.prisma.profissionais.findUnique({
      where: { id: profissionalId },
      select: { clinicaId: true },
    });
    if (!profissional?.clinicaId) {
      throw new BadRequestException('Clínica do profissional não encontrada');
    }
    return profissional.clinicaId;
  }
}
