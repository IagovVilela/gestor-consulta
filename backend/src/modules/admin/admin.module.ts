import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { ConfiguracoesModule } from '../configuracoes/configuracoes.module';

@Module({
  imports: [
    ConfiguracoesModule,
    JwtModule.register({
      secret:
        process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16
          ? process.env.JWT_SECRET
          : 'dev-only-insecure-secret-change-me-32b',
      signOptions: { expiresIn: process.env.JWT_EXPIRES_IN || '15m' },
    }),
  ],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
