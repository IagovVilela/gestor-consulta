import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import {
  DEFAULT_MESSAGE_TEMPLATES,
  renderTemplate,
} from './template-renderer';
import * as crypto from 'crypto';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MessagingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MessagingService.name);
  private timer: NodeJS.Timeout | null = null;
  private defaultsReady = new Set<string>();

  constructor(
    private prisma: PrismaService,
    private flags: FeatureFlagsService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      this.processDueOutbox(50).catch((err) =>
        this.logger.warn(`Outbox tick failed: ${err?.message || err}`),
      );
    }, 60_000);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async assertMessagingEnabled(clinicaId: string) {
    const enabled = await this.flags.isEnabled(clinicaId, 'messaging');
    if (!enabled) {
      throw new ForbiddenException(
        'Mensageria desabilitada para esta clínica (feature flag messaging)',
      );
    }
  }

  async ensureDefaults(clinicaId: string) {
    if (this.defaultsReady.has(clinicaId)) return;
    const now = new Date();
    const existing = await this.prisma.message_templates.findMany({
      where: { clinicaId },
      select: { code: true, channel: true },
    });
    const have = new Set(existing.map((t) => `${t.code}:${t.channel}`));
    for (const t of DEFAULT_MESSAGE_TEMPLATES) {
      if (have.has(`${t.code}:${t.channel}`)) continue;
      await this.prisma.message_templates.create({
        data: {
          id: crypto.randomUUID(),
          clinicaId,
          code: t.code,
          name: t.name,
          channel: t.channel,
          subject: t.subject,
          body: t.body,
          updatedAt: now,
        },
      });
    }

    const consoleProvider = await this.prisma.message_provider_configs.findUnique(
      {
        where: {
          clinicaId_channel: { clinicaId, channel: 'CONSOLE' },
        },
      },
    );
    if (!consoleProvider) {
      await this.prisma.message_provider_configs.create({
        data: {
          id: crypto.randomUUID(),
          clinicaId,
          channel: 'CONSOLE',
          name: 'Console (dry-run)',
          configJson: JSON.stringify({ mode: 'dry-run' }),
          enabled: true,
          updatedAt: now,
        },
      });
    }

    const emailProvider = await this.prisma.message_provider_configs.findUnique(
      {
        where: {
          clinicaId_channel: { clinicaId, channel: 'EMAIL' },
        },
      },
    );
    if (!emailProvider && process.env.SMTP_HOST) {
      await this.prisma.message_provider_configs.create({
        data: {
          id: crypto.randomUUID(),
          clinicaId,
          channel: 'EMAIL',
          name: 'SMTP',
          configJson: JSON.stringify({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || 587),
            secure: process.env.SMTP_SECURE === 'true',
            user: process.env.SMTP_USER || '',
            pass: process.env.SMTP_PASS || '',
            from: process.env.SMTP_FROM || process.env.SMTP_USER || '',
          }),
          enabled: true,
          updatedAt: now,
        },
      });
    }

    await this.getOrCreateRules(clinicaId);
    this.defaultsReady.add(clinicaId);
  }

  private async sendViaSmtp(
    configJson: string | null | undefined,
    to: string,
    subject: string,
    body: string,
  ): Promise<{ messageId: string }> {
    const cfg = configJson
      ? JSON.parse(configJson)
      : {
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT || 587),
          secure: process.env.SMTP_SECURE === 'true',
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
          from: process.env.SMTP_FROM || process.env.SMTP_USER,
        };

    if (!cfg?.host) {
      throw new BadRequestException(
        'SMTP não configurado (provider EMAIL ou env SMTP_HOST)',
      );
    }

    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port || 587,
      secure: !!cfg.secure,
      auth: cfg.user
        ? { user: cfg.user, pass: cfg.pass || '' }
        : undefined,
    });

    const info = await transporter.sendMail({
      from: cfg.from || cfg.user,
      to,
      subject,
      text: body,
    });

    this.logger.log(`[SMTP] → ${to}: ${subject} (${info.messageId})`);
    return { messageId: info.messageId || `smtp-${crypto.randomUUID()}` };
  }

  async listTemplates(clinicaId: string) {
    await this.ensureDefaults(clinicaId);
    return this.prisma.message_templates.findMany({
      where: { clinicaId, active: true },
      orderBy: { code: 'asc' },
    });
  }

  async upsertTemplate(
    clinicaId: string,
    data: {
      code: string;
      name: string;
      channel: string;
      subject?: string;
      body: string;
    },
  ) {
    await this.assertMessagingEnabled(clinicaId);
    const existing = await this.prisma.message_templates.findUnique({
      where: {
        clinicaId_code_channel: {
          clinicaId,
          code: data.code,
          channel: data.channel,
        },
      },
    });
    if (existing) {
      return this.prisma.message_templates.update({
        where: { id: existing.id },
        data: {
          name: data.name,
          subject: data.subject,
          body: data.body,
          active: true,
          updatedAt: new Date(),
        },
      });
    }
    return this.prisma.message_templates.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId,
        code: data.code,
        name: data.name,
        channel: data.channel,
        subject: data.subject,
        body: data.body,
        updatedAt: new Date(),
      },
    });
  }

  async listProviders(clinicaId: string) {
    await this.ensureDefaults(clinicaId);
    return this.prisma.message_provider_configs.findMany({
      where: { clinicaId, active: true },
    });
  }

  async upsertProvider(
    clinicaId: string,
    data: {
      channel: string;
      name: string;
      configJson?: string;
      enabled?: boolean;
    },
  ) {
    await this.assertMessagingEnabled(clinicaId);
    const existing = await this.prisma.message_provider_configs.findUnique({
      where: {
        clinicaId_channel: { clinicaId, channel: data.channel },
      },
    });
    if (existing) {
      return this.prisma.message_provider_configs.update({
        where: { id: existing.id },
        data: {
          name: data.name,
          configJson: data.configJson,
          enabled: data.enabled ?? true,
          active: true,
          updatedAt: new Date(),
        },
      });
    }
    return this.prisma.message_provider_configs.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId,
        channel: data.channel,
        name: data.name,
        configJson: data.configJson,
        enabled: data.enabled ?? true,
        updatedAt: new Date(),
      },
    });
  }

  async getOrCreateRules(clinicaId: string) {
    let rules = await this.prisma.message_rules.findUnique({
      where: { clinicaId },
    });
    if (!rules) {
      rules = await this.prisma.message_rules.create({
        data: {
          id: crypto.randomUUID(),
          clinicaId,
          updatedAt: new Date(),
        },
      });
    }
    return rules;
  }

  async updateRules(
    clinicaId: string,
    data: Partial<{
      confirmacaoHorasAntes: number;
      lembreteHorasAntes: number;
      lembreteDiaAtivo: boolean;
      posConsultaAtivo: boolean;
      aniversarioAtivo: boolean;
      channelPreferido: string;
    }>,
  ) {
    await this.assertMessagingEnabled(clinicaId);
    await this.getOrCreateRules(clinicaId);
    return this.prisma.message_rules.update({
      where: { clinicaId },
      data: { ...data, updatedAt: new Date() },
    });
  }

  async setConsent(
    clinicaId: string,
    data: {
      pacienteId: string;
      channel: string;
      granted: boolean;
      source?: string;
    },
  ) {
    const existing = await this.prisma.patient_channel_consents.findUnique({
      where: {
        clinicaId_pacienteId_channel: {
          clinicaId,
          pacienteId: data.pacienteId,
          channel: data.channel,
        },
      },
    });
    const now = new Date();
    if (existing) {
      return this.prisma.patient_channel_consents.update({
        where: { id: existing.id },
        data: {
          granted: data.granted,
          source: data.source,
          grantedAt: data.granted ? now : existing.grantedAt,
          revokedAt: data.granted ? null : now,
          active: true,
          updatedAt: now,
        },
      });
    }
    return this.prisma.patient_channel_consents.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId,
        pacienteId: data.pacienteId,
        channel: data.channel,
        granted: data.granted,
        source: data.source || 'RECEPCAO',
        grantedAt: data.granted ? now : null,
        updatedAt: now,
      },
    });
  }

  async listConsents(clinicaId: string, pacienteId?: string) {
    return this.prisma.patient_channel_consents.findMany({
      where: {
        clinicaId,
        active: true,
        ...(pacienteId ? { pacienteId } : {}),
      },
      include: { pacientes: { select: { id: true, nome: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
  }

  async enqueue(params: {
    clinicaId: string;
    channel: string;
    toAddress: string;
    body: string;
    subject?: string;
    templateId?: string;
    consultaId?: string;
    pacienteId?: string;
    campaignId?: string;
    scheduledAt?: Date;
    idempotencyKey?: string;
  }) {
    if (params.idempotencyKey) {
      const existing = await this.prisma.message_outbox.findUnique({
        where: {
          clinicaId_idempotencyKey: {
            clinicaId: params.clinicaId,
            idempotencyKey: params.idempotencyKey,
          },
        },
      });
      if (existing) return existing;
    }

    return this.prisma.message_outbox.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId: params.clinicaId,
        channel: params.channel,
        toAddress: params.toAddress,
        body: params.body,
        subject: params.subject,
        templateId: params.templateId,
        consultaId: params.consultaId,
        pacienteId: params.pacienteId,
        campaignId: params.campaignId,
        scheduledAt: params.scheduledAt || new Date(),
        idempotencyKey: params.idempotencyKey,
        updatedAt: new Date(),
      },
    });
  }

  async listOutbox(
    clinicaId: string,
    filters?: { status?: string; limit?: number },
  ) {
    return this.prisma.message_outbox.findMany({
      where: {
        clinicaId,
        active: true,
        ...(filters?.status ? { status: filters.status } : {}),
      },
      orderBy: { scheduledAt: 'desc' },
      take: filters?.limit ?? 100,
      include: { deliveries: true },
    });
  }

  async processDueOutbox(limit = 50) {
    const now = new Date();
    const due = await this.prisma.message_outbox.findMany({
      where: {
        status: 'PENDING',
        active: true,
        scheduledAt: { lte: now },
      },
      orderBy: { scheduledAt: 'asc' },
      take: limit,
    });

    let sent = 0;
    let failed = 0;
    for (const item of due) {
      try {
        await this.deliverOne(item.id);
        sent++;
      } catch {
        failed++;
      }
    }
    return { processed: due.length, sent, failed };
  }

  async deliverOne(outboxId: string) {
    const item = await this.prisma.message_outbox.findUnique({
      where: { id: outboxId },
    });
    if (!item || item.status !== 'PENDING') {
      throw new BadRequestException('Outbox indisponível');
    }

    await this.prisma.message_outbox.update({
      where: { id: outboxId },
      data: {
        status: 'SENDING',
        attempts: item.attempts + 1,
        updatedAt: new Date(),
      },
    });

    try {
      const provider =
        (await this.prisma.message_provider_configs.findFirst({
          where: {
            clinicaId: item.clinicaId,
            channel: item.channel,
            enabled: true,
            active: true,
          },
        })) ||
        (await this.prisma.message_provider_configs.findFirst({
          where: {
            clinicaId: item.clinicaId,
            channel: 'CONSOLE',
            enabled: true,
            active: true,
          },
        }));

      const providerName = provider?.channel || 'CONSOLE';
      let providerMsgId = `dry-${crypto.randomUUID()}`;
      let rawResponse: Record<string, unknown> = {
        dryRun: true,
        at: new Date(),
      };

      if (item.channel === 'EMAIL' && providerName === 'EMAIL') {
        const sent = await this.sendViaSmtp(
          provider?.configJson,
          item.toAddress,
          item.subject || 'Mensagem',
          item.body,
        );
        providerMsgId = sent.messageId;
        rawResponse = { smtp: true, messageId: sent.messageId };
      } else {
        this.logger.log(
          `[${providerName}] → ${item.channel} ${item.toAddress}: ${item.body.slice(0, 80)}…`,
        );
      }

      await this.prisma.message_deliveries.create({
        data: {
          id: crypto.randomUUID(),
          clinicaId: item.clinicaId,
          outboxId,
          provider: providerName,
          providerMsgId,
          status: 'ACCEPTED',
          rawResponse: JSON.stringify(rawResponse),
        },
      });

      return this.prisma.message_outbox.update({
        where: { id: outboxId },
        data: {
          status: 'SENT',
          sentAt: new Date(),
          updatedAt: new Date(),
        },
      });
    } catch (err: any) {
      await this.prisma.message_outbox.update({
        where: { id: outboxId },
        data: {
          status: item.attempts + 1 >= 5 ? 'FAILED' : 'PENDING',
          lastError: err?.message || String(err),
          updatedAt: new Date(),
        },
      });
      throw err;
    }
  }

  /**
   * Planeja mensagens de confirmação/lembrete para consultas futuras.
   */
  async planReminders(clinicaId: string) {
    await this.assertMessagingEnabled(clinicaId);
    await this.ensureDefaults(clinicaId);
    const rules = await this.getOrCreateRules(clinicaId);
    const channel = rules.channelPreferido || 'WHATSAPP';

    const now = new Date();
    const horizon = new Date(now.getTime() + 72 * 3_600_000);
    const consultas = await this.prisma.consultas.findMany({
      where: {
        clinicaId,
        archived: false,
        status: { in: ['AGENDADA', 'CONFIRMADA'] },
        dataHora: { gte: now, lte: horizon },
      },
      include: {
        pacientes: true,
        profissionais: true,
        clinicas: true,
      },
    });

    const templates = await this.prisma.message_templates.findMany({
      where: { clinicaId, active: true, channel },
    });
    const confTpl =
      templates.find((t) => t.code === 'CONFIRMACAO_48H') ||
      templates.find((t) => t.code.startsWith('CONFIRMACAO'));
    const lemTpl =
      templates.find((t) => t.code === 'LEMBRETE_24H') ||
      templates.find((t) => t.code.startsWith('LEMBRETE'));

    let enqueued = 0;
    for (const c of consultas) {
      const paciente = c.pacientes;
      if (!paciente) continue;

      const consent = await this.prisma.patient_channel_consents.findUnique({
        where: {
          clinicaId_pacienteId_channel: {
            clinicaId,
            pacienteId: paciente.id,
            channel,
          },
        },
      });
      // Sem consentimento explícito: só e-mail se houver; WhatsApp/SMS exigem grant
      if (channel !== 'EMAIL' && !consent?.granted) continue;

      const toAddress =
        channel === 'EMAIL'
          ? paciente.email
          : paciente.telefone;
      if (!toAddress) continue;

      const vars = {
        pacienteNome: paciente.nome,
        profissionalNome: c.profissionais?.nomeCompleto || '',
        clinicaNome: c.clinicas?.nome || '',
        dataHora: c.dataHora.toLocaleString('pt-BR'),
      };

      const plans: { hours: number; tpl: typeof confTpl; code: string }[] = [];
      if (confTpl) {
        plans.push({
          hours: rules.confirmacaoHorasAntes,
          tpl: confTpl,
          code: 'CONF',
        });
      }
      if (lemTpl) {
        plans.push({
          hours: rules.lembreteHorasAntes,
          tpl: lemTpl,
          code: 'LEM',
        });
      }

      for (const plan of plans) {
        if (!plan.tpl) continue;
        const scheduledAt = new Date(
          c.dataHora.getTime() - plan.hours * 3_600_000,
        );
        if (scheduledAt < now) continue;
        const body = renderTemplate(plan.tpl.body, vars);
        const subject = plan.tpl.subject
          ? renderTemplate(plan.tpl.subject, vars)
          : undefined;
        await this.enqueue({
          clinicaId,
          channel,
          toAddress,
          body,
          subject,
          templateId: plan.tpl.id,
          consultaId: c.id,
          pacienteId: paciente.id,
          scheduledAt,
          idempotencyKey: `${c.id}:${plan.code}:${channel}`,
        });
        enqueued++;
      }
    }

    return { consultas: consultas.length, enqueued };
  }

  async sendManual(
    clinicaId: string,
    data: {
      pacienteId: string;
      channel: string;
      templateCode?: string;
      body?: string;
      subject?: string;
    },
  ) {
    await this.assertMessagingEnabled(clinicaId);
    const paciente = await this.prisma.pacientes.findFirst({
      where: { id: data.pacienteId, clinicaId },
    });
    if (!paciente) throw new NotFoundException('Paciente não encontrado');

    const toAddress =
      data.channel === 'EMAIL' ? paciente.email : paciente.telefone;
    if (!toAddress) {
      throw new BadRequestException('Paciente sem contato para este canal');
    }

    let body = data.body || '';
    let subject = data.subject;
    let templateId: string | undefined;

    if (data.templateCode) {
      const tpl = await this.prisma.message_templates.findFirst({
        where: {
          clinicaId,
          code: data.templateCode,
          channel: data.channel,
          active: true,
        },
      });
      if (!tpl) throw new BadRequestException('Template não encontrado');
      const clinica = await this.prisma.clinicas.findUnique({
        where: { id: clinicaId },
      });
      const vars = {
        pacienteNome: paciente.nome,
        clinicaNome: clinica?.nome || '',
        dataHora: '',
        profissionalNome: '',
      };
      body = renderTemplate(tpl.body, vars);
      subject = tpl.subject ? renderTemplate(tpl.subject, vars) : subject;
      templateId = tpl.id;
    }

    if (!body) throw new BadRequestException('Corpo da mensagem obrigatório');

    return this.enqueue({
      clinicaId,
      channel: data.channel,
      toAddress,
      body,
      subject,
      templateId,
      pacienteId: data.pacienteId,
    });
  }

  async createCampaign(
    clinicaId: string,
    data: { name: string; channel: string; templateId?: string },
  ) {
    await this.assertMessagingEnabled(clinicaId);
    return this.prisma.comm_campaigns.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId,
        name: data.name,
        channel: data.channel,
        templateId: data.templateId,
        updatedAt: new Date(),
      },
    });
  }

  async listCampaigns(clinicaId: string) {
    return this.prisma.comm_campaigns.findMany({
      where: { clinicaId, active: true },
      orderBy: { createdAt: 'desc' },
    });
  }
}
