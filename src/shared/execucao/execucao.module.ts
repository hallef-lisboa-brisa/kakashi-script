import { Global, Module } from '@nestjs/common';
import { resolve } from 'node:path';
import { ContextoExecucao, EXECUCAO, gerarTimestamp } from './execucao';

@Global()
@Module({
  providers: [
    {
      provide: EXECUCAO,
      useFactory: (): ContextoExecucao => ({
        timestamp: gerarTimestamp(new Date()),
        diretorioSaida: resolve('output'),
      }),
    },
  ],
  exports: [EXECUCAO],
})
export class ExecucaoModule {}
