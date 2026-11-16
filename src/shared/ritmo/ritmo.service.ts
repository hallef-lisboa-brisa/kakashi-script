import { Inject, Injectable } from '@nestjs/common';
import { ENV } from '../../config/env.token';
import { Env } from '../../config/env.schema';
import { RELOGIO, Relogio } from './relogio';

/**
 * Fila serial com intervalo mínimo entre os INÍCIOS das tarefas (RITMO_MS).
 * Toda requisição HTTP à API externa deve passar por `executar`.
 */
@Injectable()
export class RitmoService {
  private fila: Promise<unknown> = Promise.resolve();
  private ultimoInicio: number | null = null;

  constructor(
    @Inject(ENV) private readonly env: Pick<Env, 'RITMO_MS'>,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  executar<T>(tarefa: () => Promise<T>): Promise<T> {
    const resultado = this.fila.then(async () => {
      if (this.ultimoInicio !== null) {
        const espera = this.ultimoInicio + this.env.RITMO_MS - this.relogio.agora();
        if (espera > 0) await this.relogio.esperar(espera);
      }
      this.ultimoInicio = this.relogio.agora();
      return tarefa();
    });
    // o elo da fila nunca rejeita: o erro vai só para quem chamou
    this.fila = resultado.catch(() => undefined);
    return resultado;
  }
}
