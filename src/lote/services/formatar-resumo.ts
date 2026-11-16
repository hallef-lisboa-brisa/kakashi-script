import { Relatorio } from '../entities/resultado-lote.entity';

/** Linhas do resumo de console (função pura). */
export function formatarResumo(
  relatorio: Relatorio,
  caminhoSnapshot: string | null,
  caminhoRelatorio: string | null,
): string[] {
  const e = relatorio.execucao;
  const linhas = [
    `Resumo: total ${e.total} · remanejados ${e.remanejados} · falhas ${e.falhas} · não processados ${e.nao_processados}${e.interrompida ? ' · interrompida' : ''}`,
  ];
  const falhas = relatorio.resultados.filter((r) => r.status === 'FALHA');
  if (falhas.length > 0) {
    linhas.push('Em falha:');
    for (const f of falhas) {
      linhas.push(
        `  ${f.user_id} · ${f.passo_falha} · alvo ${f.alvo_id ?? '-'} · HTTP ${f.status_http ?? '-'}`,
      );
    }
  }
  linhas.push(`Snapshot: ${caminhoSnapshot ?? '(não gravado)'}`);
  linhas.push(`Relatório: ${caminhoRelatorio ?? '(não gravado)'}`);
  return linhas;
}
