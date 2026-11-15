import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { RelatoriosService } from './relatorios.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ClinicaGuard } from '../../common/guards/clinica.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { requireClinicaId } from '../../common/tenant/tenant.util';

@UseGuards(JwtAuthGuard, RolesGuard, ClinicaGuard)
@Controller('relatorios')
export class RelatoriosController {
  constructor(private readonly relatoriosService: RelatoriosService) {}

  @Get('atendimentos')
  async getAtendimentos(
    @Query('inicio') inicio: string,
    @Query('fim') fim: string,
    @Query('profissionalId') profissionalId: string | undefined,
    @Query('clinicaId') clinicaId: string | undefined,
    @CurrentUser() user: any,
  ) {
    const scopedClinicaId = requireClinicaId(user, clinicaId);
    return this.relatoriosService.getAtendimentos(
      new Date(inicio),
      new Date(fim),
      scopedClinicaId,
      profissionalId,
    );
  }

  @Get('financeiro')
  async getFinanceiro(
    @Query('inicio') inicio: string,
    @Query('fim') fim: string,
    @Query('profissionalId') profissionalId: string | undefined,
    @Query('clinicaId') clinicaId: string | undefined,
    @CurrentUser() user: any,
  ) {
    const scopedClinicaId = requireClinicaId(user, clinicaId);
    return this.relatoriosService.getFinanceiro(
      new Date(inicio),
      new Date(fim),
      scopedClinicaId,
      profissionalId,
    );
  }

  @Get('pacientes')
  @Roles('ADMIN', 'MEDICO')
  async getPacientes(
    @Query('clinicaId') clinicaId: string | undefined,
    @CurrentUser() user: any,
  ) {
    const scopedClinicaId = requireClinicaId(user, clinicaId);
    return this.relatoriosService.getPacientes(scopedClinicaId);
  }

  @Get('profissional')
  @Roles('ADMIN', 'MEDICO', 'SECRETARIA')
  async getPorProfissional(
    @Query('inicio') inicio: string,
    @Query('fim') fim: string,
    @Query('clinicaId') clinicaId: string | undefined,
    @CurrentUser() user: any,
  ) {
    const scopedClinicaId = requireClinicaId(user, clinicaId);
    return this.relatoriosService.getPorProfissional(
      new Date(inicio),
      new Date(fim),
      scopedClinicaId,
    );
  }

  @Get('pagamentos')
  @Roles('ADMIN', 'MEDICO', 'SECRETARIA')
  async getPagamentos(
    @Query('inicio') inicio: string,
    @Query('fim') fim: string,
    @Query('profissionalId') profissionalId: string | undefined,
    @Query('clinicaId') clinicaId: string | undefined,
    @CurrentUser() user: any,
  ) {
    const scopedClinicaId = requireClinicaId(user, clinicaId);
    return this.relatoriosService.getPagamentos(
      new Date(inicio),
      new Date(fim),
      scopedClinicaId,
      profissionalId,
    );
  }
}
