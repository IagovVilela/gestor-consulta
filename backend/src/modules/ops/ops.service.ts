import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { requireClinicaId, AuthUser } from '../../common/tenant/tenant.util';
import * as crypto from 'crypto';

@Injectable()
export class OpsService {
  constructor(private prisma: PrismaService) {}

  // ── Reports / metrics ──────────────────────────────────────────

  async listReports(user: AuthUser, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    return this.prisma.saved_reports.findMany({
      where: { clinicaId: id, active: true },
      orderBy: { name: 'asc' },
    });
  }

  async saveReport(
    user: AuthUser,
    data: { name: string; type: string; configJson?: string },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.prisma.saved_reports.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        name: data.name,
        type: data.type,
        configJson: data.configJson,
        updatedAt: new Date(),
      },
    });
  }

  async captureMetrics(user: AuthUser, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const period = start.toISOString().slice(0, 10);

    const [agendadas, atendidas, faltas, pacientes] = await Promise.all([
      this.prisma.consultas.count({
        where: { clinicaId: id, dataHora: { gte: start }, archived: false },
      }),
      this.prisma.consultas.count({
        where: {
          clinicaId: id,
          dataHora: { gte: start },
          status: 'ATENDIDA',
          archived: false,
        },
      }),
      this.prisma.consultas.count({
        where: {
          clinicaId: id,
          dataHora: { gte: start },
          status: 'FALTA',
          archived: false,
        },
      }),
      this.prisma.pacientes.count({
        where: { clinicaId: id, active: true },
      }),
    ]);

    const metrics = [
      { metric: 'consultas_dia', value: agendadas },
      { metric: 'atendidas_dia', value: atendidas },
      { metric: 'faltas_dia', value: faltas },
      { metric: 'pacientes_ativos', value: pacientes },
    ];

    for (const m of metrics) {
      await this.prisma.metric_snapshots.create({
        data: {
          id: crypto.randomUUID(),
          clinicaId: id,
          metric: m.metric,
          value: m.value,
          period,
        },
      });
    }
    return { period, metrics };
  }

  async listMetrics(user: AuthUser, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    return this.prisma.metric_snapshots.findMany({
      where: { clinicaId: id },
      orderBy: { capturedAt: 'desc' },
      take: 100,
    });
  }

  // ── CRM segments ───────────────────────────────────────────────

  async listSegments(user: AuthUser, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    return this.prisma.crm_segments.findMany({
      where: { clinicaId: id, active: true },
    });
  }

  async createSegment(
    user: AuthUser,
    data: { name: string; filterJson?: string },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.prisma.crm_segments.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        name: data.name,
        filterJson: data.filterJson,
        updatedAt: new Date(),
      },
    });
  }

  // ── Stock (no cost) ────────────────────────────────────────────

  async listStock(user: AuthUser, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    return this.prisma.stock_items.findMany({
      where: { clinicaId: id, active: true },
      orderBy: { name: 'asc' },
    });
  }

  async upsertStockItem(
    user: AuthUser,
    data: {
      name: string;
      sku?: string;
      unit?: string;
      quantity?: number;
      minQuantity?: number;
    },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    if (data.sku) {
      const existing = await this.prisma.stock_items.findUnique({
        where: { clinicaId_sku: { clinicaId: id, sku: data.sku } },
      });
      if (existing) {
        return this.prisma.stock_items.update({
          where: { id: existing.id },
          data: {
            name: data.name,
            unit: data.unit || existing.unit,
            minQuantity: data.minQuantity ?? existing.minQuantity,
            quantity: data.quantity ?? existing.quantity,
            active: true,
            updatedAt: new Date(),
          },
        });
      }
    }
    return this.prisma.stock_items.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        name: data.name,
        sku: data.sku,
        unit: data.unit || 'UN',
        quantity: data.quantity ?? 0,
        minQuantity: data.minQuantity ?? 0,
        updatedAt: new Date(),
      },
    });
  }

  async moveStock(
    user: AuthUser,
    data: { itemId: string; delta: number; reason?: string },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    const item = await this.prisma.stock_items.findFirst({
      where: { id: data.itemId, clinicaId: id, active: true },
    });
    if (!item) throw new NotFoundException('Item não encontrado');
    await this.prisma.stock_movements.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        itemId: item.id,
        delta: data.delta,
        reason: data.reason,
      },
    });
    return this.prisma.stock_items.update({
      where: { id: item.id },
      data: {
        quantity: item.quantity + data.delta,
        updatedAt: new Date(),
      },
    });
  }

  // ── Tasks ──────────────────────────────────────────────────────

  async listTasks(user: AuthUser, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    return this.prisma.internal_tasks.findMany({
      where: { clinicaId: id, active: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createTask(
    user: AuthUser,
    data: {
      title: string;
      description?: string;
      dueAt?: string;
      assigneeId?: string;
    },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.prisma.internal_tasks.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        title: data.title,
        description: data.description,
        dueAt: data.dueAt ? new Date(data.dueAt) : null,
        assigneeId: data.assigneeId,
        updatedAt: new Date(),
      },
    });
  }

  async completeTask(user: AuthUser, taskId: string, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    const task = await this.prisma.internal_tasks.findFirst({
      where: { id: taskId, clinicaId: id },
    });
    if (!task) throw new NotFoundException('Tarefa não encontrada');
    return this.prisma.internal_tasks.update({
      where: { id: taskId },
      data: { status: 'DONE', updatedAt: new Date() },
    });
  }

  // ── API keys ───────────────────────────────────────────────────

  async listApiKeys(user: AuthUser, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    return this.prisma.api_keys.findMany({
      where: { clinicaId: id, active: true },
      select: {
        id: true,
        name: true,
        prefix: true,
        lastUsedAt: true,
        createdAt: true,
      },
    });
  }

  async createApiKey(
    user: AuthUser,
    name: string,
    clinicaId?: string,
  ): Promise<{ id: string; name: string; prefix: string; rawKey: string }> {
    const id = requireClinicaId(user, clinicaId);
    const rawKey = `gc_${crypto.randomBytes(24).toString('hex')}`;
    const prefix = rawKey.slice(0, 10);
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const row = await this.prisma.api_keys.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        name,
        keyHash,
        prefix,
      },
    });
    return { id: row.id, name: row.name, prefix, rawKey };
  }

  async revokeApiKey(user: AuthUser, keyId: string, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    const key = await this.prisma.api_keys.findFirst({
      where: { id: keyId, clinicaId: id },
    });
    if (!key) throw new NotFoundException('API key não encontrada');
    return this.prisma.api_keys.update({
      where: { id: keyId },
      data: { active: false, revokedAt: new Date() },
    });
  }

  // ── Webhooks ───────────────────────────────────────────────────

  async listWebhooks(user: AuthUser, clinicaId?: string) {
    const id = requireClinicaId(user, clinicaId);
    return this.prisma.webhook_endpoints.findMany({
      where: { clinicaId: id, active: true },
    });
  }

  async createWebhook(
    user: AuthUser,
    data: { url: string; events: string[]; secret?: string },
    clinicaId?: string,
  ) {
    const id = requireClinicaId(user, clinicaId);
    return this.prisma.webhook_endpoints.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: id,
        url: data.url,
        secret: data.secret,
        events: JSON.stringify(data.events),
        updatedAt: new Date(),
      },
    });
  }

  async enqueueWebhookDelivery(
    clinicaId: string,
    event: string,
    payload: unknown,
  ) {
    const endpoints = await this.prisma.webhook_endpoints.findMany({
      where: { clinicaId, active: true },
    });
    const created = [];
    for (const ep of endpoints) {
      const events: string[] = JSON.parse(ep.events || '[]');
      if (!events.includes(event) && !events.includes('*')) continue;
      created.push(
        await this.prisma.webhook_deliveries.create({
          data: {
            id: crypto.randomUUID(),
            endpointId: ep.id,
            event,
            payload: JSON.stringify(payload),
          },
        }),
      );
    }
    return created;
  }
}
