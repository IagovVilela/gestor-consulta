import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { SessionService } from './session.service';
import { SecurityController } from './security.controller';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { getJwtSecret } from '../../common/security/jwt-secret';

@Global()
@Module({
  imports: [
    PrismaModule,
    JwtModule.register({
      secret: getJwtSecret(),
      signOptions: { expiresIn: process.env.JWT_EXPIRES_IN || '15m' },
    }),
  ],
  controllers: [SecurityController],
  providers: [SessionService],
  exports: [SessionService, JwtModule],
})
export class SecurityModule {}
