import { Test } from '@nestjs/testing';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ENV } from '../config/env.token';
import { Env } from '../config/env.schema';
import { EXECUCAO } from '../shared/execucao/execucao';
import { RemanejamentoModule } from './remanejamento.module';
import { RemanejarFuncionarioUseCase } from './use-cases/remanejar-funcionario.use-case';

describe('RemanejamentoModule', () => {
  it('resolve o caso de uso com env fictício, sem tocar disco nem rede', async () => {
    const saida = mkdtempSync(join(tmpdir(), 'kakashi-mod-'));
    try {
      const env = {
        RITMO_MS: 1000,
        HTTP_TIMEOUT_MS: 1000,
        DOMINIO_URL: 'https://x.interno',
        TOKEN_ACESSO: 't',
        X_AUTH_BRISANET: 'h',
      } as Env;
      const m = await Test.createTestingModule({ imports: [RemanejamentoModule] })
        .useMocker((token) => {
          if (token === ENV) return env;
          if (token === EXECUCAO)
            return { timestamp: '2026-11-16T14-30-00', diretorioSaida: saida };
          return undefined;
        })
        .compile();
      expect(m.get(RemanejarFuncionarioUseCase)).toBeInstanceOf(RemanejarFuncionarioUseCase);
      expect(existsSync(join(saida, 'snapshots'))).toBe(false);
    } finally {
      rmSync(saida, { recursive: true, force: true });
    }
  });
});
