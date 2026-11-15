import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsService } from '../../modules/permissions/permissions.service';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { isSystemAdmin } from '../tenant/tenant.util';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private permissionsService: PermissionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user) {
      throw new ForbiddenException('Usuário não autenticado');
    }

    if (isSystemAdmin(user)) {
      return true;
    }

    for (const code of required) {
      const ok = await this.permissionsService.hasPermission(
        user.id,
        user.role,
        code,
      );
      if (!ok) {
        throw new ForbiddenException(`Permissão necessária: ${code}`);
      }
    }
    return true;
  }
}
