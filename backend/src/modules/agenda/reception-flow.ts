import { BadRequestException } from '@nestjs/common';
import { consultas_status } from '@prisma/client';

export type ReceptionAction =
  | 'confirmar'
  | 'checkin'
  | 'espera'
  | 'iniciar'
  | 'finalizar'
  | 'falta'
  | 'cancelar';

const TIMESTAMP_FIELD: Record<
  ReceptionAction,
  | 'confirmedAt'
  | 'checkInAt'
  | 'waitingAt'
  | 'startedAt'
  | 'finishedAt'
  | 'noShowAt'
  | 'cancelledAt'
> = {
  confirmar: 'confirmedAt',
  checkin: 'checkInAt',
  espera: 'waitingAt',
  iniciar: 'startedAt',
  finalizar: 'finishedAt',
  falta: 'noShowAt',
  cancelar: 'cancelledAt',
};

const NEXT_STATUS: Record<ReceptionAction, consultas_status> = {
  confirmar: 'CONFIRMADA',
  checkin: 'CHEGOU',
  espera: 'EM_ESPERA',
  iniciar: 'EM_ATENDIMENTO',
  finalizar: 'ATENDIDA',
  falta: 'FALTA',
  cancelar: 'CANCELADA',
};

/** Allowed previous statuses for each reception action */
const ALLOWED_FROM: Record<ReceptionAction, consultas_status[]> = {
  confirmar: ['AGENDADA'],
  checkin: ['AGENDADA', 'CONFIRMADA'],
  espera: ['CHEGOU', 'CONFIRMADA'],
  iniciar: ['CHEGOU', 'EM_ESPERA', 'CONFIRMADA'],
  finalizar: ['EM_ATENDIMENTO'],
  falta: ['AGENDADA', 'CONFIRMADA', 'CHEGOU', 'EM_ESPERA'],
  cancelar: ['AGENDADA', 'CONFIRMADA', 'CHEGOU', 'EM_ESPERA'],
};

const VALID_ACTIONS = Object.keys(NEXT_STATUS) as ReceptionAction[];

export function isReceptionAction(value: string): value is ReceptionAction {
  return (VALID_ACTIONS as string[]).includes(value);
}

export function resolveReceptionTransition(
  current: consultas_status,
  action: ReceptionAction,
): {
  status: consultas_status;
  timestampField: (typeof TIMESTAMP_FIELD)[ReceptionAction];
} {
  if (!isReceptionAction(action)) {
    throw new BadRequestException(`Ação de recepção inválida: ${action}`);
  }
  const allowed = ALLOWED_FROM[action];
  if (!allowed.includes(current)) {
    throw new BadRequestException(
      `Não é possível aplicar "${action}" a partir do status ${current}`,
    );
  }
  return {
    status: NEXT_STATUS[action],
    timestampField: TIMESTAMP_FIELD[action],
  };
}

export const DEFAULT_APPOINTMENT_TYPES = [
  { code: 'CONSULTA', name: 'Consulta', durationMin: 30, color: '#3B82F6' },
  { code: 'RETORNO', name: 'Retorno', durationMin: 20, color: '#10B981' },
  { code: 'PROCEDIMENTO', name: 'Procedimento', durationMin: 45, color: '#8B5CF6' },
  { code: 'EXAME', name: 'Exame', durationMin: 30, color: '#F59E0B' },
  { code: 'TELECONSULTA', name: 'Teleconsulta', durationMin: 30, color: '#06B6D4' },
  { code: 'ENCAIXE', name: 'Encaixe', durationMin: 15, color: '#EF4444' },
  { code: 'BLOQUEIO', name: 'Bloqueio', durationMin: 30, color: '#6B7280' },
  { code: 'REUNIAO', name: 'Reunião', durationMin: 60, color: '#64748B' },
] as const;
