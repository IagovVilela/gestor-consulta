import {
  Controller,
  Get,
  Put,
  Post,
  Param,
  Query,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ConsultasService } from './consultas.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ClinicaGuard } from '../../common/guards/clinica.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { consultas_status } from '@prisma/client';
import { FinalizarConsultaDto } from './dto/finalizar-consulta.dto';
import { resolveClinicaId } from '../../common/tenant/tenant.util';

@UseGuards(JwtAuthGuard, ClinicaGuard)
@Controller('consultas')
export class ConsultasController {
  constructor(private readonly consultasService: ConsultasService) {}

  @Get()
  async findAll(
    @Query('status') status?: string,
    @Query('profissionalId') profissionalId?: string,
    @Query('pacienteId') pacienteId?: string,
    @Query('clinicaId') clinicaId?: string,
    @Query('includeArchived') includeArchived?: string,
    @CurrentUser() user?: any,
  ) {
    const filterClinicaId = resolveClinicaId(user, clinicaId);

    return this.consultasService.findAll({
      status: status as consultas_status,
      profissionalId,
      pacienteId,
      clinicaId: filterClinicaId,
      includeArchived: includeArchived === 'true',
    });
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user?: any) {
    const filterClinicaId = resolveClinicaId(user, undefined);
    return this.consultasService.findOne(id, filterClinicaId);
  }

  @Put(':id/status')
  async updateStatus(
    @Param('id') id: string,
    @Body('status') status: consultas_status,
    @CurrentUser() user: any,
  ) {
    return this.consultasService.updateStatus(id, status, user);
  }

  @Post(':id/iniciar')
  async iniciarAtendimento(@Param('id') id: string, @CurrentUser() user: any) {
    return this.consultasService.iniciarAtendimento(id, user);
  }

  @Post(':id/finalizar')
  async finalizarAtendimento(
    @Param('id') id: string,
    @Body() dto: FinalizarConsultaDto,
    @CurrentUser() user: any,
  ) {
    return this.consultasService.finalizarAtendimento(id, dto, user);
  }

  @Post(':id/arquivar')
  async arquivar(@Param('id') id: string, @CurrentUser() user: any) {
    return this.consultasService.arquivar(id, user);
  }

  @Post(':id/desarquivar')
  async desarquivar(@Param('id') id: string, @CurrentUser() user: any) {
    return this.consultasService.desarquivar(id, user);
  }
}
