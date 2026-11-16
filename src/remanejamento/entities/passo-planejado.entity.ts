import { PassoRemanejamento } from './passo-remanejamento.enum';

/** Passo de alteração planejado; `alvoId` é o grupo, o setor ou o departamento. */
export interface PassoPlanejado {
  passo: Exclude<PassoRemanejamento, PassoRemanejamento.CONSULTA | PassoRemanejamento.SNAPSHOT>;
  alvoId: number;
}
