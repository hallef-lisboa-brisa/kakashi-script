import { Injectable, Logger } from '@nestjs/common';
import { GerenciaRepository } from '../contracts/gerencia.repository';
import { SnapshotRepository } from '../contracts/snapshot.repository';
import { Destino } from '../entities/destino.entity';
import { Lotacao } from '../entities/lotacao.entity';
import { PassoPlanejado } from '../entities/passo-planejado.entity';
import { PassoRemanejamento } from '../entities/passo-remanejamento.enum';
import { ResultadoFuncionario } from '../entities/resultado-funcionario.entity';
import { ErroGerencia } from '../errors/erro-gerencia.error';
import { LIMITE_MENSAGEM } from '../repositories/sanitizar-erro';
import { PlanejarRemanejamentoDomainService } from '../services/planejar-remanejamento.domain-service';

@Injectable()
export class RemanejarFuncionarioUseCase {
  private readonly logger = new Logger(RemanejarFuncionarioUseCase.name);

  constructor(
    private readonly gerencia: GerenciaRepository,
    private readonly snapshot: SnapshotRepository,
    private readonly planejador: PlanejarRemanejamentoDomainService,
  ) {}

  /** Nunca lança: qualquer falha vira um resultado `FALHA` com o passo em curso. */
  async executar(userId: number, destino: Destino): Promise<ResultadoFuncionario> {
    let passo: PassoRemanejamento = PassoRemanejamento.CONSULTA;
    let alvoId: number | null = null;
    try {
      const lotacao: Lotacao = await this.gerencia.buscarLotacao(userId);

      passo = PassoRemanejamento.SNAPSHOT;
      await this.snapshot.registrar(userId, lotacao);

      for (const planejado of this.planejador.planejar(lotacao, destino)) {
        passo = planejado.passo;
        alvoId = planejado.alvoId;
        await this.executarPasso(userId, planejado);
      }
      return {
        userId,
        status: 'REMANEJADO',
        passoFalha: null,
        alvoId: null,
        statusHttp: null,
        erro: null,
      };
    } catch (erro) {
      return this.falha(userId, passo, alvoId, erro);
    }
  }

  private executarPasso(userId: number, { passo, alvoId }: PassoPlanejado): Promise<void> {
    switch (passo) {
      case PassoRemanejamento.REMOVER_GRUPO:
        return this.gerencia.removerDeGrupo(userId, alvoId);
      case PassoRemanejamento.REMOVER_SETOR:
        return this.gerencia.removerDeSetor(userId, alvoId);
      case PassoRemanejamento.TROCAR_DEPARTAMENTO:
        return this.gerencia.trocarDepartamento(userId, alvoId);
      case PassoRemanejamento.INCLUIR_SETOR:
        return this.gerencia.incluirEmSetor(userId, alvoId);
      case PassoRemanejamento.INCLUIR_GRUPO:
        return this.gerencia.incluirEmGrupo(userId, alvoId);
    }
  }

  private falha(
    userId: number,
    passo: PassoRemanejamento,
    alvoId: number | null,
    erro: unknown,
  ): ResultadoFuncionario {
    // Só ErroGerencia (já sanitizado) tem a mensagem usada; outros erros viram texto genérico por nome.
    const statusHttp = erro instanceof ErroGerencia ? (erro.statusHttp ?? null) : null;
    const mensagem = (
      erro instanceof ErroGerencia
        ? erro.message
        : passo === PassoRemanejamento.SNAPSHOT && erro instanceof Error
          ? `falha ao gravar o snapshot (${(erro as NodeJS.ErrnoException).code ?? erro.name})`
          : `falha inesperada (${erro instanceof Error ? erro.name : 'erro'})`
    ).slice(0, LIMITE_MENSAGEM);
    this.logger.error(
      `user ${userId} · ${passo}${alvoId !== null ? ` alvo ${alvoId}` : ''} · HTTP ${statusHttp ?? '-'} · ${mensagem}`,
    );
    return { userId, status: 'FALHA', passoFalha: passo, alvoId, statusHttp, erro: mensagem };
  }
}
