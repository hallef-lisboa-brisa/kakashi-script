import { HttpService } from '@nestjs/axios';
import { Inject, Injectable } from '@nestjs/common';
import { isAxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import { ENV } from '../../config/env.token';
import { Env } from '../../config/env.schema';
import { RitmoService } from '../../shared/ritmo/ritmo.service';
import { GerenciaRepository } from '../contracts/gerencia.repository';
import { funcionarioGerenciaResponseSchema } from '../dto/funcionario-gerencia-response.dto';
import { Lotacao } from '../entities/lotacao.entity';
import { ErroGerencia } from '../errors/erro-gerencia.error';
import { sanitizarErro } from './sanitizar-erro';

const BASE = '/remoto/gerencia/admin';

const LIMITE_CORPO = 1024 * 1024;

type Metodo = 'GET' | 'DELETE' | 'PUT' | 'POST';

/**
 * Cliente HTTP da API admin de gerência. Todo erro do axios é convertido aqui em
 * `ErroGerencia` sanitizado: o AxiosError carrega `config.headers` (cookie e token)
 * e nunca atravessa esta fronteira.
 */
@Injectable()
export class HttpGerenciaRepository implements GerenciaRepository {
  constructor(
    private readonly http: HttpService,
    private readonly ritmo: RitmoService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async buscarLotacao(userId: number): Promise<Lotacao> {
    const caminho = `${BASE}/funcionario/${userId}`;
    const resposta = await this.chamar('GET', caminho);
    const lido = funcionarioGerenciaResponseSchema.safeParse(resposta.data);
    if (!lido.success) {
      throw new ErroGerencia('GET', caminho, resposta.status, 'resposta inesperada da API');
    }
    return {
      departamentoId: lido.data.departamento_id,
      setoresIds: lido.data.setores.map((s) => s.setor_id),
      gruposIds: lido.data.grupos.map((g) => g.grupo_id),
    };
  }

  async removerDeGrupo(userId: number, grupoId: number): Promise<void> {
    await this.chamar('DELETE', `${BASE}/grupo/${grupoId}/funcionarios`, {
      funcionarios: [{ id: String(userId) }],
    });
  }

  async removerDeSetor(userId: number, setorId: number): Promise<void> {
    await this.chamar('DELETE', `${BASE}/funcionario/setor/${setorId}`, {
      funcionarios: [{ id: String(userId) }],
    });
  }

  async trocarDepartamento(userId: number, departamentoId: number): Promise<void> {
    await this.chamar('PUT', `${BASE}/funcionario/${userId}/departamento`, {
      base_departamento_id: departamentoId,
    });
  }

  async incluirEmSetor(userId: number, setorId: number): Promise<void> {
    await this.chamar('POST', `${BASE}/funcionario/setor/${setorId}`, {
      funcionarios: [{ id: userId, supervisor: false }],
    });
  }

  async incluirEmGrupo(userId: number, grupoId: number): Promise<void> {
    await this.chamar('POST', `${BASE}/grupo/${grupoId}/funcionarios`, {
      funcionarios: [{ id: userId, supervisor: false }],
    });
  }

  private async chamar(
    metodo: Metodo,
    caminho: string,
    corpo?: unknown,
  ): Promise<{ status: number; data: unknown }> {
    try {
      const r = await this.ritmo.executar(() =>
        firstValueFrom(
          this.http.request<unknown>({
            baseURL: this.env.DOMINIO_URL,
            url: caminho,
            method: metodo,
            data: corpo,
            timeout: this.env.HTTP_TIMEOUT_MS,
            maxRedirects: 0,
            proxy: false,
            maxContentLength: LIMITE_CORPO,
            maxBodyLength: LIMITE_CORPO,
            headers: {
              Accept: '*/*',
              'Content-Type': 'application/json; charset=UTF-8',
              Cookie: `NovoRevan=${this.env.TOKEN_ACESSO}`,
              'X-Auth-Brisanet': this.env.X_AUTH_BRISANET,
            },
          }),
        ),
      );
      return { status: r.status, data: r.data };
    } catch (erro) {
      throw this.converter(erro, metodo, caminho);
    }
  }

  private converter(erro: unknown, metodo: Metodo, caminho: string): ErroGerencia {
    const segredos = [this.env.TOKEN_ACESSO, this.env.X_AUTH_BRISANET];
    if (isAxiosError(erro)) {
      const statusHttp = erro.response?.status;
      const base = erro.response?.statusText || erro.code || 'erro de rede';
      const corpo = erro.response?.data;
      const detalhe = corpo === undefined || corpo === '' ? '' : ` ${serializar(corpo)}`;
      return new ErroGerencia(
        metodo,
        caminho,
        statusHttp,
        sanitizarErro(`${base}${detalhe}`, segredos),
      );
    }
    const nome = erro instanceof Error ? erro.name : 'erro';
    return new ErroGerencia(
      metodo,
      caminho,
      undefined,
      sanitizarErro(`falha inesperada (${nome})`, segredos),
    );
  }
}

function serializar(corpo: unknown): string {
  if (typeof corpo === 'string') return corpo;
  try {
    return JSON.stringify(corpo) ?? '';
  } catch {
    return '';
  }
}
