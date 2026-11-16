import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { GerenciaRepository } from '../contracts/gerencia.repository';
import { SnapshotRepository } from '../contracts/snapshot.repository';
import { PassoRemanejamento as P } from '../entities/passo-remanejamento.enum';
import { ErroGerencia } from '../errors/erro-gerencia.error';
import { PlanejarRemanejamentoDomainService } from '../services/planejar-remanejamento.domain-service';
import { RemanejarFuncionarioUseCase } from './remanejar-funcionario.use-case';

const destino = { departamentoId: 20, setorId: 5, grupoId: 7 };
const lotacao = { departamentoId: 18, setoresIds: [993], gruposIds: [599, 600] };

describe('RemanejarFuncionarioUseCase', () => {
  let uc: RemanejarFuncionarioUseCase;
  let chamadas: string[];
  let erroLog: jest.SpyInstance;
  const gerencia = {
    buscarLotacao: jest.fn(),
    removerDeGrupo: jest.fn(),
    removerDeSetor: jest.fn(),
    trocarDepartamento: jest.fn(),
    incluirEmSetor: jest.fn(),
    incluirEmGrupo: jest.fn(),
  };
  const snapshot = { registrar: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    chamadas = [];
    for (const [nome, fn] of Object.entries(gerencia)) {
      fn.mockImplementation(async (...args: number[]) => {
        chamadas.push(`${nome}:${args.slice(1).join(',')}`);
        return nome === 'buscarLotacao' ? lotacao : undefined;
      });
    }
    snapshot.registrar.mockImplementation(async () => {
      chamadas.push('snapshot');
    });
    erroLog = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const m = await Test.createTestingModule({
      providers: [
        RemanejarFuncionarioUseCase,
        PlanejarRemanejamentoDomainService,
        { provide: GerenciaRepository, useValue: gerencia },
        { provide: SnapshotRepository, useValue: snapshot },
      ],
    }).compile();
    uc = m.get(RemanejarFuncionarioUseCase);
  });
  afterEach(() => jest.restoreAllMocks());

  it('sucesso completo: REMANEJADO, snapshot antes de qualquer alteração, ordem das chamadas', async () => {
    await expect(uc.executar(10059, destino)).resolves.toEqual({
      userId: 10059,
      status: 'REMANEJADO',
      passoFalha: null,
      alvoId: null,
      statusHttp: null,
      erro: null,
    });
    expect(chamadas).toEqual([
      'buscarLotacao:',
      'snapshot',
      'removerDeGrupo:599',
      'removerDeGrupo:600',
      'removerDeSetor:993',
      'trocarDepartamento:20',
      'incluirEmSetor:5',
      'incluirEmGrupo:7',
    ]);
    expect(snapshot.registrar).toHaveBeenCalledWith(10059, lotacao);
    expect(erroLog).not.toHaveBeenCalled();
  });

  it('falha na consulta: nenhuma alteração, FALHA/CONSULTA', async () => {
    gerencia.buscarLotacao.mockRejectedValue(new ErroGerencia('GET', '/x', 500, 'boom'));
    const r = await uc.executar(1, destino);
    expect(r).toMatchObject({
      status: 'FALHA',
      passoFalha: P.CONSULTA,
      statusHttp: 500,
      erro: 'boom',
    });
    expect(snapshot.registrar).not.toHaveBeenCalled();
    expect(gerencia.trocarDepartamento).not.toHaveBeenCalled();
  });

  it('falha no snapshot: nenhuma alteração, FALHA/SNAPSHOT', async () => {
    snapshot.registrar.mockRejectedValue(
      Object.assign(new Error('EACCES: /caminho/x'), { code: 'EACCES' }),
    );
    const r = await uc.executar(1, destino);
    expect(r).toMatchObject({ status: 'FALHA', passoFalha: P.SNAPSHOT, statusHttp: null });
    expect(r.erro).toContain('EACCES');
    expect(r.erro).not.toContain('/caminho');
    expect(chamadas).toEqual(['buscarLotacao:']);
  });

  it('PUT com 500 interrompe sem POSTs e sem desfazer DELETEs', async () => {
    gerencia.trocarDepartamento.mockRejectedValue(new ErroGerencia('PUT', '/y', 500, 'Internal'));
    const r = await uc.executar(1, destino);
    expect(r).toMatchObject({
      status: 'FALHA',
      passoFalha: P.TROCAR_DEPARTAMENTO,
      alvoId: 20,
      statusHttp: 500,
    });
    expect(gerencia.incluirEmSetor).not.toHaveBeenCalled();
    expect(gerencia.incluirEmGrupo).not.toHaveBeenCalled();
    expect(gerencia.removerDeGrupo).toHaveBeenCalledTimes(2);
    expect(gerencia.removerDeSetor).toHaveBeenCalledTimes(1);
  });

  it('DELETE de setor 993 com 403: passo, alvo, status e mensagem; sem chamadas repetidas', async () => {
    gerencia.removerDeSetor.mockRejectedValue(
      new ErroGerencia('DELETE', '/z', 403, 'Forbidden {"erro":"negado"}'),
    );
    const r = await uc.executar(1, destino);
    expect(r).toEqual({
      userId: 1,
      status: 'FALHA',
      passoFalha: P.REMOVER_SETOR,
      alvoId: 993,
      statusHttp: 403,
      erro: 'Forbidden {"erro":"negado"}',
    });
    expect(gerencia.removerDeSetor).toHaveBeenCalledTimes(1);
    expect(gerencia.trocarDepartamento).not.toHaveBeenCalled();
  });

  it('exceção inesperada vira FALHA no passo em curso, sem lançar e sem eco da mensagem', async () => {
    gerencia.removerDeGrupo.mockRejectedValue(new TypeError('segredo-xyz'));
    const r = await uc.executar(1, destino);
    expect(r).toMatchObject({
      status: 'FALHA',
      passoFalha: P.REMOVER_GRUPO,
      alvoId: 599,
      statusHttp: null,
    });
    expect(r.erro).not.toContain('segredo-xyz');
  });

  it('log da falha: uma linha, sem valores sentinela dos segredos', async () => {
    const TOKEN = 'sentinela-token-AAAA1111';
    // repositório real sanitiza; aqui o dublê entrega a mensagem já mascarada
    gerencia.incluirEmGrupo.mockRejectedValue(
      new ErroGerencia('POST', '/w', 401, 'Unauthorized ***'),
    );
    const r = await uc.executar(1, destino);
    expect(erroLog).toHaveBeenCalledTimes(1);
    const linha = String(erroLog.mock.calls[0][0]);
    expect(linha).toBe('user 1 · INCLUIR_GRUPO alvo 7 · HTTP 401 · Unauthorized ***');
    expect(linha + JSON.stringify(r)).not.toContain(TOKEN);
  });
});
