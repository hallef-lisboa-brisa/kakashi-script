import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { RitmoModule } from '../shared/ritmo/ritmo.module';
import { GerenciaRepository } from './contracts/gerencia.repository';
import { SnapshotRepository } from './contracts/snapshot.repository';
import { ArquivoSnapshotRepository } from './repositories/arquivo-snapshot.repository';
import { HttpGerenciaRepository } from './repositories/http-gerencia.repository';
import { PlanejarRemanejamentoDomainService } from './services/planejar-remanejamento.domain-service';
import { RemanejarFuncionarioUseCase } from './use-cases/remanejar-funcionario.use-case';

@Module({
  imports: [HttpModule.register({}), RitmoModule],
  providers: [
    PlanejarRemanejamentoDomainService,
    { provide: GerenciaRepository, useClass: HttpGerenciaRepository },
    { provide: SnapshotRepository, useClass: ArquivoSnapshotRepository },
    RemanejarFuncionarioUseCase,
  ],
  exports: [RemanejarFuncionarioUseCase, SnapshotRepository],
})
export class RemanejamentoModule {}
