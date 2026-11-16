import { Inject, Injectable } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { SnapshotRepository } from '../contracts/snapshot.repository';
import { Lotacao } from '../entities/lotacao.entity';
import { escreverArquivoSeguro } from '../../shared/arquivo/escrita-segura';
import { ContextoExecucao, EXECUCAO } from '../../shared/execucao/execucao';

interface EntradaSnapshot {
  departamento_id: number;
  setores_ids: number[];
  grupos_ids: number[];
}

/**
 * Snapshot da lotação anterior, um arquivo JSON por execução, regravado por inteiro
 * a cada funcionário (arquivo temporário + rename, sempre JSON válido).
 */
@Injectable()
export class ArquivoSnapshotRepository implements SnapshotRepository {
  private readonly dados: Record<string, EntradaSnapshot> = {};
  private readonly arquivo: string;
  private readonly raiz: string;
  private readonly diretorio: string;
  private gravado = false;

  constructor(@Inject(EXECUCAO) contexto: ContextoExecucao) {
    this.raiz = contexto.diretorioSaida;
    this.diretorio = join(contexto.diretorioSaida, 'snapshots');
    this.arquivo = nomeLivre(this.diretorio, contexto.timestamp);
  }

  caminho(): string | null {
    return this.gravado ? this.arquivo : null;
  }

  async registrar(userId: number, lotacao: Lotacao): Promise<void> {
    const chave = String(userId);
    const existia = Object.prototype.hasOwnProperty.call(this.dados, chave);
    const anterior = this.dados[chave];
    this.dados[chave] = {
      departamento_id: lotacao.departamentoId,
      setores_ids: [...lotacao.setoresIds],
      grupos_ids: [...lotacao.gruposIds],
    };
    try {
      await escreverArquivoSeguro(
        this.raiz,
        this.diretorio,
        this.arquivo,
        JSON.stringify(this.dados, null, 2) + '\n',
      );
      this.gravado = true;
    } catch (erro) {
      if (existia) this.dados[chave] = anterior;
      else delete this.dados[chave];
      throw erro;
    }
  }
}

function nomeLivre(diretorio: string, timestamp: string): string {
  let candidato = join(diretorio, `snapshot-${timestamp}.json`);
  for (let n = 2; existsSync(candidato); n++) {
    candidato = join(diretorio, `snapshot-${timestamp}-${n}.json`);
  }
  return candidato;
}
