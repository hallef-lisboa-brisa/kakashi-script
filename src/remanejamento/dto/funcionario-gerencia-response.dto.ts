import { z } from 'zod';

const idPositivoSeguro = z
  .number()
  .int()
  .positive()
  .refine((n) => Number.isSafeInteger(n));

/** Forma esperada do GET /funcionario/:id; campos extras são permitidos. */
export const funcionarioGerenciaResponseSchema = z.object({
  departamento_id: idPositivoSeguro,
  setores: z.array(z.object({ setor_id: idPositivoSeguro })),
  grupos: z.array(z.object({ grupo_id: idPositivoSeguro })),
});

export type FuncionarioGerenciaResponse = z.infer<typeof funcionarioGerenciaResponseSchema>;
