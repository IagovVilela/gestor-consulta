import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { TissService } from './tiss.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ClinicaGuard } from '../../common/guards/clinica.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@UseGuards(JwtAuthGuard, ClinicaGuard)
@Controller('tiss')
export class TissController {
  constructor(private readonly tiss: TissService) {}

  @Get('operadoras')
  operadoras(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.tiss.listOperadoras(user, clinicaId);
  }

  @Post('operadoras')
  createOperadora(
    @Body() body: { nome: string; codigoAns?: string; cnpj?: string },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.tiss.createOperadora(user, body, clinicaId);
  }

  @Post('planos')
  createPlano(
    @Body() body: { operadoraId: string; nome: string; codigoPlano?: string },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.tiss.createPlano(user, body, clinicaId);
  }

  @Get('guias')
  guias(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.tiss.listGuias(user, clinicaId);
  }

  @Post('guias')
  createGuia(
    @Body() body: any,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.tiss.createGuia(user, body, clinicaId);
  }

  @Post('lotes')
  createLote(
    @Body() body: { numeroLote: string; guiaIds?: string[] },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.tiss.createLote(user, body, clinicaId);
  }

  @Post('guias/:id/glosas')
  addGlosa(
    @Param('id') id: string,
    @Body() body: { codigo?: string; motivo: string; valor?: number },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.tiss.addGlosa(user, id, body, clinicaId);
  }
}
