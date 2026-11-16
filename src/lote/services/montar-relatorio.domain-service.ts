import { ResultadoFuncionario } from '../../remanejamento/entities/resultado-funcionario.entity';
import { ItemRelatorio, MetaRelatorio, Relatorio } from '../entities/resultado-lote.entity';

/** Função pura: `resultados` já na ordem de USER_IDS; não lê relógio. */
export function montarRelatorio(
  resultados: ReadonlyArray<ResultadoFuncionario | { userId: number; status: 'NAO_PROCESSADO' }>,
  meta: MetaRelatorio,
): Relatorio {
  const itens: ItemRelatorio[] = resultados.map((r) =>
    r.status === 'NAO_PROCESSADO'
      ? {
          user_id: r.userId,
          status: 'NAO_PROCESSADO',
          passo_falha: null,
          alvo_id: null,
          status_http: null,
          erro: null,
        }
      : {
          user_id: r.userId,
          status: r.status,
          passo_falha: r.passoFalha,
          alvo_id: r.alvoId,
          status_http: r.statusHttp,
          erro: r.erro,
        },
  );
  const conta = (s: ItemRelatorio['status']) => itens.filter((i) => i.status === s).length;
  return {
    execucao: {
      inicio: meta.inicio.toISOString(),
      fim: meta.fim.toISOString(),
      ambiente: new URL(meta.dominioUrl).origin,
      destino: {
        departamento_id: meta.destino.departamentoId,
        setor_id: meta.destino.setorId,
        grupo_id: meta.destino.grupoId,
      },
      total: itens.length,
      remanejados: conta('REMANEJADO'),
      falhas: conta('FALHA'),
      nao_processados: conta('NAO_PROCESSADO'),
      interrompida: meta.interrompida,
      arquivo_snapshot: meta.arquivoSnapshot,
    },
    resultados: itens,
  };
}
