import { BadRequestException } from '@nestjs/common';
import { resolveReceptionTransition } from './reception-flow';

describe('resolveReceptionTransition', () => {
  it('confirms AGENDADA → CONFIRMADA', () => {
    const r = resolveReceptionTransition('AGENDADA', 'confirmar');
    expect(r.status).toBe('CONFIRMADA');
    expect(r.timestampField).toBe('confirmedAt');
  });

  it('check-in from CONFIRMADA → CHEGOU', () => {
    const r = resolveReceptionTransition('CONFIRMADA', 'checkin');
    expect(r.status).toBe('CHEGOU');
    expect(r.timestampField).toBe('checkInAt');
  });

  it('full happy path statuses', () => {
    expect(resolveReceptionTransition('AGENDADA', 'confirmar').status).toBe(
      'CONFIRMADA',
    );
    expect(resolveReceptionTransition('CONFIRMADA', 'checkin').status).toBe(
      'CHEGOU',
    );
    expect(resolveReceptionTransition('CHEGOU', 'espera').status).toBe(
      'EM_ESPERA',
    );
    expect(resolveReceptionTransition('EM_ESPERA', 'iniciar').status).toBe(
      'EM_ATENDIMENTO',
    );
    expect(resolveReceptionTransition('EM_ATENDIMENTO', 'finalizar').status).toBe(
      'ATENDIDA',
    );
  });

  it('rejects invalid transition', () => {
    expect(() =>
      resolveReceptionTransition('ATENDIDA', 'checkin'),
    ).toThrow(BadRequestException);
  });

  it('allows falta from CONFIRMADA', () => {
    const r = resolveReceptionTransition('CONFIRMADA', 'falta');
    expect(r.status).toBe('FALTA');
    expect(r.timestampField).toBe('noShowAt');
  });
});
