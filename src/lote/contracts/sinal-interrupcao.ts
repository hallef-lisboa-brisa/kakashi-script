export abstract class SinalInterrupcao {
  /** `true` depois que o operador pediu a interrupção do lote. */
  abstract get solicitada(): boolean;
}
