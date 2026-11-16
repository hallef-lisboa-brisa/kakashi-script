import { PassoRemanejamento } from './passo-remanejamento.enum';

export interface ResultadoFuncionario {
  userId: number;
  status: 'REMANEJADO' | 'FALHA';
  passoFalha: PassoRemanejamento | null;
  alvoId: number | null;
  statusHttp: number | null;
  erro: string | null;
}
