import { Lotacao } from '../entities/lotacao.entity';

export abstract class SnapshotRepository {
  /** Registra a lotação anterior do funcionário; relança se a gravação falhar. */
  abstract registrar(userId: number, lotacao: Lotacao): Promise<void>;
}
