import { Module } from '@nestjs/common';
import { TissService } from './tiss.service';
import { TissController } from './tiss.controller';
import { FeatureFlagsModule } from '../feature-flags/feature-flags.module';

@Module({
  imports: [FeatureFlagsModule],
  providers: [TissService],
  controllers: [TissController],
})
export class TissModule {}
