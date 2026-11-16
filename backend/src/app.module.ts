import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './common/prisma/prisma.module';
import { SlotsModule } from './common/services/slots.module';
import { AuditModule } from './modules/audit/audit.module';
import { FeatureFlagsModule } from './modules/feature-flags/feature-flags.module';
import { PermissionsModule } from './modules/permissions/permissions.module';
import { SecurityModule } from './modules/security/security.module';
import { AuthModule } from './modules/auth/auth.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { AgendaModule } from './modules/agenda/agenda.module';
import { PacientesModule } from './modules/pacientes/pacientes.module';
import { ProntuarioModule } from './modules/prontuario/prontuario.module';
import { ConsultasModule } from './modules/consultas/consultas.module';
import { RelatoriosModule } from './modules/relatorios/relatorios.module';
import { NotificacoesModule } from './modules/notificacoes/notificacoes.module';
import { ConfiguracoesModule } from './modules/configuracoes/configuracoes.module';
import { ProfissionaisModule } from './modules/profissionais/profissionais.module';
import { PortalModule } from './modules/portal/portal.module';
import { AdminModule } from './modules/admin/admin.module';
import { OnboardingModule } from './modules/onboarding/onboarding.module';
import { ImportsModule } from './modules/imports/imports.module';
import { MessagingModule } from './modules/messaging/messaging.module';
import { OpsModule } from './modules/ops/ops.module';
import { TissModule } from './modules/tiss/tiss.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    PrismaModule,
    SlotsModule,
    AuditModule,
    FeatureFlagsModule,
    PermissionsModule,
    SecurityModule,
    AuthModule,
    DashboardModule,
    AgendaModule,
    PacientesModule,
    ProntuarioModule,
    ConsultasModule,
    RelatoriosModule,
    NotificacoesModule,
    ConfiguracoesModule,
    ProfissionaisModule,
    PortalModule,
    AdminModule,
    OnboardingModule,
    ImportsModule,
    MessagingModule,
    OpsModule,
    TissModule,
  ],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
