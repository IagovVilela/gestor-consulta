import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import * as crypto from 'crypto';

@Injectable()
export class OnboardingService {
  constructor(private prisma: PrismaService) {}

  async getOrCreate(clinicaId: string) {
    let progress = await this.prisma.onboarding_progress.findUnique({
      where: { clinicaId },
    });
    if (!progress) {
      progress = await this.prisma.onboarding_progress.create({
        data: {
          id: crypto.randomUUID(),
          clinicaId,
          updatedAt: new Date(),
        },
      });
    }
    return this.enrich(progress, clinicaId);
  }

  private async enrich(progress: any, clinicaId: string) {
    const clinica = await this.prisma.clinicas.findUnique({
      where: { id: clinicaId },
      select: {
        logoUrl: true,
        corPrimaria: true,
        slug: true,
        _count: {
          select: {
            profissionais: true,
            expedientes: true,
          },
        },
      },
    });
    if (!clinica) throw new NotFoundException('Clínica não encontrada');

    const especialidadesCount = await this.prisma.especialidades.count({
      where: { active: true },
    });

    const steps = {
      logoDone: progress.logoDone || !!clinica.logoUrl,
      coresDone: progress.coresDone || !!clinica.corPrimaria,
      especialidadesDone: progress.especialidadesDone || especialidadesCount > 0,
      profissionaisDone:
        progress.profissionaisDone || clinica._count.profissionais > 0,
      expedienteDone:
        progress.expedienteDone || clinica._count.expedientes > 0,
      portalDone: progress.portalDone || !!clinica.slug,
    };

    const allDone = Object.values(steps).every(Boolean);
    if (allDone && !progress.completedAt) {
      progress = await this.prisma.onboarding_progress.update({
        where: { clinicaId },
        data: { ...steps, completedAt: new Date(), updatedAt: new Date() },
      });
    }

    return {
      ...progress,
      ...steps,
      completed: !!progress.completedAt || allDone,
      portalUrl: clinica.slug ? `/c/${clinica.slug}` : null,
    };
  }

  async markStep(
    clinicaId: string,
    step:
      | 'logoDone'
      | 'coresDone'
      | 'especialidadesDone'
      | 'profissionaisDone'
      | 'expedienteDone'
      | 'portalDone',
    done = true,
  ) {
    await this.getOrCreate(clinicaId);
    await this.prisma.onboarding_progress.update({
      where: { clinicaId },
      data: { [step]: done, updatedAt: new Date() },
    });
    return this.getOrCreate(clinicaId);
  }
}
