import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuditService } from './audit.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ClinicaGuard } from '../../common/guards/clinica.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { requireClinicaId } from '../../common/tenant/tenant.util';

@UseGuards(JwtAuthGuard, RolesGuard, ClinicaGuard)
@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Roles('ADMIN', 'MEDICO', 'SECRETARIA')
  async list(
    @CurrentUser() user: any,
    @Query('clinicaId') clinicaId?: string,
    @Query('action') action?: string,
    @Query('entity') entity?: string,
    @Query('userId') userId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    // Only clinic owners / ADMIN should browse audit — SECRETARIA without owner blocked by ClinicAdmin later if needed
    if (
      user.role?.toUpperCase() === 'SECRETARIA' &&
      !user.isClinicOwner
    ) {
      // Secretaries who are not owners cannot browse clinical audit
      const { ForbiddenException } = await import('@nestjs/common');
      throw new ForbiddenException('Acesso negado ao log de auditoria');
    }

    const scoped = requireClinicaId(user, clinicaId);
    return this.auditService.findAll({
      clinicaId: scoped,
      action,
      entity,
      userId,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      page: page ? parseInt(page, 10) : 1,
      pageSize: pageSize ? parseInt(pageSize, 10) : 50,
    });
  }
}
