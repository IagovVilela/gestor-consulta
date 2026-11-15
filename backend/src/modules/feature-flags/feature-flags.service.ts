import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import * as crypto from 'crypto';

export const DEFAULT_FLAGS = [
  { code: 'audit_log', name: 'Auditoria', description: 'Log de acesso e alterações' },
  { code: 'rbac_granular', name: 'RBAC granular', description: 'Permissões por módulo/ação' },
  { code: 'mfa_required', name: '2FA obrigatório', description: 'MFA para médico/gerente/admin' },
  { code: 'onboarding_wizard', name: 'Onboarding', description: 'Wizard de configuração da clínica' },
  { code: 'import_pacientes', name: 'Importação de pacientes', description: 'CSV/XLSX de pacientes' },
  { code: 'waitlist', name: 'Lista de espera', description: 'Fase 1 — waitlist' },
  { code: 'messaging', name: 'Mensageria', description: 'Fase 2 — WhatsApp/SMS/e-mail' },
  { code: 'portal_otp', name: 'Portal OTP', description: 'Fase 3 — 2º fator no portal' },
  { code: 'chart_templates', name: 'Templates de prontuário', description: 'Fase 4' },
  { code: 'telemedicine', name: 'Telemedicina', description: 'Fase 4' },
  { code: 'ai_scribe', name: 'Escriba de IA', description: 'Fase 4 — opcional' },
  { code: 'tiss', name: 'TISS/Convênios', description: 'Fase 5 — isolado' },
] as const;

@Injectable()
export class FeatureFlagsService {
  constructor(private prisma: PrismaService) {}

  async ensureDefaults() {
    const now = new Date();
    for (const flag of DEFAULT_FLAGS) {
      const existing = await this.prisma.feature_flags.findUnique({
        where: { code: flag.code },
      });
      if (!existing) {
        await this.prisma.feature_flags.create({
          data: {
            id: crypto.randomUUID(),
            code: flag.code,
            name: flag.name,
            description: flag.description,
            updatedAt: now,
          },
        });
      }
    }
  }

  async listCatalog() {
    await this.ensureDefaults();
    return this.prisma.feature_flags.findMany({ orderBy: { code: 'asc' } });
  }

  async listForClinica(clinicaId: string) {
    await this.ensureDefaults();
    const flags = await this.prisma.feature_flags.findMany({
      orderBy: { code: 'asc' },
      include: {
        clinica_flags: {
          where: { clinicaId },
        },
      },
    });
    return flags.map((f) => ({
      id: f.id,
      code: f.code,
      name: f.name,
      description: f.description,
      enabled: f.clinica_flags[0]?.enabled ?? false,
    }));
  }

  async isEnabled(clinicaId: string, code: string): Promise<boolean> {
    const flag = await this.prisma.feature_flags.findUnique({
      where: { code },
      include: {
        clinica_flags: { where: { clinicaId }, take: 1 },
      },
    });
    return flag?.clinica_flags[0]?.enabled ?? false;
  }

  async setFlag(clinicaId: string, code: string, enabled: boolean) {
    await this.ensureDefaults();
    const flag = await this.prisma.feature_flags.findUnique({
      where: { code },
    });
    if (!flag) {
      throw new NotFoundException('Feature flag não encontrada');
    }

    const existing = await this.prisma.clinica_feature_flags.findUnique({
      where: {
        clinicaId_flagId: { clinicaId, flagId: flag.id },
      },
    });

    if (existing) {
      return this.prisma.clinica_feature_flags.update({
        where: { id: existing.id },
        data: { enabled, updatedAt: new Date() },
      });
    }

    return this.prisma.clinica_feature_flags.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId,
        flagId: flag.id,
        enabled,
        updatedAt: new Date(),
      },
    });
  }
}
