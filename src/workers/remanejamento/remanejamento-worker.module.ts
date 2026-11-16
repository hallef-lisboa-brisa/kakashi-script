import { Module } from '@nestjs/common';
import { AppConfigModule } from '../../config/app-config.module';
import { RitmoModule } from '../../shared/ritmo/ritmo.module';

@Module({ imports: [AppConfigModule, RitmoModule] })
export class RemanejamentoWorkerModule {}
