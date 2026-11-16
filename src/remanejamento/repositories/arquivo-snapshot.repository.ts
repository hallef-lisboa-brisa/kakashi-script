import { Inject, Injectable } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SnapshotRepository } from '../contracts/snapshot.repository';
import { Lotacao } from '../entities/lotacao.entity';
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
  private readonly diretorio: string;

  constructor(@Inject(EXECUCAO) contexto: ContextoExecucao) {
    this.diretorio = join(contexto.diretorioSaida, 'snapshots');
    this.arquivo = nomeLivre(this.diretorio, contexto.timestamp);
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
    const temporario = `${this.arquivo}.tmp`;
    try {
      await mkdir(this.diretorio, { recursive: true, mode: 0o700 });
      await writeFile(temporario, JSON.stringify(this.dados, null, 2) + '\n', {
        encoding: 'utf8',
        mode: 0o600,
      });
      await rename(temporario, this.arquivo);
    } catch (erro) {
      await rm(temporario, { force: true }).catch(() => undefined);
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
