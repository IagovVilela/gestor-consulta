import {
  Body,
  Controller,
  Get,
  Headers,
  MessageEvent,
  Param,
  Post,
  Put,
  Query,
  Sse,
} from '@nestjs/common';
import { Observable, interval, switchMap, startWith } from 'rxjs';
import { PortalService } from './portal.service';
import { AgendarDto } from './dto/agendar.dto';
import { AcessarDto } from './dto/acessar.dto';
import { AlterarConsultaDto } from './dto/alterar-consulta.dto';
import { VerificarOtpDto } from './dto/verificar-otp.dto';
import { ConsentDto } from './dto/consent.dto';
import { FormResponseDto } from './dto/form-response.dto';
import { NpsDto } from './dto/nps.dto';

@Controller('portal')
export class PortalController {
  constructor(private readonly portalService: PortalService) {}

  @Get(':slug/tv')
  tvPanel(@Param('slug') slug: string) {
    return this.portalService.tvPanel(slug);
  }

  /** Server-Sent Events — painel TV em tempo quase real */
  @Sse(':slug/tv/stream')
  tvStream(@Param('slug') slug: string): Observable<MessageEvent> {
    return interval(5000).pipe(
      startWith(0),
      switchMap(async () => {
        const data = await this.portalService.tvPanel(slug);
        return { data } as MessageEvent;
      }),
    );
  }

  @Get(':slug/horarios')
  horarios(
    @Param('slug') slug: string,
    @Query('profissionalId') profissionalId: string,
    @Query('data') data: string,
    @Query('ignorar') ignorar?: string,
  ) {
    return this.portalService.horarios(slug, profissionalId, data, ignorar);
  }

  @Get(':slug/consultas')
  consultas(
    @Param('slug') slug: string,
    @Headers('authorization') authorization?: string,
  ) {
    return this.portalService.minhasConsultas(slug, authorization);
  }

  @Get(':slug/forms')
  forms(@Param('slug') slug: string) {
    return this.portalService.listFormTemplates(slug);
  }

  @Get(':slug/dependentes')
  dependentes(
    @Param('slug') slug: string,
    @Headers('authorization') authorization?: string,
  ) {
    return this.portalService.listDependents(slug, authorization);
  }

  @Post(':slug/agendar')
  agendar(@Param('slug') slug: string, @Body() dto: AgendarDto) {
    return this.portalService.agendar(slug, dto);
  }

  @Post(':slug/acessar')
  acessar(@Param('slug') slug: string, @Body() dto: AcessarDto) {
    return this.portalService.acessar(slug, dto);
  }

  @Post(':slug/verificar-otp')
  verificarOtp(@Param('slug') slug: string, @Body() dto: VerificarOtpDto) {
    return this.portalService.verificarOtp(slug, dto);
  }

  @Post(':slug/consentimentos')
  consent(
    @Param('slug') slug: string,
    @Body() dto: ConsentDto,
    @Headers('authorization') authorization?: string,
  ) {
    return this.portalService.recordConsent(slug, authorization, dto);
  }

  @Post(':slug/forms')
  submitForm(
    @Param('slug') slug: string,
    @Body() dto: FormResponseDto,
    @Headers('authorization') authorization?: string,
  ) {
    return this.portalService.submitForm(slug, authorization, dto);
  }

  @Post(':slug/nps')
  nps(
    @Param('slug') slug: string,
    @Body() dto: NpsDto,
    @Headers('authorization') authorization?: string,
  ) {
    return this.portalService.submitNps(slug, authorization, dto);
  }

  @Put(':slug/consultas/:id')
  alterar(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() dto: AlterarConsultaDto,
    @Headers('authorization') authorization?: string,
  ) {
    return this.portalService.alterar(slug, id, dto, authorization);
  }

  @Post(':slug/consultas/:id/cancelar')
  cancelar(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Headers('authorization') authorization?: string,
  ) {
    return this.portalService.cancelar(slug, id, authorization);
  }

  @Get(':slug')
  getClinica(@Param('slug') slug: string) {
    return this.portalService.getClinica(slug);
  }
}
