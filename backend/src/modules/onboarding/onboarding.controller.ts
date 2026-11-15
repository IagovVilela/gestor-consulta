import { Body, Controller, Get, Put, Query, UseGuards } from '@nestjs/common';
import { OnboardingService } from './onboarding.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { requireClinicaId } from '../../common/tenant/tenant.util';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';

class MarkStepDto {
  @IsIn([
    'logoDone',
    'coresDone',
    'especialidadesDone',
    'profissionaisDone',
    'expedienteDone',
    'portalDone',
  ])
  step:
    | 'logoDone'
    | 'coresDone'
    | 'especialidadesDone'
    | 'profissionaisDone'
    | 'expedienteDone'
    | 'portalDone';

  @IsOptional()
  @IsBoolean()
  done?: boolean;
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'MEDICO', 'SECRETARIA')
@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly onboardingService: OnboardingService) {}

  @Get()
  async get(
    @CurrentUser() user: any,
    @Query('clinicaId') clinicaId?: string,
  ) {
    const scoped = requireClinicaId(user, clinicaId);
    return this.onboardingService.getOrCreate(scoped);
  }

  @Put('step')
  async mark(
    @CurrentUser() user: any,
    @Body() dto: MarkStepDto,
    @Query('clinicaId') clinicaId?: string,
  ) {
    const scoped = requireClinicaId(user, clinicaId);
    return this.onboardingService.markStep(
      scoped,
      dto.step,
      dto.done !== false,
    );
  }
}
