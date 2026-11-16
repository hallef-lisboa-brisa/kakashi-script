import { Injectable } from '@nestjs/common';
import { Destino } from '../entities/destino.entity';
import { Lotacao } from '../entities/lotacao.entity';
import { PassoPlanejado } from '../entities/passo-planejado.entity';
import { PassoRemanejamento } from '../entities/passo-remanejamento.enum';

/** Regra pura de ordem e de pulo dos passos (sem I/O). */
@Injectable()
export class PlanejarRemanejamentoDomainService {
  planejar(lotacao: Lotacao, destino: Destino): PassoPlanejado[] {
    const grupos = [...new Set(lotacao.gruposIds)];
    const setores = [...new Set(lotacao.setoresIds)];
    const passos: PassoPlanejado[] = [];

    for (const id of grupos) {
      if (id !== destino.grupoId)
        passos.push({ passo: PassoRemanejamento.REMOVER_GRUPO, alvoId: id });
    }
    for (const id of setores) {
      if (id !== destino.setorId)
        passos.push({ passo: PassoRemanejamento.REMOVER_SETOR, alvoId: id });
    }
    passos.push({ passo: PassoRemanejamento.TROCAR_DEPARTAMENTO, alvoId: destino.departamentoId });
    if (!setores.includes(destino.setorId)) {
      passos.push({ passo: PassoRemanejamento.INCLUIR_SETOR, alvoId: destino.setorId });
    }
    if (!grupos.includes(destino.grupoId)) {
      passos.push({ passo: PassoRemanejamento.INCLUIR_GRUPO, alvoId: destino.grupoId });
    }
    return passos;
  }
}
