import { Controller, Get, UseGuards, Query } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ClinicaGuard } from '../../common/guards/clinica.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { resolveClinicaId } from '../../common/tenant/tenant.util';

@UseGuards(JwtAuthGuard, ClinicaGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('metrics')
  async getMetrics(
    @CurrentUser() user: any,
    @Query('clinicaId') clinicaId?: string,
  ) {
    const finalClinicaId = resolveClinicaId(user, clinicaId);
    return this.dashboardService.getMetrics(
      user.id,
      user.role,
      finalClinicaId,
    );
  }

  @Get('consultas-hoje')
  async getConsultasHoje(
    @CurrentUser() user: any,
    @Query('clinicaId') clinicaId?: string,
  ) {
    const finalClinicaId = resolveClinicaId(user, clinicaId);
    return this.dashboardService.getConsultasHoje(
      user.id,
      user.role,
      finalClinicaId,
    );
  }

  @Get('atendimentos-periodo')
  async getAtendimentosPeriodo(
    @CurrentUser() user: any,
    @Query('inicio') inicio: string,
    @Query('fim') fim: string,
    @Query('clinicaId') clinicaId?: string,
  ) {
    const finalClinicaId = resolveClinicaId(user, clinicaId);
    return this.dashboardService.getAtendimentosPorPeriodo(
      user.id,
      user.role,
      new Date(inicio),
      new Date(fim),
      finalClinicaId,
    );
  }
}
