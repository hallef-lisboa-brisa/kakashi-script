/**
 * Falha de uma chamada à API de gerência, já sanitizada.
 * Deliberadamente sem `cause`: o AxiosError carrega cookie e header de autenticação.
 */
export class ErroGerencia extends Error {
  constructor(
    readonly metodo: string,
    readonly caminho: string,
    readonly statusHttp: number | undefined,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroGerencia';
  }

  /** Mensagem sanitizada (alias de `message`). */
  get mensagem(): string {
    return this.message;
  }
}
