import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ClinicalService } from './clinical.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ClinicaGuard } from '../../common/guards/clinica.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@UseGuards(JwtAuthGuard, ClinicaGuard)
@Controller('clinical')
export class ClinicalController {
  constructor(private readonly clinical: ClinicalService) {}

  @Get('templates')
  templates(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.clinical.listTemplates(user, clinicaId);
  }

  @Post('templates')
  upsertTemplate(
    @Body() body: { code: string; name: string; fieldsJson: string },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.clinical.upsertTemplate(user, body, clinicaId);
  }

  @Post('prontuarios/:id/assinar')
  sign(@Param('id') id: string, @CurrentUser() user?: any) {
    return this.clinical.signProntuario(id, user);
  }

  @Post('prontuarios/:id/adendo')
  addendum(
    @Param('id') id: string,
    @Body('content') content: string,
    @CurrentUser() user?: any,
  ) {
    return this.clinical.addAddendum(id, user, content);
  }

  @Get('allergies')
  allergies(
    @Query('pacienteId') pacienteId: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.clinical.listAllergies(user, pacienteId, clinicaId);
  }

  @Post('allergies')
  addAllergy(
    @Body()
    body: {
      pacienteId: string;
      substance: string;
      reaction?: string;
      severity?: string;
    },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.clinical.addAllergy(user, body, clinicaId);
  }

  @Get('medications')
  medications(
    @Query('pacienteId') pacienteId: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.clinical.listMedications(user, pacienteId, clinicaId);
  }

  @Post('medications')
  addMedication(
    @Body()
    body: {
      pacienteId: string;
      name: string;
      dose?: string;
      frequency?: string;
    },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.clinical.addMedication(user, body, clinicaId);
  }

  @Get('vitals')
  vitals(
    @Query('pacienteId') pacienteId: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.clinical.listVitals(user, pacienteId, clinicaId);
  }

  @Post('vitals')
  addVitals(
    @Body() body: any,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.clinical.addVitals(user, body, clinicaId);
  }

  @Post('prontuarios/:id/prescricao-itens')
  prescriptionItem(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user?: any,
  ) {
    return this.clinical.addPrescriptionItem(user, id, body);
  }

  @Post('tele')
  tele(
    @Body('consultaId') consultaId: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.clinical.createTeleVisit(user, consultaId, clinicaId);
  }

  @Post('ai-draft')
  aiDraft(
    @Body() body: { consultaId: string; draftText: string },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.clinical.saveAiDraft(user, body, clinicaId);
  }
}
