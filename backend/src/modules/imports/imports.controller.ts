import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ImportsService, PacienteImportRow } from './imports.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { requireClinicaId } from '../../common/tenant/tenant.util';

@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Controller('imports')
export class ImportsController {
  constructor(private readonly importsService: ImportsService) {}

  @Post('pacientes/preview')
  @Roles('ADMIN', 'MEDICO')
  @RequirePermissions('pacientes.importar')
  preview(@Body('rows') rows: PacienteImportRow[]) {
    return this.importsService.preview(rows || []);
  }

  @Post('pacientes')
  @Roles('ADMIN', 'MEDICO')
  @RequirePermissions('pacientes.importar')
  commit(
    @CurrentUser() user: any,
    @Body('rows') rows: PacienteImportRow[],
    @Query('clinicaId') clinicaId?: string,
  ) {
    const scoped = requireClinicaId(user, clinicaId);
    return this.importsService.commit(scoped, user.id, rows || []);
  }

  @Get('pacientes/:jobId')
  @Roles('ADMIN', 'MEDICO')
  getJob(
    @CurrentUser() user: any,
    @Param('jobId') jobId: string,
    @Query('clinicaId') clinicaId?: string,
  ) {
    const scoped = requireClinicaId(user, clinicaId);
    return this.importsService.getJob(scoped, jobId);
  }
}
