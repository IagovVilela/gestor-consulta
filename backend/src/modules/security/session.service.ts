import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../common/prisma/prisma.service';
import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';

const ACCESS_TTL = process.env.JWT_EXPIRES_IN || '15m';
const REFRESH_DAYS = 14;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000;

@Injectable()
export class SessionService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  private hashToken(token: string) {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  async assertNotLocked(email: string) {
    const since = new Date(Date.now() - LOCK_WINDOW_MS);
    const fails = await this.prisma.login_attempts.count({
      where: {
        email: email.toLowerCase(),
        success: false,
        createdAt: { gte: since },
      },
    });
    if (fails >= MAX_FAILED_ATTEMPTS) {
      throw new ForbiddenException(
        'Muitas tentativas de login. Aguarde alguns minutos.',
      );
    }
  }

  async recordLoginAttempt(email: string, success: boolean, ip?: string) {
    await this.prisma.login_attempts.create({
      data: {
        id: crypto.randomUUID(),
        email: email.toLowerCase(),
        success,
        ip: ip || null,
      },
    });
  }

  async issueTokens(
    user: {
      id: string;
      email: string;
      role: string;
      clinicaId?: string | null;
      isClinicOwner?: boolean;
      impersonatedBy?: string | null;
    },
    meta?: { ip?: string; userAgent?: string },
  ) {
    const payload: any = {
      sub: user.id,
      email: user.email,
      role: user.role,
      clinicaId: user.clinicaId,
      isClinicOwner: !!user.isClinicOwner,
    };
    if (user.impersonatedBy) {
      payload.impersonatedBy = user.impersonatedBy;
    }

    const access_token = this.jwtService.sign(payload, {
      expiresIn: ACCESS_TTL as any,
    });

    const refreshRaw = crypto.randomBytes(48).toString('hex');
    const refreshId = crypto.randomUUID();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + REFRESH_DAYS);

    await this.prisma.refresh_tokens.create({
      data: {
        id: refreshId,
        userId: user.id,
        tokenHash: this.hashToken(refreshRaw),
        expiresAt,
        ip: meta?.ip || null,
        userAgent: meta?.userAgent || null,
      },
    });

    const sessionId = crypto.randomUUID();
    await this.prisma.user_sessions.create({
      data: {
        id: sessionId,
        userId: user.id,
        refreshId,
        ip: meta?.ip || null,
        userAgent: meta?.userAgent || null,
      },
    });

    return {
      access_token,
      refresh_token: `${refreshId}.${refreshRaw}`,
      expires_in: ACCESS_TTL,
      session_id: sessionId,
    };
  }

  async refresh(refreshToken: string, meta?: { ip?: string; userAgent?: string }) {
    const [id, raw] = (refreshToken || '').split('.');
    if (!id || !raw) {
      throw new UnauthorizedException('Refresh token inválido');
    }

    const stored = await this.prisma.refresh_tokens.findUnique({
      where: { id },
    });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token expirado ou revogado');
    }
    if (stored.tokenHash !== this.hashToken(raw)) {
      throw new UnauthorizedException('Refresh token inválido');
    }

    // Rotate
    await this.prisma.refresh_tokens.update({
      where: { id },
      data: { revokedAt: new Date() },
    });

    const user = await this.prisma.users.findUnique({
      where: { id: stored.userId },
    });
    if (!user || !user.active) {
      throw new UnauthorizedException('Usuário inválido');
    }

    const isClinicOwner = user.clinicaId
      ? !!(await this.prisma.clinicas.findFirst({
          where: { id: user.clinicaId, ownerId: user.id },
        }))
      : false;

    const tokens = await this.issueTokens(
      {
        id: user.id,
        email: user.email,
        role: user.role,
        clinicaId: user.clinicaId,
        isClinicOwner,
      },
      meta,
    );

    await this.prisma.refresh_tokens.update({
      where: { id },
      data: { replacedBy: tokens.refresh_token.split('.')[0] },
    });

    return tokens;
  }

  async listSessions(userId: string) {
    return this.prisma.user_sessions.findMany({
      where: { userId, revokedAt: null },
      orderBy: { lastSeenAt: 'desc' },
      select: {
        id: true,
        ip: true,
        userAgent: true,
        lastSeenAt: true,
        createdAt: true,
      },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    const session = await this.prisma.user_sessions.findFirst({
      where: { id: sessionId, userId },
    });
    if (!session) {
      throw new BadRequestException('Sessão não encontrada');
    }
    await this.prisma.user_sessions.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
    if (session.refreshId) {
      await this.prisma.refresh_tokens.updateMany({
        where: { id: session.refreshId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { ok: true };
  }

  async revokeAll(userId: string) {
    await this.prisma.user_sessions.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.prisma.refresh_tokens.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  // --- MFA (TOTP simplified: stores secret; verification via otplib-like HMAC) ---

  generateTotpSecret() {
    return crypto.randomBytes(20).toString('hex');
  }

  /** RFC 6238 TOTP (30s, SHA1, 6 digits) — minimal impl without extra deps */
  verifyTotp(secretHex: string, token: string): boolean {
    const secret = Buffer.from(secretHex, 'hex');
    const counter = Math.floor(Date.now() / 1000 / 30);
    for (const c of [counter - 1, counter, counter + 1]) {
      if (this.hotp(secret, c) === token) return true;
    }
    return false;
  }

  private hotp(secret: Buffer, counter: number): string {
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64BE(BigInt(counter));
    const hmac = crypto.createHmac('sha1', secret).update(buf).digest();
    const offset = hmac[hmac.length - 1] & 0xf;
    const code =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);
    return String(code % 1_000_000).padStart(6, '0');
  }

  async setupMfa(userId: string) {
    const secret = this.generateTotpSecret();
    const existing = await this.prisma.user_mfa.findUnique({
      where: { userId },
    });
    const backupCodes = Array.from({ length: 8 }, () =>
      crypto.randomBytes(4).toString('hex'),
    );
    const hashedBackups = await Promise.all(
      backupCodes.map((c) => bcrypt.hash(c, 10)),
    );

    if (existing) {
      await this.prisma.user_mfa.update({
        where: { userId },
        data: {
          secretEnc: secret,
          enabled: false,
          backupCodes: JSON.stringify(hashedBackups),
          updatedAt: new Date(),
        },
      });
    } else {
      await this.prisma.user_mfa.create({
        data: {
          id: crypto.randomUUID(),
          userId,
          secretEnc: secret,
          enabled: false,
          backupCodes: JSON.stringify(hashedBackups),
          updatedAt: new Date(),
        },
      });
    }

    return {
      secret,
      otpauthUrl: `otpauth://totp/GestorConsulta:${userId}?secret=${secret}&issuer=GestorConsulta`,
      backupCodes,
    };
  }

  async enableMfa(userId: string, token: string) {
    const mfa = await this.prisma.user_mfa.findUnique({ where: { userId } });
    if (!mfa) throw new BadRequestException('Configure o MFA primeiro');
    if (!this.verifyTotp(mfa.secretEnc, token)) {
      throw new BadRequestException('Código MFA inválido');
    }
    await this.prisma.user_mfa.update({
      where: { userId },
      data: {
        enabled: true,
        verifiedAt: new Date(),
        updatedAt: new Date(),
      },
    });
    await this.prisma.users.update({
      where: { id: userId },
      data: { mfaRequired: true, updatedAt: new Date() },
    });
    return { enabled: true };
  }

  async verifyMfaOrThrow(userId: string, token?: string) {
    const mfa = await this.prisma.user_mfa.findUnique({ where: { userId } });
    if (!mfa?.enabled) return;
    if (!token) {
      throw new UnauthorizedException('Código MFA obrigatório');
    }
    if (this.verifyTotp(mfa.secretEnc, token)) return;

    // backup codes
    const hashes: string[] = mfa.backupCodes
      ? JSON.parse(mfa.backupCodes)
      : [];
    for (let i = 0; i < hashes.length; i++) {
      if (await bcrypt.compare(token, hashes[i])) {
        hashes.splice(i, 1);
        await this.prisma.user_mfa.update({
          where: { userId },
          data: {
            backupCodes: JSON.stringify(hashes),
            updatedAt: new Date(),
          },
        });
        return;
      }
    }
    throw new UnauthorizedException('Código MFA inválido');
  }
}
