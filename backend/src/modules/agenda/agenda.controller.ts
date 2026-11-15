import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Header,
  Res,
  BadRequestException,
} from '@nestjs/common';
import { Response } from 'express';
import { AgendaService } from './agenda.service';
import { CreateAgendaDto } from './dto/create-agenda.dto';
import { UpdateAgendaDto } from './dto/update-agenda.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ClinicaGuard } from '../../common/guards/clinica.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  requireClinicaId,
  resolveClinicaId,
} from '../../common/tenant/tenant.util';
import { isReceptionAction, ReceptionAction } from './reception-flow';

@UseGuards(JwtAuthGuard, ClinicaGuard)
@Controller('agenda')
export class AgendaController {
  constructor(private readonly agendaService: AgendaService) {}

  @Get()
  async findAll(
    @Query('dataInicio') dataInicio?: string,
    @Query('dataFim') dataFim?: string,
    @Query('profissionalId') profissionalId?: string,
    @Query('resourceId') resourceId?: string,
    @Query('status') status?: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const filterClinicaId = resolveClinicaId(user, clinicaId);
    return this.agendaService.findAll({
      dataInicio: dataInicio ? new Date(dataInicio) : undefined,
      dataFim: dataFim ? new Date(dataFim) : undefined,
      profissionalId,
      resourceId,
      status,
      clinicaId: filterClinicaId,
    });
  }

  @Get('recepcao')
  async receptionBoard(
    @Query('date') date?: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.receptionBoard(id, date);
  }

  @Get('tipos')
  async listTypes(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.listTypes(id);
  }

  @Post('tipos')
  async createType(
    @Body()
    body: { code: string; name: string; durationMin?: number; color?: string },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.createType(id, body);
  }

  @Get('recursos')
  async listResources(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.listResources(id);
  }

  @Post('recursos')
  async createResource(
    @Body() body: { name: string; type?: string },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.createResource(id, body);
  }

  @Delete('recursos/:id')
  async deleteResource(
    @Param('id') resourceId: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.softDeleteResource(resourceId, id);
  }

  @Get('waitlist')
  async listWaitlist(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.listWaitlist(id);
  }

  @Post('waitlist')
  async addWaitlist(
    @Body()
    body: {
      pacienteId: string;
      profissionalId?: string;
      periodStart?: string;
      periodEnd?: string;
      notes?: string;
      priority?: number;
    },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.addWaitlist(id, body);
  }

  @Post('waitlist/:id/oferecer')
  async offerWaitlist(
    @Param('id') entryId: string,
    @Body() body: { consultaId: string; offerMinutes?: number },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.offerWaitlistSlot(
      entryId,
      id,
      body.consultaId,
      body.offerMinutes,
    );
  }

  @Post('waitlist/:id/aceitar')
  async acceptWaitlist(
    @Param('id') entryId: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.acceptWaitlistOffer(entryId, id);
  }

  @Delete('waitlist/:id')
  async cancelWaitlist(
    @Param('id') entryId: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.cancelWaitlist(entryId, id);
  }

  @Get('feriados')
  async listHolidays(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.listHolidays(id);
  }

  @Post('feriados')
  async createHoliday(
    @Body() body: { date: string; name: string },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.createHoliday(id, body);
  }

  @Get('folgas')
  async listLeaves(
    @Query('profissionalId') profissionalId?: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.listLeaves(id, profissionalId);
  }

  @Post('folgas')
  async createLeave(
    @Body()
    body: {
      profissionalId: string;
      startAt: string;
      endAt: string;
      reason?: string;
    },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.createLeave(id, body);
  }

  @Post('bloqueios')
  async createBlock(
    @Body()
    body: {
      profissionalId: string;
      startAt: string;
      endAt: string;
      reason?: string;
    },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.createBatchBlock(id, body);
  }

  @Get('regras')
  async getRules(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.getOrCreateRules(id);
  }

  @Put('regras')
  async updateRules(
    @Body()
    body: Partial<{
      minAntecedenciaHoras: number;
      maxAntecedenciaDias: number;
      cancelamentoLimiteHoras: number;
      maxAgendamentosSimultaneos: number;
      retornoGratuitoDias: number;
    }>,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.updateRules(id, body);
  }

  @Get('pacotes')
  async listPackages(
    @Query('pacienteId') pacienteId?: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.listPackages(id, pacienteId);
  }

  @Post('pacotes')
  async createPackage(
    @Body()
    body: {
      pacienteId: string;
      profissionalId?: string;
      totalSessions: number;
      name?: string;
    },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.agendaService.createPackage(id, body);
  }

  @Get('ical')
  @Header('Content-Type', 'text/calendar; charset=utf-8')
  async exportIcal(
    @Query('dataInicio') dataInicio: string,
    @Query('dataFim') dataFim: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
    @Res() res?: Response,
  ) {
    const id = requireClinicaId(user, clinicaId);
    const ical = await this.agendaService.exportIcal(
      id,
      new Date(dataInicio || Date.now()),
      new Date(dataFim || Date.now() + 7 * 86400000),
    );
    res!.setHeader(
      'Content-Disposition',
      'attachment; filename="agenda.ics"',
    );
    return res!.send(ical);
  }

  @Post()
  async create(
    @Body() createDto: CreateAgendaDto,
    @CurrentUser() user?: any,
  ) {
    if (!createDto.clinicaId && user?.role !== 'ADMIN' && user?.clinicaId) {
      createDto.clinicaId = user.clinicaId;
    }
    if (user?.role !== 'ADMIN' && user?.clinicaId) {
      createDto.clinicaId = user.clinicaId;
    }
    return this.agendaService.create(createDto);
  }

  @Get('horarios')
  async getHorarios(
    @Query('profissionalId') profissionalId: string,
    @Query('data') data: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const filterClinicaId = resolveClinicaId(user, clinicaId);
    return this.agendaService.getHorarios(
      profissionalId,
      data,
      filterClinicaId,
    );
  }

  @Get('disponibilidade')
  async getDisponibilidade(
    @Query('profissionalId') profissionalId: string,
    @Query('data') data: string,
  ) {
    return this.agendaService.getDisponibilidade(
      profissionalId,
      new Date(data),
    );
  }

  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdateAgendaDto,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const filter = resolveClinicaId(user, clinicaId);
    return this.agendaService.update(id, updateDto, filter);
  }

  @Delete(':id')
  async remove(
    @Param('id') id: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const filter = resolveClinicaId(user, clinicaId);
    return this.agendaService.remove(id, filter);
  }

  @Post(':id/confirmar')
  async confirmar(
    @Param('id') id: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const filter = resolveClinicaId(user, clinicaId);
    return this.agendaService.confirmar(id, filter);
  }

  @Post(':id/recepcao/:action')
  async receptionAction(
    @Param('id') id: string,
    @Param('action') action: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    if (!isReceptionAction(action)) {
      throw new BadRequestException(`Ação de recepção inválida: ${action}`);
    }
    const filter = resolveClinicaId(user, clinicaId);
    return this.agendaService.applyReception(
      id,
      action as ReceptionAction,
      filter,
    );
  }

  @Put(':id/reagendar')
  async reagendar(
    @Param('id') id: string,
    @Body('dataHora') dataHora: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    const filter = resolveClinicaId(user, clinicaId);
    return this.agendaService.reagendar(id, new Date(dataHora), filter);
  }
}
