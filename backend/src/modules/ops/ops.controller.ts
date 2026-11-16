import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { OpsService } from './ops.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ClinicaGuard } from '../../common/guards/clinica.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@UseGuards(JwtAuthGuard, ClinicaGuard)
@Controller('ops')
export class OpsController {
  constructor(private readonly ops: OpsService) {}

  @Get('reports')
  reports(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.listReports(user, clinicaId);
  }

  @Post('reports')
  saveReport(
    @Body() body: { name: string; type: string; configJson?: string },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.saveReport(user, body, clinicaId);
  }

  @Post('metrics/capture')
  capture(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.captureMetrics(user, clinicaId);
  }

  @Get('metrics')
  metrics(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.listMetrics(user, clinicaId);
  }

  @Get('bi')
  bi(
    @Query('clinicaId') clinicaId?: string,
    @Query('days') days?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.biSummary(user, clinicaId, days ? Number(days) : 30);
  }

  @Post('crm/campaigns')
  crmCampaign(
    @Body()
    body: {
      name: string;
      segmentId?: string;
      channel?: string;
      body?: string;
      subject?: string;
    },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.runCrmCampaign(user, body, clinicaId);
  }

  @Get('segments')
  segments(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.listSegments(user, clinicaId);
  }

  @Post('segments')
  createSegment(
    @Body() body: { name: string; filterJson?: string },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.createSegment(user, body, clinicaId);
  }

  @Get('stock')
  stock(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.listStock(user, clinicaId);
  }

  @Post('stock')
  upsertStock(
    @Body() body: any,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.upsertStockItem(user, body, clinicaId);
  }

  @Post('stock/move')
  moveStock(
    @Body() body: { itemId: string; delta: number; reason?: string },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.moveStock(user, body, clinicaId);
  }

  @Get('tasks')
  tasks(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.listTasks(user, clinicaId);
  }

  @Post('tasks')
  createTask(
    @Body() body: any,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.createTask(user, body, clinicaId);
  }

  @Put('tasks/:id/complete')
  completeTask(
    @Param('id') id: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.completeTask(user, id, clinicaId);
  }

  @Get('api-keys')
  apiKeys(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.listApiKeys(user, clinicaId);
  }

  @Post('api-keys')
  createApiKey(
    @Body('name') name: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.createApiKey(user, name || 'default', clinicaId);
  }

  @Post('api-keys/:id/revoke')
  revokeApiKey(
    @Param('id') id: string,
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.revokeApiKey(user, id, clinicaId);
  }

  @Get('webhooks')
  webhooks(
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.listWebhooks(user, clinicaId);
  }

  @Post('webhooks')
  createWebhook(
    @Body() body: { url: string; events: string[]; secret?: string },
    @Query('clinicaId') clinicaId?: string,
    @CurrentUser() user?: any,
  ) {
    return this.ops.createWebhook(user, body, clinicaId);
  }
}
