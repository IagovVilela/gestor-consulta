import { ForbiddenException } from '@nestjs/common';

export type AuthUser = {
  id: string;
  role?: string;
  clinicaId?: string | null;
  isClinicOwner?: boolean;
  impersonatedBy?: string | null;
};

export function isSystemAdmin(user?: AuthUser | null): boolean {
  return (user?.role || '').toUpperCase() === 'ADMIN';
}

/**
 * Resolve the clinic scope for a request.
 * Non-admin users are always locked to their own clinicaId.
 * Admin may optionally filter by clinicaId; undefined means platform-wide (admin only).
 */
export function resolveClinicaId(
  user: AuthUser | undefined,
  requestedClinicaId?: string | null,
): string | undefined {
  if (!user) {
    throw new ForbiddenException('Usuário não autenticado');
  }

  if (isSystemAdmin(user)) {
    return requestedClinicaId || undefined;
  }

  if (!user.clinicaId) {
    throw new ForbiddenException('Usuário não vinculado a uma clínica');
  }

  if (requestedClinicaId && requestedClinicaId !== user.clinicaId) {
    throw new ForbiddenException(
      'Acesso negado: você não tem permissão para acessar esta clínica',
    );
  }

  return user.clinicaId;
}

/**
 * Non-admin must always have a clinic. Admin listing endpoints may pass undefined.
 * Use when the operation REQUIRES a clinic scope (reports, EMR, etc.).
 */
export function requireClinicaId(
  user: AuthUser | undefined,
  requestedClinicaId?: string | null,
): string {
  const clinicaId = resolveClinicaId(user, requestedClinicaId);
  if (!clinicaId) {
    throw new ForbiddenException(
      'Informe a clínica para continuar esta operação',
    );
  }
  return clinicaId;
}

export function assertSameClinica(
  resourceClinicaId: string | null | undefined,
  userClinicaId: string | undefined,
  isAdmin: boolean,
): void {
  if (isAdmin) return;
  if (!userClinicaId || !resourceClinicaId || resourceClinicaId !== userClinicaId) {
    throw new ForbiddenException('Acesso negado a este recurso');
  }
}
