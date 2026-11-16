import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { Logger } from '@nestjs/common';
import { EnvInvalidoError, validarEnv } from '../../config/env.schema';

const logger = new Logger('Remanejamento');

/** Valida a configuração e sobe o contexto Nest standalone. Devolve o exit code. */
export async function bootstrap(): Promise<number> {
  // D1: valida antes de criar o contexto; nada é feito (HTTP/disco) se falhar.
  let env;
  try {
    env = validarEnv(process.env);
  } catch (erro) {
    if (erro instanceof EnvInvalidoError) {
      logger.error(`Configuração inválida:\n${erro.message}`);
    } else {
      logger.error('Falha inesperada ao validar a configuração');
    }
    return 1;
  }

  try {
    const { NestFactory } = await import('@nestjs/core');
    const { RemanejamentoWorkerModule } = await import('./remanejamento-worker.module');
    const { ExecutarLoteUseCase } = await import('../../lote/use-cases/executar-lote.use-case');
    const app = await NestFactory.createApplicationContext(RemanejamentoWorkerModule, {
      logger: ['log', 'warn', 'error'],
    });
    let exitLote: number;
    try {
      logger.log(
        `iniciando lote: ${env.USER_IDS.length} funcionário(s), destino depto ${env.COD_DEPARTAMENTO} / setor ${env.COD_SETOR} / grupo ${env.COD_GRUPO}`,
      );
      const resultado = await app.get(ExecutarLoteUseCase).executar(env.USER_IDS, {
        departamentoId: env.COD_DEPARTAMENTO,
        setorId: env.COD_SETOR,
        grupoId: env.COD_GRUPO,
      });
      exitLote = resultado.exitCode;
    } catch (erro) {
      await app.close().catch(() => undefined);
      throw erro;
    }
    try {
      await app.close();
    } catch (erro) {
      // o lote JÁ executou: não mascarar com exit 1; 0 vira 2 para o operador conferir o relatório
      logger.error(
        `falha ao encerrar o contexto após o lote (o lote já foi executado; confira o relatório): ${erro instanceof Error ? erro.name : 'erro'}`,
      );
      return 2;
    }
    return exitLote;
  } catch (erro) {
    logger.error(`Falha ao executar o worker: ${erro instanceof Error ? erro.name : 'erro'}`);
    return 1;
  }
}

if (require.main === module) {
  // loadEnvFile não sobrescreve variáveis já definidas no ambiente
  if (existsSync('.env')) process.loadEnvFile('.env');
  void bootstrap().then((codigo) => {
    process.exitCode = codigo;
  });
}
