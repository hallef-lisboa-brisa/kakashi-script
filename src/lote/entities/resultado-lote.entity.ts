import { Destino } from '../../remanejamento/entities/destino.entity';
import { PassoRemanejamento } from '../../remanejamento/entities/passo-remanejamento.enum';

export type StatusItem = 'REMANEJADO' | 'FALHA' | 'NAO_PROCESSADO';

/** Item do relatório, uma por ID de USER_IDS (chaves em snake_case, como o JSON gravado). */
export interface ItemRelatorio {
  user_id: number;
  status: StatusItem;
  passo_falha: PassoRemanejamento | null;
  alvo_id: number | null;
  status_http: number | null;
  erro: string | null;
}

export interface ExecucaoRelatorio {
  inicio: string;
  fim: string;
  /** Só a origem de DOMINIO_URL (sem caminho nem credencial). */
  ambiente: string;
  destino: { departamento_id: number; setor_id: number; grupo_id: number };
  total: number;
  remanejados: number;
  falhas: number;
  nao_processados: number;
  interrompida: boolean;
  arquivo_snapshot: string | null;
}

export interface Relatorio {
  execucao: ExecucaoRelatorio;
  resultados: ItemRelatorio[];
}

export interface ResultadoLote {
  relatorio: Relatorio;
  /** Caminho do relatório gravado; `null` se a gravação falhou. */
  caminhoRelatorio: string | null;
  /** 0 só com todos REMANEJADO e relatório salvo; senão 2. */
  exitCode: 0 | 2;
}

export interface MetaRelatorio {
  inicio: Date;
  fim: Date;
  dominioUrl: string;
  destino: Destino;
  arquivoSnapshot: string | null;
  interrompida: boolean;
}
