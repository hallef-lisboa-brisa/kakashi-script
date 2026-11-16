import { Lotacao } from '../entities/lotacao.entity';

/** Contrato da API admin de gerência. Falhas chegam como `ErroGerencia` sanitizado. */
export abstract class GerenciaRepository {
  abstract buscarLotacao(userId: number): Promise<Lotacao>;
  abstract removerDeGrupo(userId: number, grupoId: number): Promise<void>;
  abstract removerDeSetor(userId: number, setorId: number): Promise<void>;
  abstract trocarDepartamento(userId: number, departamentoId: number): Promise<void>;
  abstract incluirEmSetor(userId: number, setorId: number): Promise<void>;
  abstract incluirEmGrupo(userId: number, grupoId: number): Promise<void>;
}
