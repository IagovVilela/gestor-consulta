import { Body, Controller, Get, Param, Put, Query, UseGuards } from '@nestjs/common';
import { FeatureFlagsService } from './feature-flags.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { requireClinicaId } from '../../common/tenant/tenant.util';
import { IsBoolean, IsString } from 'class-validator';

class SetFlagDto {
  @IsBoolean()
  enabled: boolean;
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('feature-flags')
export class FeatureFlagsController {
  constructor(private readonly flagsService: FeatureFlagsService) {}

  @Get('catalog')
  @Roles('ADMIN')
  async catalog() {
    return this.flagsService.listCatalog();
  }

  @Get()
  @Roles('ADMIN', 'MEDICO', 'SECRETARIA')
  async listForClinica(
    @CurrentUser() user: any,
    @Query('clinicaId') clinicaId?: string,
  ) {
    const scoped = requireClinicaId(user, clinicaId);
    return this.flagsService.listForClinica(scoped);
  }

  @Put(':code')
  @Roles('ADMIN')
  async setFlag(
    @Param('code') code: string,
    @Body() dto: SetFlagDto,
    @Query('clinicaId') clinicaId: string,
  ) {
    if (!clinicaId) {
      const { BadRequestException } = await import('@nestjs/common');
      throw new BadRequestException('clinicaId é obrigatório');
    }
    return this.flagsService.setFlag(clinicaId, code, dto.enabled);
  }
}
