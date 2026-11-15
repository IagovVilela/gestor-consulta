import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { MessagingService } from './messaging.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ClinicaGuard } from '../../common/guards/clinica.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { requireClinicaId } from '../../common/tenant/tenant.util';

@UseGuards(JwtAuthGuard, ClinicaGuard)
@Controller('messaging')
export class MessagingController {
  constructor(private readonly messaging: MessagingService) {}

  @Get('templates')
  async templates(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.messaging.listTemplates(id);
  }

  @Post('templates')
  async upsertTemplate(
    @Body()
    dto: {
      code: string;
      name: string;
      channel: string;
      subject?: string;
      body: string;
    },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.messaging.upsertTemplate(id, dto);
  }

  @Get('providers')
  async providers(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.messaging.listProviders(id);
  }

  @Post('providers')
  async upsertProvider(
    @Body()
    body: {
      channel: string;
      name: string;
      configJson?: string;
      enabled?: boolean;
    },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.messaging.upsertProvider(id, body);
  }

  @Get('rules')
  async rules(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.messaging.getOrCreateRules(id);
  }

  @Put('rules')
  async updateRules(
    @Body()
    body: Partial<{
      confirmacaoHorasAntes: number;
      lembreteHorasAntes: number;
      lembreteDiaAtivo: boolean;
      posConsultaAtivo: boolean;
      aniversarioAtivo: boolean;
      channelPreferido: string;
    }>,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.messaging.updateRules(id, body);
  }

  @Get('consents')
  async consents(
    @Query('pacienteId') pacienteId?: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.messaging.listConsents(id, pacienteId);
  }

  @Post('consents')
  async setConsent(
    @Body()
    body: {
      pacienteId: string;
      channel: string;
      granted: boolean;
      source?: string;
    },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.messaging.setConsent(id, body);
  }

  @Get('outbox')
  async outbox(
    @Query('status') status?: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.messaging.listOutbox(id, { status });
  }

  @Post('outbox/process')
  async process(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    requireClinicaId(user, clinicaId);
    return this.messaging.processDueOutbox(100);
  }

  @Post('reminders/plan')
  async planReminders(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.messaging.planReminders(id);
  }

  @Post('send')
  async send(
    @Body()
    body: {
      pacienteId: string;
      channel: string;
      templateCode?: string;
      body?: string;
      subject?: string;
    },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.messaging.sendManual(id, body);
  }

  @Get('campaigns')
  async campaigns(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.messaging.listCampaigns(id);
  }

  @Post('campaigns')
  async createCampaign(
    @Body() body: { name: string; channel: string; templateId?: string },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.messaging.createCampaign(id, body);
  }
}
