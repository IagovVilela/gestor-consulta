import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import {
  assertSameClinica,
  AuthUser,
  isSystemAdmin,
  requireClinicaId,
} from '../../common/tenant/tenant.util';
import * as crypto from 'crypto';

@Injectable()
export class ClinicalService {
  constructor(
    private prisma: PrismaService,
    private flags: FeatureFlagsService,
  ) {}

  async listTemplates(user: AuthUser, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    await this.ensureDefaultTemplate(id);
    return this.prisma.chart_templates.findMany({
      where: { clinicaId: id, active: true },
      orderBy: { name: 'asc' },
    });
  }

  async upsertTemplate(
    user: AuthUser,
    data: { code: string; name: string; fieldsJson: string },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    const existing = await this.prisma.chart_templates.findUnique({
      where: { clinicaId_code: { clinicaId: id, code: data.code } },
    });
    if (existing) {
      return this.prisma.chart_templates.update({
        where: { id: existing.id },
        data: {
          name: data.name,
          fieldsJson: data.fieldsJson,
          active: true,
          updatedAt: new Date(),
        },
      });
    }
    return this.prisma.chart_templates.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        code: data.code,
        name: data.name,
        fieldsJson: data.fieldsJson,
        updatedAt: new Date(),
      },
    });
  }

  async signProntuario(prontuarioId: string, user: AuthUser) {
    const prontuario = await this.loadProntuarioScoped(prontuarioId, user);
    if (prontuario.locked) {
      throw new BadRequestException('Prontuário já assinado e bloqueado');
    }
    const snapshot = {
      queixaPrincipal: prontuario.queixaPrincipal,
      historico: prontuario.historico,
      exameFisico: prontuario.exameFisico,
      diagnostico: prontuario.diagnostico,
      conduta: prontuario.conduta,
      observacoes: prontuario.observacoes,
    };
    const lastVersion = await this.prisma.chart_versions.findFirst({
      where: { prontuarioId },
      orderBy: { version: 'desc' },
    });
    const version = (lastVersion?.version || 0) + 1;
    await this.prisma.chart_versions.create({
      data: {
        id: crypto.randomUUID(),
        prontuarioId,
        version,
        snapshotJson: JSON.stringify(snapshot),
        createdBy: user.id,
      },
    });
    await this.prisma.signature_events.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: prontuario.consultas.clinicaId,
        prontuarioId,
        userId: user.id,
        method: 'LOGIN',
      },
    });
    return this.prisma.prontuarios.update({
      where: { id: prontuarioId },
      data: {
        locked: true,
        signedAt: new Date(),
        signedByUserId: user.id,
        updatedAt: new Date(),
      },
    });
  }

  async addAddendum(
    prontuarioId: string,
    user: AuthUser,
    content: string,
  ) {
    const prontuario = await this.loadProntuarioScoped(prontuarioId, user);
    if (!prontuario.locked) {
      throw new BadRequestException(
        'Adendo só é permitido após assinatura do prontuário',
      );
    }
    return this.prisma.chart_addenda.create({
      data: {
        id: crypto.randomUUID(),
        prontuarioId,
        content,
        createdBy: user.id,
      },
    });
  }

  async listAllergies(user: AuthUser, pacienteId: string, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    await this.assertPaciente(pacienteId, id, user);
    return this.prisma.allergies.findMany({
      where: { clinicaId: id, pacienteId, active: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addAllergy(
    user: AuthUser,
    data: {
      pacienteId: string;
      substance: string;
      reaction?: string;
      severity?: string;
    },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    await this.assertPaciente(data.pacienteId, id, user);
    return this.prisma.allergies.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        pacienteId: data.pacienteId,
        substance: data.substance,
        reaction: data.reaction,
        severity: data.severity,
        updatedAt: new Date(),
      },
    });
  }

  async listMedications(
    user: AuthUser,
    pacienteId: string,
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    await this.assertPaciente(pacienteId, id, user);
    return this.prisma.medications_active.findMany({
      where: { clinicaId: id, pacienteId, active: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addMedication(
    user: AuthUser,
    data: {
      pacienteId: string;
      name: string;
      dose?: string;
      frequency?: string;
    },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    await this.assertPaciente(data.pacienteId, id, user);
    return this.prisma.medications_active.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        pacienteId: data.pacienteId,
        name: data.name,
        dose: data.dose,
        frequency: data.frequency,
        startedAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }

  async addVitals(
    user: AuthUser,
    data: {
      pacienteId: string;
      consultaId?: string;
      paSistolica?: number;
      paDiastolica?: number;
      fc?: number;
      fr?: number;
      temperatura?: number;
      pesoKg?: number;
      alturaCm?: number;
      spo2?: number;
      notes?: string;
    },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    await this.assertPaciente(data.pacienteId, id, user);
    return this.prisma.vital_signs.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        pacienteId: data.pacienteId,
        consultaId: data.consultaId,
        paSistolica: data.paSistolica,
        paDiastolica: data.paDiastolica,
        fc: data.fc,
        fr: data.fr,
        temperatura: data.temperatura,
        pesoKg: data.pesoKg,
        alturaCm: data.alturaCm,
        spo2: data.spo2,
        notes: data.notes,
      },
    });
  }

  async listVitals(user: AuthUser, pacienteId: string, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    await this.assertPaciente(pacienteId, id, user);
    return this.prisma.vital_signs.findMany({
      where: { clinicaId: id, pacienteId, active: true },
      orderBy: { recordedAt: 'desc' },
      take: 50,
    });
  }

  async addPrescriptionItem(
    user: AuthUser,
    prontuarioId: string,
    data: {
      medication: string;
      dose?: string;
      route?: string;
      frequency?: string;
      duration?: string;
      instructions?: string;
    },
  ) {
    const prontuario = await this.loadProntuarioScoped(prontuarioId, user);
    if (prontuario.locked) {
      throw new BadRequestException(
        'Prontuário bloqueado — use adendo ou nova consulta',
      );
    }
    return this.prisma.prescription_items.create({
      data: {
        id: crypto.randomUUID(),
        prontuarioId,
        ...data,
      },
    });
  }

  async createTeleVisit(user: AuthUser, consultaId: string, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    const enabled = await this.flags.isEnabled(id, 'telemedicine');
    if (!enabled) {
      throw new BadRequestException(
        'Telemedicina desabilitada (feature flag telemedicine)',
      );
    }
    const consulta = await this.prisma.consultas.findFirst({
      where: { id: consultaId, clinicaId: id },
    });
    if (!consulta) throw new NotFoundException('Consulta não encontrada');
    const existing = await this.prisma.tele_visits.findUnique({
      where: { consultaId },
    });
    if (existing) return existing;
    const roomUrl = `https://meet.jit.si/gestor-${consultaId.slice(0, 8)}`;
    return this.prisma.tele_visits.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        consultaId,
        roomUrl,
        status: 'SCHEDULED',
        updatedAt: new Date(),
      },
    });
  }

  async saveAiDraft(
    user: AuthUser,
    data: { consultaId: string; draftText: string },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    const enabled = await this.flags.isEnabled(id, 'ai_scribe');
    if (!enabled) {
      throw new BadRequestException(
        'Escriba de IA desabilitada (feature flag ai_scribe)',
      );
    }
    return this.prisma.ai_transcript_drafts.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        consultaId: data.consultaId,
        draftText: data.draftText,
        updatedAt: new Date(),
      },
    });
  }

  private async ensureDefaultTemplate(clinicaId: string) {
    const existing = await this.prisma.chart_templates.findUnique({
      where: { clinicaId_code: { clinicaId, code: 'SOAP' } },
    });
    if (existing) return;
    await this.prisma.chart_templates.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId,
        code: 'SOAP',
        name: 'SOAP padrão',
        fieldsJson: JSON.stringify([
          { id: 'subjective', label: 'Subjetivo', type: 'text', required: true },
          { id: 'objective', label: 'Objetivo', type: 'text', required: false },
          { id: 'assessment', label: 'Avaliação', type: 'text', required: false },
          { id: 'plan', label: 'Plano', type: 'text', required: false },
        ]),
        updatedAt: new Date(),
      },
    });
  }

  private async loadProntuarioScoped(prontuarioId: string, user: AuthUser) {
    const prontuario = await this.prisma.prontuarios.findUnique({
      where: { id: prontuarioId },
      include: { consultas: { select: { clinicaId: true } } },
    });
    if (!prontuario) throw new NotFoundException('Prontuário não encontrado');
    assertSameClinica(
      prontuario.consultas.clinicaId,
      user.clinicaId || undefined,
      isSystemAdmin(user),
    );
    return prontuario;
  }

  private async assertPaciente(
    pacienteId: string,
    clinicaId: string,
    user: AuthUser,
  ) {
    const paciente = await this.prisma.pacientes.findFirst({
      where: { id: pacienteId, OR: [{ clinicaId }, { consultas: { some: { clinicaId } } }] },
    });
    if (!paciente && !isSystemAdmin(user)) {
      throw new NotFoundException('Paciente não encontrado nesta clínica');
    }
  }
}
