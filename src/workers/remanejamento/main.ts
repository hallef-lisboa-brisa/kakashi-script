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
    const app = await NestFactory.createApplicationContext(RemanejamentoWorkerModule, {
      logger: ['log', 'warn', 'error'],
    });
    try {
      logger.log(
        `configuração válida: ${env.USER_IDS.length} funcionário(s), destino depto ${env.COD_DEPARTAMENTO} / setor ${env.COD_SETOR} / grupo ${env.COD_GRUPO}`,
      );
    } finally {
      await app.close();
    }
    return 0;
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
