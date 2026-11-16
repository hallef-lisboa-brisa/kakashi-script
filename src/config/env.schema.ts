import { z } from 'zod';

/**
 * Schema da configuração da execução (spec `configuracao-execucao`).
 * Todas as mensagens são próprias: nunca ecoam o valor recebido (segredos).
 */

const textoObrigatorio = (nome: string) =>
  z
    .string({ error: `${nome} é obrigatória e não foi definida` })
    .trim()
    .min(1, { error: `${nome} não pode ser vazia` });

const codigo = (nome: string) =>
  z
    .string({ error: `${nome} é obrigatória e não foi definida` })
    .trim()
    .regex(/^[1-9]\d*$/, { error: `${nome} deve ser um inteiro positivo` })
    .transform(Number)
    .refine(Number.isSafeInteger, { error: `${nome} excede o maior inteiro seguro` });

const inteiroOpcional = (nome: string, minimo: number, maximo: number, padrao: number) =>
  z
    .string()
    .trim()
    .optional()
    .transform((valor) => (valor === undefined || valor === '' ? String(padrao) : valor))
    .pipe(
      z
        .string()
        .regex(/^[1-9]\d*$/, { error: `${nome} deve ser um inteiro positivo` })
        .transform(Number)
        .refine((n) => n >= minimo, { error: `${nome} abaixo do mínimo de ${minimo}` })
        .refine((n) => n <= maximo, { error: `${nome} acima do máximo de ${maximo}` }),
    );

const MAX_USER_IDS = 10000;

const MSG_USER_IDS =
  'USER_IDS deve ser um array JSON não vazio de inteiros positivos, ex.: [10059,10060]';

const userIds = z
  .string({ error: 'USER_IDS é obrigatória e não foi definida' })
  .transform((bruto, ctx) => {
    try {
      return JSON.parse(bruto) as unknown;
    } catch {
      ctx.addIssue({ code: 'custom', message: MSG_USER_IDS });
      return z.NEVER;
    }
  })
  .pipe(
    z
      .array(z.number().int().positive().refine(Number.isSafeInteger, { error: MSG_USER_IDS }), {
        error: MSG_USER_IDS,
      })
      .nonempty({ error: MSG_USER_IDS })
      .max(MAX_USER_IDS, { error: `USER_IDS excede o limite de ${MAX_USER_IDS} IDs` })
      .refine((ids) => new Set(ids).size === ids.length, { error: 'USER_IDS com IDs duplicados' }),
  );

const dominioUrl = z
  .string({ error: 'DOMINIO_URL é obrigatória e não foi definida' })
  .trim()
  .refine(
    (v) => {
      try {
        const { protocol } = new URL(v);
        return protocol === 'http:' || protocol === 'https:';
      } catch {
        return false;
      }
    },
    { error: 'DOMINIO_URL deve ser uma URL http ou https válida' },
  )
  .refine(
    (v) => {
      try {
        const { username, password } = new URL(v);
        return username === '' && password === '';
      } catch {
        return true;
      }
    },
    { error: 'DOMINIO_URL não pode conter credenciais' },
  )
  .transform((v) => v.replace(/\/+$/, ''));

export const envSchema = z.object({
  USER_IDS: userIds,
  COD_DEPARTAMENTO: codigo('COD_DEPARTAMENTO'),
  COD_SETOR: codigo('COD_SETOR'),
  COD_GRUPO: codigo('COD_GRUPO'),
  TOKEN_ACESSO: textoObrigatorio('TOKEN_ACESSO'),
  X_AUTH_BRISANET: textoObrigatorio('X_AUTH_BRISANET'),
  DOMINIO_URL: dominioUrl,
  RITMO_MS: inteiroOpcional('RITMO_MS', 1000, 60000, 1000),
  HTTP_TIMEOUT_MS: inteiroOpcional('HTTP_TIMEOUT_MS', 1000, 300000, 30000),
});

export type Env = z.infer<typeof envSchema>;

/** Erro de validação que só carrega mensagens próprias, nunca valores recebidos. */
export class EnvInvalidoError extends Error {
  constructor(erro: z.ZodError) {
    super(formatarErrosEnv(erro));
    this.name = 'EnvInvalidoError';
  }
}

export function validarEnv(raw: Record<string, unknown>): Env {
  const resultado = envSchema.safeParse(raw);
  if (!resultado.success) {
    throw new EnvInvalidoError(resultado.error);
  }
  return resultado.data;
}

/** Uma linha por variável: `- NOME: motivo`. Usa só o path e a mensagem do schema. */
export function formatarErrosEnv(erro: z.ZodError): string {
  const porVariavel = new Map<string, string[]>();
  for (const issue of erro.issues) {
    const nome = String(issue.path[0] ?? 'ENV');
    porVariavel.set(nome, [...(porVariavel.get(nome) ?? []), issue.message]);
  }
  return [...porVariavel].map(([nome, motivos]) => `- ${nome}: ${motivos.join('; ')}`).join('\n');
}
