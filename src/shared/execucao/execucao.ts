/** Token de injeção do contexto da execução: `@Inject(EXECUCAO) ctx: ContextoExecucao`. */
export const EXECUCAO = Symbol('EXECUCAO');

export interface ContextoExecucao {
  /** ISO 8601 sem milissegundos, com `:` trocado por `-` (ex.: 2026-11-16T14-30-00). */
  readonly timestamp: string;
  /** Diretório base de saída (snapshots, relatórios). */
  readonly diretorioSaida: string;
}

export function gerarTimestamp(data: Date): string {
  return data
    .toISOString()
    .replace(/\.\d{3}Z$/, '')
    .replace(/:/g, '-');
}
