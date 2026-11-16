import { Module } from '@nestjs/common';
import { AppConfigModule } from '../../config/app-config.module';
import { LoteModule } from '../../lote/lote.module';
import { RemanejamentoModule } from '../../remanejamento/remanejamento.module';
import { ExecucaoModule } from '../../shared/execucao/execucao.module';
import { RitmoModule } from '../../shared/ritmo/ritmo.module';

@Module({
  imports: [AppConfigModule, ExecucaoModule, RitmoModule, RemanejamentoModule, LoteModule],
})
export class RemanejamentoWorkerModule {}
