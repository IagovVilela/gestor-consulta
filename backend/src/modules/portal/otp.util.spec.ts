import {
  generateOtpCode,
  hashCpf,
  hashOtpCode,
  timingSafeEqualHex,
} from './otp.util';

describe('otp.util', () => {
  it('hashes CPF deterministically', () => {
    expect(hashCpf('12345678901', 'salt')).toBe(hashCpf('123.456.789-01', 'salt'));
    expect(hashCpf('12345678901', 'a')).not.toBe(hashCpf('12345678901', 'b'));
  });

  it('generates 6-digit codes', () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);
  });

  it('compares hashes safely', () => {
    const h = hashOtpCode('123456', 'x');
    expect(timingSafeEqualHex(h, hashOtpCode('123456', 'x'))).toBe(true);
    expect(timingSafeEqualHex(h, hashOtpCode('000000', 'x'))).toBe(false);
  });
});
