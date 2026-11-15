import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { users_role } from '@prisma/client';
import * as crypto from 'crypto';

export const PERMISSION_CATALOG: Array<{
  code: string;
  module: string;
  description: string;
  roles: users_role[];
}> = [
  { code: 'prontuario.ler', module: 'prontuario', description: 'Ler prontuário', roles: ['ADMIN', 'MEDICO'] },
  { code: 'prontuario.escrever', module: 'prontuario', description: 'Editar prontuário', roles: ['ADMIN', 'MEDICO'] },
  { code: 'prontuario.exportar', module: 'prontuario', description: 'Exportar prontuário', roles: ['ADMIN', 'MEDICO'] },
  { code: 'agenda.ler', module: 'agenda', description: 'Ver agenda', roles: ['ADMIN', 'MEDICO', 'SECRETARIA'] },
  { code: 'agenda.escrever', module: 'agenda', description: 'Criar/editar agenda', roles: ['ADMIN', 'MEDICO', 'SECRETARIA'] },
  { code: 'agenda.encaixe', module: 'agenda', description: 'Encaixe na agenda', roles: ['ADMIN', 'MEDICO', 'SECRETARIA'] },
  { code: 'pacientes.ler', module: 'pacientes', description: 'Ver pacientes', roles: ['ADMIN', 'MEDICO', 'SECRETARIA'] },
  { code: 'pacientes.escrever', module: 'pacientes', description: 'Editar pacientes', roles: ['ADMIN', 'MEDICO', 'SECRETARIA'] },
  { code: 'pacientes.importar', module: 'pacientes', description: 'Importar pacientes', roles: ['ADMIN', 'MEDICO'] },
  { code: 'relatorios.ler', module: 'relatorios', description: 'Ver relatórios', roles: ['ADMIN', 'MEDICO', 'SECRETARIA'] },
  { code: 'audit.ler', module: 'audit', description: 'Ver auditoria', roles: ['ADMIN', 'MEDICO'] },
  { code: 'config.gerenciar', module: 'configuracoes', description: 'Gerenciar clínica', roles: ['ADMIN', 'MEDICO'] },
];

@Injectable()
export class PermissionsService {
  constructor(private prisma: PrismaService) {}

  async seedDefaults() {
    const now = new Date();
    for (const perm of PERMISSION_CATALOG) {
      let record = await this.prisma.permissions.findUnique({
        where: { code: perm.code },
      });
      if (!record) {
        record = await this.prisma.permissions.create({
          data: {
            id: crypto.randomUUID(),
            code: perm.code,
            module: perm.module,
            description: perm.description,
          },
        });
      }
      for (const role of perm.roles) {
        const existing = await this.prisma.role_permissions.findUnique({
          where: {
            role_permissionId: { role, permissionId: record.id },
          },
        });
        if (!existing) {
          await this.prisma.role_permissions.create({
            data: {
              id: crypto.randomUUID(),
              role,
              permissionId: record.id,
            },
          });
        }
      }
    }
  }

  async hasPermission(
    userId: string,
    role: string,
    code: string,
  ): Promise<boolean> {
    await this.seedDefaults();
    const normalized = (role || '').toUpperCase() as users_role;

    const override = await this.prisma.user_permissions.findFirst({
      where: {
        userId,
        permission: { code },
      },
      include: { permission: true },
    });
    if (override) {
      return override.granted;
    }

    const rolePerm = await this.prisma.role_permissions.findFirst({
      where: {
        role: normalized,
        permission: { code },
      },
    });
    return !!rolePerm;
  }

  async listForUser(userId: string, role: string) {
    await this.seedDefaults();
    const codes = PERMISSION_CATALOG.map((p) => p.code);
    const result: Record<string, boolean> = {};
    for (const code of codes) {
      result[code] = await this.hasPermission(userId, role, code);
    }
    return result;
  }
}
