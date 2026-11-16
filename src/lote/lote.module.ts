import { Module } from '@nestjs/common';
import { RemanejamentoModule } from '../remanejamento/remanejamento.module';
import { RelatorioRepository } from './contracts/relatorio.repository';
import { SinalInterrupcao } from './contracts/sinal-interrupcao';
import { ArquivoRelatorioRepository } from './repositories/arquivo-relatorio.repository';
import { SinalProcesso } from './repositories/sinal-processo';
import { ExecutarLoteUseCase } from './use-cases/executar-lote.use-case';

@Module({
  imports: [RemanejamentoModule],
  providers: [
    { provide: RelatorioRepository, useClass: ArquivoRelatorioRepository },
    { provide: SinalInterrupcao, useClass: SinalProcesso },
    ExecutarLoteUseCase,
  ],
  exports: [ExecutarLoteUseCase],
})
export class LoteModule {}
