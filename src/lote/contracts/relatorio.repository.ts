import { Relatorio } from '../entities/resultado-lote.entity';

export abstract class RelatorioRepository {
  /** Grava o relatório da execução e devolve o caminho; relança se a gravação falhar. */
  abstract salvar(relatorio: Relatorio): Promise<string>;
}
