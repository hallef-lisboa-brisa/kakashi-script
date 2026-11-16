import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { SinalInterrupcao } from '../contracts/sinal-interrupcao';

/**
 * Traduz SIGINT/SIGTERM em pedido de interrupção do lote. Junto do `main.ts`, é o
 * único código que toca `process`. O 1º sinal liga a flag; o 2º sinal força a saída (SIGINT → 130, SIGTERM → 143).
 */
@Injectable()
export class SinalProcesso extends SinalInterrupcao implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SinalProcesso.name);
  private _solicitada = false;

  private readonly aoSigint = (): void => {
    if (this._solicitada) {
      this.logger.warn('segundo SIGINT: encerrando imediatamente');
      process.exit(130);
      return;
    }
    this.solicitar();
  };
  private readonly aoSigterm = (): void => {
    if (this._solicitada) {
      this.logger.warn('segundo SIGTERM: encerrando imediatamente');
      process.exit(143);
      return;
    }
    this.solicitar();
  };

  get solicitada(): boolean {
    return this._solicitada;
  }

  onModuleInit(): void {
    process.on('SIGINT', this.aoSigint);
    process.on('SIGTERM', this.aoSigterm);
  }

  onModuleDestroy(): void {
    process.removeListener('SIGINT', this.aoSigint);
    process.removeListener('SIGTERM', this.aoSigterm);
  }

  private solicitar(): void {
    if (this._solicitada) return;
    this._solicitada = true;
    this.logger.warn('interrupção solicitada: terminando o funcionário atual');
  }
}
