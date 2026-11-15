import { ForbiddenException } from '@nestjs/common';
import { assertSameClinica } from '../../common/tenant/tenant.util';

/**
 * Contract test: clinic A must never access clinic B clinical records.
 * Full e2e against DB runs in CI when DATABASE_URL is available;
 * this asserts the guard used by ProntuarioService.
 */
describe('prontuario tenant isolation contract', () => {
  const clinicA = 'aaa-aaa';
  const clinicB = 'bbb-bbb';

  it('medico of A cannot open prontuario of B', () => {
    expect(() => assertSameClinica(clinicB, clinicA, false)).toThrow(
      ForbiddenException,
    );
  });

  it('medico of A can open prontuario of A', () => {
    expect(() => assertSameClinica(clinicA, clinicA, false)).not.toThrow();
  });
});
