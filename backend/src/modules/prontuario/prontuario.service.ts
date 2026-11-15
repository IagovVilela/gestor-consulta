import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateProntuarioDto } from './dto/create-prontuario.dto';
import { UpdateProntuarioDto } from './dto/update-prontuario.dto';
import { CreateEvolucaoDto } from './dto/create-evolucao.dto';
import { CreatePrescricaoDto } from './dto/create-prescricao.dto';
import { CreateAnexoDto } from './dto/create-anexo.dto';
import { assertSameClinica, isSystemAdmin, AuthUser } from '../../common/tenant/tenant.util';
import { AuditService } from '../audit/audit.service';
import * as crypto from 'crypto';

@Injectable()
export class ProntuarioService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  private async getConsultaClinicaId(consultaId: string): Promise<string> {
    const consulta = await this.prisma.consultas.findUnique({
      where: { id: consultaId },
      select: { clinicaId: true, status: true },
    });
    if (!consulta) {
      throw new NotFoundException('Consulta não encontrada');
    }
    return consulta.clinicaId;
  }

  private async assertProntuarioAccess(
    prontuarioId: string,
    user: AuthUser,
  ): Promise<{ id: string; consultaId: string; clinicaId: string }> {
    const prontuario = await this.prisma.prontuarios.findUnique({
      where: { id: prontuarioId },
      select: {
        id: true,
        consultaId: true,
        consultas: { select: { clinicaId: true } },
      },
    });
    if (!prontuario) {
      throw new NotFoundException('Prontuário não encontrado');
    }
    assertSameClinica(
      prontuario.consultas.clinicaId,
      user.clinicaId || undefined,
      isSystemAdmin(user),
    );
    return {
      id: prontuario.id,
      consultaId: prontuario.consultaId,
      clinicaId: prontuario.consultas.clinicaId,
    };
  }

  async findByConsulta(consultaId: string, user: AuthUser) {
    const consulta = await this.prisma.consultas.findUnique({
      where: { id: consultaId },
      select: { status: true, clinicaId: true },
    });

    if (!consulta) {
      throw new NotFoundException('Consulta não encontrada');
    }

    assertSameClinica(
      consulta.clinicaId,
      user.clinicaId || undefined,
      isSystemAdmin(user),
    );

    const statusValidos = ['CONFIRMADA', 'EM_ATENDIMENTO', 'ATENDIDA'];
    if (!statusValidos.includes(consulta.status)) {
      throw new BadRequestException(
        `Consulta com status "${consulta.status}" não pode ter prontuário. ` +
          `Apenas consultas CONFIRMADA, EM_ATENDIMENTO ou ATENDIDA podem ter prontuário.`,
      );
    }

    return this.prisma.prontuarios.findUnique({
      where: { consultaId },
      include: {
        consultas: {
          include: {
            pacientes: true,
            profissionais: {
              include: {
                especialidades: true,
              },
            },
          },
        },
        evolucoes: {
          orderBy: {
            createdAt: 'desc',
          },
        },
        prescricoes: true,
        anexos: {
          where: { active: true },
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    });
  }

  async create(createDto: CreateProntuarioDto, user: AuthUser) {
    const clinicaId = await this.getConsultaClinicaId(createDto.consultaId);
    assertSameClinica(
      clinicaId,
      user.clinicaId || undefined,
      isSystemAdmin(user),
    );

    return this.prisma.prontuarios.create({
      data: {
        id: crypto.randomUUID(),
        ...createDto,
        updatedAt: new Date(),
      } as any,
      include: {
        consultas: {
          include: {
            pacientes: true,
          },
        },
      },
    });
  }

  async update(id: string, updateDto: UpdateProntuarioDto, user: AuthUser) {
    await this.assertProntuarioAccess(id, user);
    const current = await this.prisma.prontuarios.findUnique({
      where: { id },
      select: { locked: true },
    });
    if (current?.locked) {
      throw new BadRequestException(
        'Prontuário assinado está bloqueado. Use um adendo clínico.',
      );
    }
    return this.prisma.prontuarios.update({
      where: { id },
      data: updateDto,
    });
  }

  async getHistoricoCompleto(pacienteId: string, user: AuthUser) {
    const paciente = await this.prisma.pacientes.findUnique({
      where: { id: pacienteId },
      select: { clinicaId: true },
    });
    if (!paciente) {
      throw new NotFoundException('Paciente não encontrado');
    }
    assertSameClinica(
      paciente.clinicaId,
      user.clinicaId || undefined,
      isSystemAdmin(user),
    );

    const where: any = {
      pacienteId,
      status: {
        in: ['CONFIRMADA', 'EM_ATENDIMENTO', 'ATENDIDA'],
      },
      archived: false,
    };
    if (!isSystemAdmin(user) && user.clinicaId) {
      where.clinicaId = user.clinicaId;
    }

    return this.prisma.consultas.findMany({
      where,
      include: {
        pacientes: true,
        profissionais: {
          include: {
            especialidades: true,
          },
        },
        prontuarios: {
          include: {
            evolucoes: {
              orderBy: {
                createdAt: 'desc',
              },
            },
            prescricoes: true,
          },
        },
      },
      orderBy: {
        dataHora: 'desc',
      },
    });
  }

  async addEvolucao(
    prontuarioId: string,
    createDto: CreateEvolucaoDto,
    user: AuthUser,
  ) {
    await this.assertProntuarioAccess(prontuarioId, user);
    return this.prisma.evolucoes.create({
      data: {
        id: crypto.randomUUID(),
        prontuarioId,
        ...createDto,
        updatedAt: new Date(),
      } as any,
    });
  }

  async addPrescricao(
    prontuarioId: string,
    createDto: CreatePrescricaoDto,
    user: AuthUser,
  ) {
    await this.assertProntuarioAccess(prontuarioId, user);
    return this.prisma.prescricoes.create({
      data: {
        id: crypto.randomUUID(),
        prontuarioId,
        ...createDto,
        updatedAt: new Date(),
      } as any,
    });
  }

  async findOne(id: string, user: AuthUser) {
    const access = await this.assertProntuarioAccess(id, user);
    await this.audit.write({
      clinicaId: access.clinicaId,
      userId: user.id,
      role: user.role,
      action: 'prontuario.view',
      entity: 'prontuarios',
      entityId: id,
    });
    return this.prisma.prontuarios.findUnique({
      where: { id },
      include: {
        consultas: {
          include: {
            pacientes: true,
            profissionais: {
              include: {
                especialidades: true,
              },
            },
          },
        },
        evolucoes: {
          orderBy: {
            createdAt: 'desc',
          },
        },
        prescricoes: true,
        anexos: {
          where: { active: true },
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    });
  }

  async addAnexo(
    prontuarioId: string,
    createDto: CreateAnexoDto,
    user: AuthUser,
  ) {
    await this.assertProntuarioAccess(prontuarioId, user);
    return this.prisma.anexos_prontuario.create({
      data: {
        id: crypto.randomUUID(),
        prontuarioId,
        ...createDto,
        updatedAt: new Date(),
      } as any,
    });
  }

  async getAnexos(prontuarioId: string, user: AuthUser) {
    await this.assertProntuarioAccess(prontuarioId, user);
    return this.prisma.anexos_prontuario.findMany({
      where: { prontuarioId, active: true },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async removeAnexo(id: string, user: AuthUser) {
    const anexo = await this.prisma.anexos_prontuario.findUnique({
      where: { id },
      select: {
        id: true,
        prontuarioId: true,
        prontuarios: {
          select: {
            consultas: { select: { clinicaId: true } },
          },
        },
      },
    });
    if (!anexo) {
      throw new NotFoundException('Anexo não encontrado');
    }
    assertSameClinica(
      anexo.prontuarios.consultas.clinicaId,
      user.clinicaId || undefined,
      isSystemAdmin(user),
    );

    // Soft-delete — never hard-delete clinical records
    return this.prisma.anexos_prontuario.update({
      where: { id },
      data: { active: false, updatedAt: new Date() },
    });
  }
}
