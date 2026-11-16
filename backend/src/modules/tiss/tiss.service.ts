import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { AuthUser, requireClinicaId } from '../../common/tenant/tenant.util';
import * as crypto from 'crypto';

@Injectable()
export class TissService {
  constructor(
    private prisma: PrismaService,
    private flags: FeatureFlagsService,
  ) {}

  private async assertEnabled(clinicaId: string) {
    const on = await this.flags.isEnabled(clinicaId, 'tiss');
    if (!on) {
      throw new ForbiddenException(
        'Módulo TISS desabilitado (ative a feature flag tiss nesta clínica)',
      );
    }
  }

  async listOperadoras(user: AuthUser, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    await this.assertEnabled(id);
    return this.prisma.tiss_operadoras.findMany({
      where: { clinicaId: id, active: true },
      include: { planos: { where: { active: true } } },
      orderBy: { nome: 'asc' },
    });
  }

  async createOperadora(
    user: AuthUser,
    data: { nome: string; codigoAns?: string; cnpj?: string },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    await this.assertEnabled(id);
    return this.prisma.tiss_operadoras.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        nome: data.nome,
        codigoAns: data.codigoAns,
        cnpj: data.cnpj,
        updatedAt: new Date(),
      },
    });
  }

  async createPlano(
    user: AuthUser,
    data: { operadoraId: string; nome: string; codigoPlano?: string },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    await this.assertEnabled(id);
    const op = await this.prisma.tiss_operadoras.findFirst({
      where: { id: data.operadoraId, clinicaId: id, active: true },
    });
    if (!op) throw new NotFoundException('Operadora não encontrada');
    return this.prisma.tiss_planos_convenio.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        operadoraId: data.operadoraId,
        nome: data.nome,
        codigoPlano: data.codigoPlano,
        updatedAt: new Date(),
      },
    });
  }

  async listGuias(user: AuthUser, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    await this.assertEnabled(id);
    return this.prisma.tiss_guias.findMany({
      where: { clinicaId: id, active: true },
      include: { operadora: true, plano: true, lote: true, glosas: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createGuia(
    user: AuthUser,
    data: {
      operadoraId: string;
      planoId?: string;
      consultaId?: string;
      pacienteId?: string;
      numeroGuia: string;
      tipoGuia?: string;
      valorInformado?: number;
    },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    await this.assertEnabled(id);
    return this.prisma.tiss_guias.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        operadoraId: data.operadoraId,
        planoId: data.planoId,
        consultaId: data.consultaId,
        pacienteId: data.pacienteId,
        numeroGuia: data.numeroGuia,
        tipoGuia: data.tipoGuia || 'CONSULTA',
        valorInformado: data.valorInformado,
        updatedAt: new Date(),
      },
    });
  }

  async createLote(
    user: AuthUser,
    data: { numeroLote: string; guiaIds?: string[] },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    await this.assertEnabled(id);
    const lote = await this.prisma.tiss_lotes.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        numeroLote: data.numeroLote,
        updatedAt: new Date(),
      },
    });
    if (data.guiaIds?.length) {
      await this.prisma.tiss_guias.updateMany({
        where: { id: { in: data.guiaIds }, clinicaId: id },
        data: { loteId: lote.id, status: 'NO_LOTE', updatedAt: new Date() },
      });
    }
    return this.prisma.tiss_lotes.findUnique({
      where: { id: lote.id },
      include: { guias: true },
    });
  }

  async addGlosa(
    user: AuthUser,
    guiaId: string,
    data: { codigo?: string; motivo: string; valor?: number },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    await this.assertEnabled(id);
    const guia = await this.prisma.tiss_guias.findFirst({
      where: { id: guiaId, clinicaId: id },
    });
    if (!guia) throw new NotFoundException('Guia não encontrada');
    const glosa = await this.prisma.tiss_glosas.create({
      data: {
        id: crypto.randomUUID(),
        guiaId,
        codigo: data.codigo,
        motivo: data.motivo,
        valor: data.valor,
      },
    });
    await this.prisma.tiss_guias.update({
      where: { id: guiaId },
      data: { status: 'GLOSADA', updatedAt: new Date() },
    });
    return glosa;
  }
}
