import { HttpService } from '@nestjs/axios';
import { Test } from '@nestjs/testing';
import { AxiosError, AxiosHeaders, AxiosResponse } from 'axios';
import { of, throwError } from 'rxjs';
import { ENV } from '../../config/env.token';
import { Env } from '../../config/env.schema';
import { RitmoService } from '../../shared/ritmo/ritmo.service';
import { ErroGerencia } from '../errors/erro-gerencia.error';
import { HttpGerenciaRepository } from './http-gerencia.repository';

const TOKEN = 'sentinela-token-AAAA1111';
const HEADER = 'sentinela-header-BBBB2222';
const env = {
  TOKEN_ACESSO: TOKEN,
  X_AUTH_BRISANET: HEADER,
  DOMINIO_URL: 'https://exemplo.interno',
  HTTP_TIMEOUT_MS: 30000,
  RITMO_MS: 1000,
} as Env;

const ok = (data: unknown = {}, status = 200) => of({ status, data } as AxiosResponse);

function erroAxios(status: number | undefined, data?: unknown, code?: string, statusText = '') {
  const config = {
    headers: new AxiosHeaders({ Cookie: `NovoRevan=${TOKEN}`, 'X-Auth-Brisanet': HEADER }),
  };
  const resposta =
    status === undefined
      ? undefined
      : ({ status, statusText, data, headers: {}, config } as AxiosResponse);
  return new AxiosError(`falha ${TOKEN}`, code, config as never, {}, resposta);
}

describe('HttpGerenciaRepository', () => {
  let repo: HttpGerenciaRepository;
  const http = { request: jest.fn() };
  const ritmo = { executar: jest.fn(<T>(t: () => Promise<T>) => t()) };

  beforeEach(async () => {
    jest.clearAllMocks();
    const m = await Test.createTestingModule({
      providers: [
        HttpGerenciaRepository,
        { provide: HttpService, useValue: http },
        { provide: RitmoService, useValue: ritmo },
        { provide: ENV, useValue: env },
      ],
    }).compile();
    repo = m.get(HttpGerenciaRepository);
  });

  const requisicao = () => http.request.mock.calls[0][0];

  describe('contrato das chamadas', () => {
    it('GET lotação: caminho e mapeamento', async () => {
      http.request.mockReturnValue(
        ok({
          departamento_id: 18,
          extra: 'x',
          setores: [{ setor_id: 993, nome: 'a' }],
          grupos: [{ grupo_id: 599 }, { grupo_id: 600 }],
        }),
      );
      await expect(repo.buscarLotacao(10059)).resolves.toEqual({
        departamentoId: 18,
        setoresIds: [993],
        gruposIds: [599, 600],
      });
      expect(requisicao()).toMatchObject({
        method: 'GET',
        url: '/remoto/gerencia/admin/funcionario/10059',
        baseURL: 'https://exemplo.interno',
      });
    });

    it('GET com listas vazias', async () => {
      http.request.mockReturnValue(ok({ departamento_id: 1, setores: [], grupos: [] }));
      await expect(repo.buscarLotacao(1)).resolves.toEqual({
        departamentoId: 1,
        setoresIds: [],
        gruposIds: [],
      });
    });

    it.each([
      [
        'DELETE grupo',
        () => repo.removerDeGrupo(10059, 599),
        'DELETE',
        '/remoto/gerencia/admin/grupo/599/funcionarios',
        { funcionarios: [{ id: '10059' }] },
      ],
      [
        'DELETE setor',
        () => repo.removerDeSetor(10059, 993),
        'DELETE',
        '/remoto/gerencia/admin/funcionario/setor/993',
        { funcionarios: [{ id: '10059' }] },
      ],
      [
        'PUT departamento',
        () => repo.trocarDepartamento(10059, 20),
        'PUT',
        '/remoto/gerencia/admin/funcionario/10059/departamento',
        { base_departamento_id: 20 },
      ],
      [
        'POST setor',
        () => repo.incluirEmSetor(10059, 5),
        'POST',
        '/remoto/gerencia/admin/funcionario/setor/5',
        { funcionarios: [{ id: 10059, supervisor: false }] },
      ],
      [
        'POST grupo',
        () => repo.incluirEmGrupo(10059, 7),
        'POST',
        '/remoto/gerencia/admin/grupo/7/funcionarios',
        { funcionarios: [{ id: 10059, supervisor: false }] },
      ],
    ])('%s', async (_n, chamar, method, url, data) => {
      http.request.mockReturnValue(ok());
      await chamar();
      expect(requisicao()).toMatchObject({ method, url, data });
    });
  });

  it('envia cookie, header de autenticação, timeout e não segue redirect; passa pelo ritmo', async () => {
    http.request.mockReturnValue(ok());
    await repo.trocarDepartamento(1, 2);
    const r = requisicao();
    expect(r.headers.Cookie).toBe(`NovoRevan=${TOKEN}`);
    expect(r.headers['X-Auth-Brisanet']).toBe(HEADER);
    expect(r.timeout).toBe(30000);
    expect(r.maxRedirects).toBe(0);
    expect(r.proxy).toBe(false);
    expect(r.maxContentLength).toBe(1024 * 1024);
    expect(r.maxBodyLength).toBe(1024 * 1024);
    expect(ritmo.executar).toHaveBeenCalledTimes(1);
  });

  describe('erros', () => {
    const capturar = async (fn: () => Promise<unknown>): Promise<ErroGerencia> => {
      try {
        await fn();
      } catch (e) {
        return e as ErroGerencia;
      }
      throw new Error('deveria lançar');
    };

    it('timeout (ECONNABORTED) vira ErroGerencia sem status', async () => {
      http.request.mockReturnValue(
        throwError(() => erroAxios(undefined, undefined, 'ECONNABORTED')),
      );
      const e = await capturar(() => repo.removerDeGrupo(1, 2));
      expect(e).toBeInstanceOf(ErroGerencia);
      expect(e.statusHttp).toBeUndefined();
      expect(e.message).toContain('ECONNABORTED');
      expect(e.metodo).toBe('DELETE');
      expect(e.caminho).toBe('/remoto/gerencia/admin/grupo/2/funcionarios');
    });

    it.each([403, 500])('status %i preserva statusHttp e resume o corpo', async (status) => {
      http.request.mockReturnValue(
        throwError(() => erroAxios(status, { erro: 'negado' }, 'ERR_BAD_REQUEST', 'Forbidden')),
      );
      const e = await capturar(() => repo.removerDeSetor(1, 993));
      expect(e.statusHttp).toBe(status);
      expect(e.message).toContain('negado');
    });

    it('SENTINELA: nenhum segredo em mensagem, JSON ou propriedades, mesmo se o corpo os ecoar', async () => {
      http.request.mockReturnValue(
        throwError(() =>
          erroAxios(
            401,
            { eco: `cookie NovoRevan=${TOKEN} hdr ${HEADER}` },
            'ERR_BAD_REQUEST',
            'Unauthorized',
          ),
        ),
      );
      const e = await capturar(() => repo.incluirEmGrupo(1, 2));
      const tudo = [e.message, JSON.stringify(e), String(e.stack ?? '')].join('|');
      expect(tudo).not.toContain(TOKEN);
      expect(tudo).not.toContain(HEADER);
      expect(e.message).toContain('***');
      expect(e.mensagem).toBe(e.message);
      expect((e as { cause?: unknown }).cause).toBeUndefined();
      expect(Object.values(e).some((v) => typeof v === 'object' && v !== null)).toBe(false);
    });

    it('erro não-axios é convertido sem eco da mensagem original', async () => {
      http.request.mockReturnValue(throwError(() => new TypeError(`boom ${TOKEN}`)));
      const e = await capturar(() => repo.trocarDepartamento(1, 2));
      expect(e).toBeInstanceOf(ErroGerencia);
      expect(JSON.stringify(e) + e.message).not.toContain(TOKEN);
    });

    it.each([
      ['sem departamento_id', { setores: [], grupos: [] }],
      ['setores não é lista', { departamento_id: 1, setores: 'x', grupos: [] }],
      ['corpo vazio', ''],
    ])('GET com forma inválida (%s) vira ErroGerencia sem eco do corpo', async (_n, corpo) => {
      http.request.mockReturnValue(ok(corpo));
      const e = await capturar(() => repo.buscarLotacao(1));
      expect(e).toBeInstanceOf(ErroGerencia);
      expect(e.message).toBe('resposta inesperada da API');
    });

    it.each([
      ['setor_id -1', { departamento_id: 1, setores: [{ setor_id: -1 }], grupos: [] }],
      ['grupo_id 0', { departamento_id: 1, setores: [], grupos: [{ grupo_id: 0 }] }],
      ['departamento_id 0', { departamento_id: 0, setores: [], grupos: [] }],
      ['id não-safe', { departamento_id: 2 ** 60, setores: [], grupos: [] }],
    ])('GET com %s vira resposta inesperada', async (_n, corpo) => {
      http.request.mockReturnValue(ok(corpo));
      const e = await capturar(() => repo.buscarLotacao(1));
      expect(e).toBeInstanceOf(ErroGerencia);
      expect(e.message).toBe('resposta inesperada da API');
      expect(http.request).toHaveBeenCalledTimes(1);
    });

    it('GET com 500 vira ErroGerencia com status', async () => {
      http.request.mockReturnValue(throwError(() => erroAxios(500, 'falhou', 'ERR_BAD_RESPONSE')));
      const e = await capturar(() => repo.buscarLotacao(1));
      expect(e.statusHttp).toBe(500);
    });
  });
});
