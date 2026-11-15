import { ForbiddenException } from '@nestjs/common';
import {
  assertSameClinica,
  isSystemAdmin,
  requireClinicaId,
  resolveClinicaId,
} from './tenant.util';

describe('tenant.util', () => {
  const clinicA = 'clinica-a';
  const clinicB = 'clinica-b';

  it('isSystemAdmin detects ADMIN', () => {
    expect(isSystemAdmin({ id: '1', role: 'ADMIN' })).toBe(true);
    expect(isSystemAdmin({ id: '1', role: 'MEDICO' })).toBe(false);
  });

  it('locks non-admin to own clinic', () => {
    const user = { id: 'u1', role: 'MEDICO', clinicaId: clinicA };
    expect(resolveClinicaId(user)).toBe(clinicA);
    expect(resolveClinicaId(user, clinicA)).toBe(clinicA);
    expect(() => resolveClinicaId(user, clinicB)).toThrow(ForbiddenException);
  });

  it('admin may omit clinicaId', () => {
    const admin = { id: 'a1', role: 'ADMIN', clinicaId: null };
    expect(resolveClinicaId(admin)).toBeUndefined();
    expect(resolveClinicaId(admin, clinicB)).toBe(clinicB);
  });

  it('requireClinicaId forces scope for reports', () => {
    const admin = { id: 'a1', role: 'ADMIN' };
    expect(() => requireClinicaId(admin)).toThrow(ForbiddenException);
    expect(requireClinicaId(admin, clinicA)).toBe(clinicA);
  });

  it('assertSameClinica blocks cross-tenant IDOR', () => {
    expect(() =>
      assertSameClinica(clinicB, clinicA, false),
    ).toThrow(ForbiddenException);
    expect(() => assertSameClinica(clinicA, clinicA, false)).not.toThrow();
    expect(() => assertSameClinica(clinicB, clinicA, true)).not.toThrow();
  });
});
