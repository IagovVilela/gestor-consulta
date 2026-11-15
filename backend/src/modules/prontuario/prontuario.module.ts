import { Module } from '@nestjs/common';
import { ProntuarioController } from './prontuario.controller';
import { ProntuarioService } from './prontuario.service';
import { ClinicalController } from './clinical.controller';
import { ClinicalService } from './clinical.service';
import { FeatureFlagsModule } from '../feature-flags/feature-flags.module';

@Module({
  imports: [FeatureFlagsModule],
  controllers: [ProntuarioController, ClinicalController],
  providers: [ProntuarioService, ClinicalService],
})
export class ProntuarioModule {}
