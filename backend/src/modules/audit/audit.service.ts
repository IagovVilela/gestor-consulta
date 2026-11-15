import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import * as crypto from 'crypto';

export type AuditWriteInput = {
  clinicaId?: string | null;
  userId?: string | null;
  role?: string | null;
  action: string;
  entity?: string | null;
  entityId?: string | null;
  /** Never include clinical PII — only field names / opaque ids */
  summaryDiff?: string | null;
  ip?: string | null;
  userAgent?: string | null;
};

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  async write(input: AuditWriteInput) {
    try {
      return await this.prisma.audit_logs.create({
        data: {
          id: crypto.randomUUID(),
          clinicaId: input.clinicaId || null,
          userId: input.userId || null,
          role: input.role || null,
          action: input.action,
          entity: input.entity || null,
          entityId: input.entityId || null,
          summaryDiff: input.summaryDiff || null,
          ip: input.ip || null,
          userAgent: input.userAgent || null,
        },
      });
    } catch {
      // Audit must never break the main request
      return null;
    }
  }

  async findAll(filters: {
    clinicaId: string;
    action?: string;
    entity?: string;
    userId?: string;
    from?: Date;
    to?: Date;
    page?: number;
    pageSize?: number;
  }) {
    const page = filters.page || 1;
    const pageSize = Math.min(filters.pageSize || 50, 100);
    const where: any = {
      clinicaId: filters.clinicaId,
      ...(filters.action && { action: filters.action }),
      ...(filters.entity && { entity: filters.entity }),
      ...(filters.userId && { userId: filters.userId }),
      ...((filters.from || filters.to) && {
        createdAt: {
          ...(filters.from && { gte: filters.from }),
          ...(filters.to && { lte: filters.to }),
        },
      }),
    };

    const [items, total] = await Promise.all([
      this.prisma.audit_logs.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.audit_logs.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }
}
