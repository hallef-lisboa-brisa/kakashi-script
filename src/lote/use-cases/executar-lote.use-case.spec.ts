import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ENV } from '../../config/env.token';
import { SnapshotRepository } from '../../remanejamento/contracts/snapshot.repository';
import { PassoRemanejamento as P } from '../../remanejamento/entities/passo-remanejamento.enum';
import { ResultadoFuncionario } from '../../remanejamento/entities/resultado-funcionario.entity';
import { RemanejarFuncionarioUseCase } from '../../remanejamento/use-cases/remanejar-funcionario.use-case';
import { RelatorioRepository } from '../contracts/relatorio.repository';
import { SinalInterrupcao } from '../contracts/sinal-interrupcao';
import { ExecutarLoteUseCase } from './executar-lote.use-case';

const SEGREDO_TOKEN = 'sentinela-token-AAAA1111';
const SEGREDO_HEADER = 'sentinela-header-BBBB2222';
const destino = { departamentoId: 20, setorId: 5, grupoId: 7 };
const ok = (userId: number): ResultadoFuncionario => ({
  userId,
  status: 'REMANEJADO',
  passoFalha: null,
  alvoId: null,
  statusHttp: null,
  erro: null,
});
const falha = (userId: number, passo = P.REMOVER_SETOR, alvo = 993, http = 403) =>
  ({
    userId,
    status: 'FALHA',
    passoFalha: passo,
    alvoId: alvo,
    statusHttp: http,
    erro: 'Forbidden',
  }) as ResultadoFuncionario;

describe('ExecutarLoteUseCase', () => {
  let uc: ExecutarLoteUseCase;
  let logs: string[];
  const remanejar = { executar: jest.fn() };
  const relatorios = { salvar: jest.fn() };
  const snapshot = { registrar: jest.fn(), caminho: jest.fn() };
  const sinal = { solicitada: false };

  beforeEach(async () => {
    jest.clearAllMocks();
    sinal.solicitada = false;
    logs = [];
    for (const m of ['log', 'warn', 'error'] as const) {
      jest.spyOn(Logger.prototype, m).mockImplementation((...args: unknown[]) => {
        logs.push(`${m}: ${String(args[0])}`);
      });
    }
    remanejar.executar.mockImplementation(async (id: number) => ok(id));
    relatorios.salvar.mockResolvedValue('/tmp/x/output/relatorios/relatorio-ts.json');
    snapshot.caminho.mockReturnValue(null);
    const m = await Test.createTestingModule({
      providers: [
        ExecutarLoteUseCase,
        { provide: RemanejarFuncionarioUseCase, useValue: remanejar },
        { provide: RelatorioRepository, useValue: relatorios },
        { provide: SnapshotRepository, useValue: snapshot },
        { provide: SinalInterrupcao, useValue: sinal },
        {
          provide: ENV,
          useValue: {
            DOMINIO_URL: 'https://gerencia.exemplo',
            TOKEN_ACESSO: SEGREDO_TOKEN,
            X_AUTH_BRISANET: SEGREDO_HEADER,
          },
        },
      ],
    }).compile();
    uc = m.get(ExecutarLoteUseCase);
  });
  afterEach(() => jest.restoreAllMocks());

  it('processa em ordem, um de cada vez (o 2º só começa depois do 1º resolver)', async () => {
    const eventos: string[] = [];
    remanejar.executar.mockImplementation(async (id: number) => {
      eventos.push(`inicio ${id}`);
      await new Promise((r) => setTimeout(r, 5));
      eventos.push(`fim ${id}`);
      return ok(id);
    });
    const r = await uc.executar([10059, 10060, 10061], destino);
    expect(eventos).toEqual([
      'inicio 10059',
      'fim 10059',
      'inicio 10060',
      'fim 10060',
      'inicio 10061',
      'fim 10061',
    ]);
    expect(remanejar.executar).toHaveBeenCalledWith(10059, destino);
    expect(r.relatorio.resultados.map((i) => i.user_id)).toEqual([10059, 10060, 10061]);
  });

  it('tudo REMANEJADO e relatório salvo: exit 0, linhas de progresso e resumo', async () => {
    const r = await uc.executar([10059, 10060], destino);
    expect(r.exitCode).toBe(0);
    expect(r.caminhoRelatorio).not.toBeNull();
    expect(r.relatorio.execucao.ambiente).toBe('https://gerencia.exemplo');
    const texto = logs.join('\n');
    expect(texto).toMatch(/\[1\/2\] user 10059 → REMANEJADO/);
    expect(texto).toMatch(/\[2\/2\] user 10060 → REMANEJADO/);
    expect(texto).toContain('falhas 0');
    expect(texto).not.toContain('Em falha');
  });

  it('falha isolada: o 3º é processado e o exit é 2', async () => {
    remanejar.executar.mockImplementation(async (id: number) => (id === 2 ? falha(2) : ok(id)));
    const r = await uc.executar([1, 2, 3], destino);
    expect(remanejar.executar).toHaveBeenCalledTimes(3);
    expect(r.exitCode).toBe(2);
    expect(r.relatorio.execucao).toMatchObject({ remanejados: 2, falhas: 1 });
    const texto = logs.join('\n');
    expect(texto).toMatch(/\[2\/3\] user 2 → FALHA \(REMOVER_SETOR alvo 993 · HTTP 403\)/);
    expect(texto).toContain('2 · REMOVER_SETOR · alvo 993 · HTTP 403');
  });

  it('todos falham: lista inteira processada e listada', async () => {
    remanejar.executar.mockImplementation(async (id: number) => falha(id));
    const r = await uc.executar([1, 2, 3], destino);
    expect(r.relatorio.execucao.falhas).toBe(3);
    expect(r.exitCode).toBe(2);
    expect(relatorios.salvar).toHaveBeenCalledTimes(1);
  });

  it('interrupção no meio: 3º a 5º NAO_PROCESSADO, interrompida, exit 2', async () => {
    remanejar.executar.mockImplementation(async (id: number) => {
      if (id === 2) sinal.solicitada = true;
      return ok(id);
    });
    const r = await uc.executar([1, 2, 3, 4, 5], destino);
    expect(remanejar.executar).toHaveBeenCalledTimes(2);
    expect(r.relatorio.resultados.map((i) => i.status)).toEqual([
      'REMANEJADO',
      'REMANEJADO',
      'NAO_PROCESSADO',
      'NAO_PROCESSADO',
      'NAO_PROCESSADO',
    ]);
    expect(r.relatorio.execucao).toMatchObject({ interrompida: true, nao_processados: 3 });
    expect(relatorios.salvar).toHaveBeenCalledTimes(1);
    expect(r.exitCode).toBe(2);
  });

  it('falha ao salvar o relatório: resumo no console, mensagem e exit 2', async () => {
    relatorios.salvar.mockRejectedValue(Object.assign(new Error('x'), { code: 'EACCES' }));
    const r = await uc.executar([1], destino);
    expect(r.exitCode).toBe(2);
    expect(r.caminhoRelatorio).toBeNull();
    const texto = logs.join('\n');
    expect(texto).toContain('relatório não foi salvo: EACCES');
    expect(texto).toContain('Resumo: total 1');
  });

  it('falha ao salvar sem code usa o nome do erro', async () => {
    relatorios.salvar.mockRejectedValue(new TypeError('x'));
    await uc.executar([1], destino);
    expect(logs.join('\n')).toContain('relatório não foi salvo: TypeError');
  });

  it('inclui o caminho relativo do snapshot no relatório', async () => {
    snapshot.caminho.mockReturnValue(`${process.cwd()}/output/snapshots/snapshot-ts.json`);
    const r = await uc.executar([1], destino);
    expect(r.relatorio.execucao.arquivo_snapshot).toBe('output/snapshots/snapshot-ts.json');
  });

  it('nenhum valor sentinela de segredo nos logs', async () => {
    remanejar.executar.mockImplementation(async (id: number) => falha(id));
    await uc.executar([1, 2], destino);
    const texto = logs.join('\n');
    expect(texto).not.toContain(SEGREDO_TOKEN);
    expect(texto).not.toContain(SEGREDO_HEADER);
  });
});
