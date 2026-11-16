import { Inject, Injectable } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { escreverArquivoSeguro } from '../../shared/arquivo/escrita-segura';
import { SnapshotRepository } from '../../remanejamento/contracts/snapshot.repository';
import { ContextoExecucao, EXECUCAO } from '../../shared/execucao/execucao';
import { RelatorioRepository } from '../contracts/relatorio.repository';
import { Relatorio } from '../entities/resultado-lote.entity';

/** Relatório em `<saida>/relatorios/relatorio-<base>.json`, em que `<base>` é o nome-base do snapshot. */
@Injectable()
export class ArquivoRelatorioRepository implements RelatorioRepository {
  private readonly diretorio: string;

  constructor(
    @Inject(EXECUCAO) private readonly contexto: ContextoExecucao,
    private readonly snapshot: SnapshotRepository,
  ) {
    this.diretorio = join(contexto.diretorioSaida, 'relatorios');
  }

  async salvar(relatorio: Relatorio): Promise<string> {
    const arquivo = this.nomeLivre(this.base());
    await escreverArquivoSeguro(
      this.contexto.diretorioSaida,
      this.diretorio,
      arquivo,
      JSON.stringify(relatorio, null, 2) + '\n',
    );
    return arquivo;
  }

  /** Nome-base efetivo do snapshot (inclui `-2`); sem snapshot, o timestamp da execução. */
  private base(): string {
    const caminho = this.snapshot.caminho();
    if (caminho === null) return this.contexto.timestamp;
    return basename(caminho)
      .replace(/^snapshot-/, '')
      .replace(/\.json$/, '');
  }

  private nomeLivre(base: string): string {
    let candidato = join(this.diretorio, `relatorio-${base}.json`);
    for (let n = 2; existsSync(candidato); n++) {
      candidato = join(this.diretorio, `relatorio-${base}-${n}.json`);
    }
    return candidato;
  }
}
