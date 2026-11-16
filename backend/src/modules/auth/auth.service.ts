import {
  Injectable,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { SessionService } from '../security/session.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private sessionService: SessionService,
    private auditService: AuditService,
  ) {}

  async login(
    loginDto: LoginDto,
    meta?: { ip?: string; userAgent?: string },
  ) {
    await this.sessionService.assertNotLocked(loginDto.email);

    const user = await this.prisma.users.findUnique({
      where: { email: loginDto.email },
      include: {
        clinica: {
          select: {
            id: true,
            nome: true,
            logoUrl: true,
            corPrimaria: true,
            corSecundaria: true,
          },
        },
        user_mfa: true,
      },
    });

    if (!user || !user.active) {
      await this.sessionService.recordLoginAttempt(
        loginDto.email,
        false,
        meta?.ip,
      );
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const isPasswordValid = await bcrypt.compare(
      loginDto.password,
      user.password,
    );

    if (!isPasswordValid) {
      await this.sessionService.recordLoginAttempt(
        loginDto.email,
        false,
        meta?.ip,
      );
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const roleUpper = (user.role || '').toUpperCase();
    let flagMfa = false;
    if (user.clinicaId) {
      const flag = await this.prisma.feature_flags.findUnique({
        where: { code: 'mfa_required' },
        include: {
          clinica_flags: {
            where: { clinicaId: user.clinicaId, enabled: true },
            take: 1,
          },
        },
      });
      flagMfa = (flag?.clinica_flags.length || 0) > 0;
    }
    const mfaMandatory =
      user.mfaRequired ||
      user.user_mfa?.enabled ||
      flagMfa ||
      roleUpper === 'ADMIN' ||
      roleUpper === 'MEDICO';

    if (user.user_mfa?.enabled) {
      if (!loginDto.mfaToken) {
        return {
          mfaRequired: true,
          mfaChallenge: true,
          email: user.email,
        };
      }
      await this.sessionService.verifyMfaOrThrow(user.id, loginDto.mfaToken);
    }

    await this.sessionService.recordLoginAttempt(
      loginDto.email,
      true,
      meta?.ip,
    );

    const clinica = user.role === 'ADMIN' ? null : user.clinica;

    const isClinicOwner =
      user.role !== 'ADMIN' &&
      !!(await this.prisma.clinicas.findFirst({
        where: { ownerId: user.id, active: true },
        select: { id: true },
      }));

    const tokens = await this.sessionService.issueTokens(
      {
        id: user.id,
        email: user.email,
        role: user.role,
        clinicaId: user.role === 'ADMIN' ? null : user.clinicaId || null,
        isClinicOwner,
      },
      meta,
    );

    await this.auditService.write({
      clinicaId: user.clinicaId,
      userId: user.id,
      role: user.role,
      action: 'auth.login',
      entity: 'users',
      entityId: user.id,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
    });

    return {
      ...tokens,
      mfaSetupRequired: mfaMandatory && !user.user_mfa?.enabled,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        clinicaId: user.role === 'ADMIN' ? null : user.clinicaId || null,
        isClinicOwner,
      },
      clinica: clinica,
    };
  }

  async register(registerDto: RegisterDto) {
    // Usar transação para garantir atomicidade
    return await this.prisma.$transaction(async (tx) => {
      // Verificar se já existe um usuário com este email (ativo ou inativo)
      const existingUser = await tx.users.findUnique({
        where: { 
          email: registerDto.email,
        },
      });

      // Se existe um usuário ativo, bloquear
      if (existingUser && existingUser.active) {
        throw new ConflictException('Email já cadastrado');
      }

      const hashedPassword = await bcrypt.hash(registerDto.password, 10);
      
      // ADMIN não deve ter clínica vinculada
      const finalRole = registerDto.role || 'SECRETARIA';
      const finalClinicaId = finalRole === 'ADMIN' ? null : (registerDto.clinicaId || null);

      let user;
      
      // Se existe um usuário inativo, REATIVAR em vez de criar novo
      if (existingUser && !existingUser.active) {
        console.log(`🔄 Reativando usuário inativo com email: ${registerDto.email}`);
        user = await tx.users.update({
          where: { id: existingUser.id },
          data: {
            email: registerDto.email,
            password: hashedPassword,
            name: registerDto.name,
            role: finalRole,
            clinicaId: finalClinicaId,
            active: true, // Reativar o usuário
            updatedAt: new Date(),
          },
          include: {
            clinica: {
              select: {
                id: true,
                nome: true,
                logoUrl: true,
                corPrimaria: true,
                corSecundaria: true,
              },
            },
          },
        });
        console.log(`✅ Usuário "${user.name}" reativado com sucesso!`);
      } else {
        // Se não existe, criar novo usuário
        console.log(`📝 Criando novo usuário com email: ${registerDto.email}`);
        user = await tx.users.create({
          data: {
            id: crypto.randomUUID(),
            email: registerDto.email,
            password: hashedPassword,
            name: registerDto.name,
            role: finalRole,
            clinicaId: finalClinicaId,
            updatedAt: new Date(),
          },
          include: {
            clinica: {
              select: {
                id: true,
                nome: true,
                logoUrl: true,
                corPrimaria: true,
                corSecundaria: true,
              },
            },
          },
        });
        console.log(`✅ Usuário "${user.name}" criado com sucesso!`);
      }

      // ADMIN não deve ter clínica vinculada
      const clinica = finalRole === 'ADMIN' ? null : user.clinica;
      const clinicaIdForPayload = finalRole === 'ADMIN' ? null : (user.clinicaId || null);

      const payload = {
        sub: user.id,
        email: user.email,
        role: user.role,
        clinicaId: clinicaIdForPayload,
      };

      const token = this.jwtService.sign(payload);

      return {
        access_token: token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          clinicaId: clinicaIdForPayload,
        },
        clinica: clinica,
      };
    }, {
      timeout: 10000, // Timeout de 10 segundos para transação
    });
  }

  async createSecretaria(createDto: RegisterDto, medicoId: string) {
    // Usar transação para garantir atomicidade
    return await this.prisma.$transaction(async (tx) => {
      // Verificar se o médico existe e tem role MEDICO
      const medico = await tx.users.findUnique({
        where: { id: medicoId },
        include: {
          profissionais: true,
        },
      });

      if (!medico || medico.role !== 'MEDICO') {
        throw new UnauthorizedException('Apenas médicos podem criar secretárias');
      }

      // Verificar se já existe um usuário com este email (ativo ou inativo)
      const existingUser = await tx.users.findUnique({
        where: { 
          email: createDto.email,
        },
      });

      // Se existe um usuário ativo, bloquear
      if (existingUser && existingUser.active) {
        throw new ConflictException('Email já cadastrado');
      }

      // Criar secretária sempre com role SECRETARIA e clínica do médico
      const hashedPassword = await bcrypt.hash(createDto.password, 10);

      // Se existe um usuário inativo, REATIVAR em vez de criar novo
      let secretaria;
      if (existingUser && !existingUser.active) {
        console.log(`🔄 Reativando secretária inativa com email: ${createDto.email}`);
        secretaria = await tx.users.update({
          where: { id: existingUser.id },
          data: {
            email: createDto.email,
            password: hashedPassword,
            name: createDto.name,
            role: 'SECRETARIA',
            clinicaId: medico.clinicaId || null,
            active: true, // Reativar o usuário
            updatedAt: new Date(),
          },
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            createdAt: true,
          },
        });
        console.log(`✅ Secretária "${secretaria.name}" reativada com sucesso!`);
      } else {
        // Se não existe, criar nova secretária
        console.log(`📝 Criando nova secretária com email: ${createDto.email}`);
        secretaria = await tx.users.create({
          data: {
            id: crypto.randomUUID(),
            email: createDto.email,
            password: hashedPassword,
            name: createDto.name,
            role: 'SECRETARIA',
            clinicaId: medico.clinicaId || null,
            updatedAt: new Date(),
          },
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            createdAt: true,
          },
        });
        console.log(`✅ Secretária "${secretaria.name}" criada com sucesso!`);
      }

      // Vincular secretária ao médico se o médico tiver registro em profissionais
      if (medico.profissionais) {
        // Verificar se já existe vínculo antes de criar
        const existingVinculo = await tx.secretarias_medicos.findFirst({
          where: {
            secretariaId: secretaria.id,
            medicoId: medico.profissionais.id,
          },
        });

        if (!existingVinculo) {
          await tx.secretarias_medicos.create({
            data: {
              id: crypto.randomUUID(),
              secretariaId: secretaria.id,
              medicoId: medico.profissionais.id,
              updatedAt: new Date(),
            },
          });
        }
      }

      return secretaria;
    }, {
      timeout: 10000, // Timeout de 10 segundos para transação
    });
  }

  async isClinicOwner(userId: string): Promise<boolean> {
    const owned = await this.prisma.clinicas.findFirst({
      where: { ownerId: userId, active: true },
      select: { id: true },
    });
    return !!owned;
  }

  private userCache = new Map<
    string,
    { user: any; expiresAt: number }
  >();
  private static readonly USER_CACHE_TTL_MS = 30_000;

  async validateUser(userId: string) {
    const cached = this.userCache.get(userId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.user;
    }

    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        active: true,
        clinicaId: true,
      },
    });

    if (!user || !user.active) {
      this.userCache.delete(userId);
      return null;
    }

    // ADMIN never carries a clinic scope
    if (user.role === 'ADMIN' && user.clinicaId !== null) {
      await this.prisma.users.update({
        where: { id: user.id },
        data: { clinicaId: null },
      });
      user.clinicaId = null;
    }

    this.userCache.set(userId, {
      user,
      expiresAt: Date.now() + AuthService.USER_CACHE_TTL_MS,
    });

    return user;
  }

  /** Drop cache after role/clinic mutations */
  invalidateUserCache(userId?: string) {
    if (userId) this.userCache.delete(userId);
    else this.userCache.clear();
  }
}


