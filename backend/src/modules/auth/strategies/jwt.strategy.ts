import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthService } from '../auth.service';
import { getJwtSecret } from '../../../common/security/jwt-secret';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private authService: AuthService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
    });
  }

  async validate(payload: any) {
    if (!payload || !payload.sub) {
      throw new UnauthorizedException('Token inválido');
    }

    const user = await this.authService.validateUser(payload.sub);

    if (!user) {
      throw new UnauthorizedException('Usuário não encontrado ou inativo');
    }

    // Prefer claim already signed into the token — avoids an extra DB hit per request
    const isClinicOwner =
      user.role === 'ADMIN'
        ? false
        : typeof payload.isClinicOwner === 'boolean'
          ? payload.isClinicOwner
          : await this.authService.isClinicOwner(user.id);

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      active: user.active,
      clinicaId: user.role === 'ADMIN' ? null : user.clinicaId || null,
      isClinicOwner,
      impersonatedBy: payload.impersonatedBy || null,
    };
  }
}
