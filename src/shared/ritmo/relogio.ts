/** Relógio injetável: permite testar o ritmo sem tempo real. */
export interface Relogio {
  agora(): number;
  esperar(ms: number): Promise<void>;
}

export const RELOGIO = Symbol('RELOGIO');

export const relogioReal: Relogio = {
  agora: () => Date.now(),
  esperar: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};
