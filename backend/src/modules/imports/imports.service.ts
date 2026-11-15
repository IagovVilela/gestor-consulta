import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { unformatCPF, validateCPF } from './cpf.util';
import * as crypto from 'crypto';

export type PacienteImportRow = {
  nome?: string;
  cpf?: string;
  telefone?: string;
  email?: string;
  dataNascimento?: string;
};

@Injectable()
export class ImportsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  preview(rows: PacienteImportRow[]) {
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new BadRequestException('Nenhuma linha para importar');
    }
    if (rows.length > 2000) {
      throw new BadRequestException('Limite de 2000 linhas por importação');
    }

    const seenCpfs = new Set<string>();
    const preview = rows.map((row, index) => {
      const errors: string[] = [];
      const nome = (row.nome || '').trim();
      if (!nome) errors.push('Nome obrigatório');

      const cpf = row.cpf ? unformatCPF(row.cpf) : '';
      if (cpf) {
        if (!validateCPF(cpf)) errors.push('CPF inválido');
        if (seenCpfs.has(cpf)) errors.push('CPF duplicado no arquivo');
        seenCpfs.add(cpf);
      }

      return {
        rowNumber: index + 1,
        nome,
        cpf: cpf || null,
        telefone: row.telefone || null,
        email: row.email || null,
        dataNascimento: row.dataNascimento || null,
        errors,
        valid: errors.length === 0,
      };
    });

    return {
      total: preview.length,
      valid: preview.filter((r) => r.valid).length,
      invalid: preview.filter((r) => !r.valid).length,
      rows: preview.slice(0, 100),
      allValid: preview.every((r) => r.valid),
    };
  }

  async commit(
    clinicaId: string,
    userId: string,
    rows: PacienteImportRow[],
  ) {
    const preview = this.preview(rows);
    const job = await this.prisma.import_jobs.create({
      data: {
        id: crypto.randomUUID(),
        clinicaId,
        userId,
        type: 'PACIENTES',
        status: 'RUNNING',
        totalRows: rows.length,
        updatedAt: new Date(),
      },
    });

    let success = 0;
    let errors = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const nome = (row.nome || '').trim();
      const cpf = row.cpf ? unformatCPF(row.cpf) : '';

      try {
        if (!nome) throw new Error('Nome obrigatório');
        if (cpf && !validateCPF(cpf)) throw new Error('CPF inválido');

        if (cpf) {
          const dup = await this.prisma.pacientes.findFirst({
            where: { cpf, clinicaId, active: true },
          });
          if (dup) throw new Error('CPF já cadastrado nesta clínica');
        }

        let dataNascimento: Date | null = null;
        if (row.dataNascimento) {
          const d = new Date(row.dataNascimento);
          if (!isNaN(d.getTime())) dataNascimento = d;
        }

        await this.prisma.pacientes.create({
          data: {
            id: crypto.randomUUID(),
            nome,
            cpf: cpf || null,
            telefone: row.telefone || null,
            email: row.email || null,
            dataNascimento,
            clinicaId,
            updatedAt: new Date(),
          } as any,
        });
        success++;
      } catch (e: any) {
        errors++;
        await this.prisma.import_row_errors.create({
          data: {
            id: crypto.randomUUID(),
            jobId: job.id,
            rowNumber: i + 1,
            rawData: JSON.stringify({
              nome: row.nome ? '[redacted-name]' : null,
              hasCpf: !!cpf,
            }),
            message: e?.message || 'Erro desconhecido',
          },
        });
      }
    }

    const updated = await this.prisma.import_jobs.update({
      where: { id: job.id },
      data: {
        status: 'DONE',
        successRows: success,
        errorRows: errors,
        reportJson: JSON.stringify({
          validPreview: preview.valid,
          invalidPreview: preview.invalid,
        }),
        updatedAt: new Date(),
      },
      include: {
        errors: { take: 50, orderBy: { rowNumber: 'asc' } },
      },
    });

    await this.audit.write({
      clinicaId,
      userId,
      action: 'import.pacientes',
      entity: 'import_jobs',
      entityId: job.id,
      summaryDiff: JSON.stringify({ success, errors, total: rows.length }),
    });

    return updated;
  }

  async getJob(clinicaId: string, jobId: string) {
    return this.prisma.import_jobs.findFirst({
      where: { id: jobId, clinicaId },
      include: { errors: { orderBy: { rowNumber: 'asc' }, take: 200 } },
    });
  }
}
