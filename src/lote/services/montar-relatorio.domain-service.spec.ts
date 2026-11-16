import { PassoRemanejamento as P } from '../../remanejamento/entities/passo-remanejamento.enum';
import { formatarResumo } from './formatar-resumo';
import { montarRelatorio } from './montar-relatorio.domain-service';

const meta = {
  inicio: new Date('2026-11-16T14:30:00Z'),
  fim: new Date('2026-11-16T14:31:00Z'),
  dominioUrl: 'https://gerencia.exemplo/base/caminho',
  destino: { departamentoId: 20, setorId: 5, grupoId: 7 },
  arquivoSnapshot: 'output/snapshots/snapshot-x.json',
  interrompida: false,
};
const ok = (userId: number) => ({
  userId,
  status: 'REMANEJADO' as const,
  passoFalha: null,
  alvoId: null,
  statusHttp: null,
  erro: null,
});
const falha = {
  userId: 10060,
  status: 'FALHA' as const,
  passoFalha: P.TROCAR_DEPARTAMENTO,
  alvoId: 20,
  statusHttp: 500,
  erro: 'Internal Server Error',
};

describe('montarRelatorio', () => {
  it('conta por status, mantém a ordem e preenche o item de falha', () => {
    const r = montarRelatorio([ok(10059), falha, ok(10061)], meta);
    expect(r.execucao).toMatchObject({
      total: 3,
      remanejados: 2,
      falhas: 1,
      nao_processados: 0,
      interrompida: false,
      inicio: '2026-11-16T14:30:00.000Z',
      fim: '2026-11-16T14:31:00.000Z',
      destino: { departamento_id: 20, setor_id: 5, grupo_id: 7 },
      arquivo_snapshot: 'output/snapshots/snapshot-x.json',
    });
    expect(r.resultados.map((i) => i.user_id)).toEqual([10059, 10060, 10061]);
    expect(r.resultados[1]).toEqual({
      user_id: 10060,
      status: 'FALHA',
      passo_falha: 'TROCAR_DEPARTAMENTO',
      alvo_id: 20,
      status_http: 500,
      erro: 'Internal Server Error',
    });
  });

  it('item NAO_PROCESSADO com campos nulos e interrompida true', () => {
    const r = montarRelatorio([ok(1), { userId: 2, status: 'NAO_PROCESSADO' }], {
      ...meta,
      interrompida: true,
    });
    expect(r.resultados[1]).toEqual({
      user_id: 2,
      status: 'NAO_PROCESSADO',
      passo_falha: null,
      alvo_id: null,
      status_http: null,
      erro: null,
    });
    expect(r.execucao.nao_processados).toBe(1);
    expect(r.execucao.interrompida).toBe(true);
  });

  it('ambiente é só a origem', () => {
    expect(montarRelatorio([ok(1)], meta).execucao.ambiente).toBe('https://gerencia.exemplo');
  });
});

describe('formatarResumo', () => {
  it('lista a falha no formato esperado', () => {
    const r = montarRelatorio([ok(10059), falha, ok(10061)], meta);
    const linhas = formatarResumo(r, 'snap.json', 'rel.json');
    expect(linhas[0]).toContain('total 3 · remanejados 2 · falhas 1 · não processados 0');
    expect(linhas).toContain('  10060 · TROCAR_DEPARTAMENTO · alvo 20 · HTTP 500');
    expect(linhas.join('\n')).toContain('rel.json');
  });

  it('sem falhas não lista IDs; caminhos ausentes e interrupção sinalizados', () => {
    const r = montarRelatorio([ok(10059), { userId: 2, status: 'NAO_PROCESSADO' }], {
      ...meta,
      interrompida: true,
    });
    const linhas = formatarResumo(r, null, null);
    expect(linhas.join('\n')).not.toContain('Em falha');
    expect(linhas[0]).toContain('interrompida');
    expect(linhas.join('\n')).toContain('(não gravado)');
  });

  it('falha sem alvo nem status usa "-"', () => {
    const r = montarRelatorio(
      [{ ...falha, alvoId: null, statusHttp: null, passoFalha: P.CONSULTA }],
      meta,
    );
    expect(formatarResumo(r, null, null)).toContain('  10060 · CONSULTA · alvo - · HTTP -');
  });
});
