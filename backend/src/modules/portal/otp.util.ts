import * as crypto from 'crypto';

export function hashCpf(cpf: string, salt: string): string {
  return crypto
    .createHash('sha256')
    .update(`${salt}:${cpf.replace(/\D/g, '')}`)
    .digest('hex');
}

export function hashOtpCode(code: string, salt: string): string {
  return crypto
    .createHash('sha256')
    .update(`${salt}:otp:${code}`)
    .digest('hex');
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 999999));
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    if (ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}
