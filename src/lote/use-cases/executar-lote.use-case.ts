import { Inject, Injectable, Logger } from '@nestjs/common';
import { relative } from 'node:path';
import { ENV } from '../../config/env.token';
import { Env } from '../../config/env.schema';
import { SnapshotRepository } from '../../remanejamento/contracts/snapshot.repository';
import { Destino } from '../../remanejamento/entities/destino.entity';
import { ResultadoFuncionario } from '../../remanejamento/entities/resultado-funcionario.entity';
import { RemanejarFuncionarioUseCase } from '../../remanejamento/use-cases/remanejar-funcionario.use-case';
import { RelatorioRepository } from '../contracts/relatorio.repository';
import { SinalInterrupcao } from '../contracts/sinal-interrupcao';
import { ResultadoLote } from '../entities/resultado-lote.entity';
import { formatarResumo } from '../services/formatar-resumo';
import { montarRelatorio } from '../services/montar-relatorio.domain-service';

type Item = ResultadoFuncionario | { userId: number; status: 'NAO_PROCESSADO' };

@Injectable()
export class ExecutarLoteUseCase {
  private readonly logger = new Logger(ExecutarLoteUseCase.name);

  constructor(
    private readonly remanejar: RemanejarFuncionarioUseCase,
    private readonly relatorios: RelatorioRepository,
    private readonly snapshot: SnapshotRepository,
    private readonly sinal: SinalInterrupcao,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Sequencial e na ordem da lista; a falha de um funcionário não interrompe os demais. */
  async executar(userIds: readonly number[], destino: Destino): Promise<ResultadoLote> {
    const inicio = new Date();
    const itens: Item[] = [];
    let interrompida = false;

    for (const [i, userId] of userIds.entries()) {
      if (this.sinal.solicitada) {
        interrompida = true;
        itens.push({ userId, status: 'NAO_PROCESSADO' });
        continue;
      }
      const r = await this.remanejar.executar(userId, destino);
      itens.push(r);
      this.logger.log(this.linhaProgresso(i + 1, userIds.length, r));
    }

    const relatorio = montarRelatorio(itens, {
      inicio,
      fim: new Date(),
      dominioUrl: this.env.DOMINIO_URL,
      destino,
      arquivoSnapshot: this.relativo(this.snapshot.caminho()),
      interrompida,
    });

    let caminhoRelatorio: string | null = null;
    try {
      caminhoRelatorio = await this.relatorios.salvar(relatorio);
    } catch (erro) {
      const codigo = (erro as NodeJS.ErrnoException)?.code ?? (erro as Error)?.name ?? 'erro';
      this.logger.error(`relatório não foi salvo: ${codigo}`);
    }

    const linhas = formatarResumo(
      relatorio,
      relatorio.execucao.arquivo_snapshot,
      this.relativo(caminhoRelatorio),
    );
    const comProblema = relatorio.execucao.falhas > 0 || relatorio.execucao.nao_processados > 0;
    for (const linha of linhas) {
      if (comProblema) this.logger.warn(linha);
      else this.logger.log(linha);
    }

    const exitCode = !comProblema && caminhoRelatorio !== null ? 0 : 2;
    return { relatorio, caminhoRelatorio, exitCode };
  }

  private linhaProgresso(pos: number, total: number, r: ResultadoFuncionario): string {
    const base = `[${pos}/${total}] user ${r.userId} → ${r.status}`;
    if (r.status === 'REMANEJADO') return base;
    return `${base} (${r.passoFalha}${r.alvoId !== null ? ` alvo ${r.alvoId}` : ''} · HTTP ${r.statusHttp ?? '-'})`;
  }

  private relativo(caminho: string | null): string | null {
    return caminho === null ? null : relative(process.cwd(), caminho) || caminho;
  }
}
