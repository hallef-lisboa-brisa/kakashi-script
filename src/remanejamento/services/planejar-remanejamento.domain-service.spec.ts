import { PassoRemanejamento as P } from '../entities/passo-remanejamento.enum';
import { PlanejarRemanejamentoDomainService } from './planejar-remanejamento.domain-service';

describe('PlanejarRemanejamentoDomainService', () => {
  const svc = new PlanejarRemanejamentoDomainService();
  const destino = { departamentoId: 20, setorId: 5, grupoId: 7 };
  const lot = (setoresIds: number[], gruposIds: number[], departamentoId = 18) => ({
    departamentoId,
    setoresIds,
    gruposIds,
  });

  it('ordem completa: grupos, setores, departamento, setor, grupo', () => {
    expect(svc.planejar(lot([993], [599, 600]), destino)).toEqual([
      { passo: P.REMOVER_GRUPO, alvoId: 599 },
      { passo: P.REMOVER_GRUPO, alvoId: 600 },
      { passo: P.REMOVER_SETOR, alvoId: 993 },
      { passo: P.TROCAR_DEPARTAMENTO, alvoId: 20 },
      { passo: P.INCLUIR_SETOR, alvoId: 5 },
      { passo: P.INCLUIR_GRUPO, alvoId: 7 },
    ]);
  });

  it('sem grupos nem setores: só PUT e POSTs', () => {
    expect(svc.planejar(lot([], []), destino).map((p) => p.passo)).toEqual([
      P.TROCAR_DEPARTAMENTO,
      P.INCLUIR_SETOR,
      P.INCLUIR_GRUPO,
    ]);
  });

  it('já no setor de destino: remove só os outros e não reinclui', () => {
    const passos = svc.planejar(lot([5, 993], []), destino);
    expect(passos).toContainEqual({ passo: P.REMOVER_SETOR, alvoId: 993 });
    expect(passos).not.toContainEqual({ passo: P.REMOVER_SETOR, alvoId: 5 });
    expect(passos.some((p) => p.passo === P.INCLUIR_SETOR)).toBe(false);
  });

  it('já no grupo de destino: não remove nem reinclui', () => {
    const passos = svc.planejar(lot([], [7]), destino);
    expect(passos.some((p) => p.passo === P.REMOVER_GRUPO || p.passo === P.INCLUIR_GRUPO)).toBe(
      false,
    );
  });

  it('já no departamento de destino: PUT mantido', () => {
    expect(svc.planejar(lot([], [], 20), destino)).toContainEqual({
      passo: P.TROCAR_DEPARTAMENTO,
      alvoId: 20,
    });
  });

  it('IDs duplicados não geram DELETE repetido', () => {
    const passos = svc.planejar(lot([993, 993], [599, 599]), destino);
    expect(passos.filter((p) => p.passo === P.REMOVER_GRUPO)).toHaveLength(1);
    expect(passos.filter((p) => p.passo === P.REMOVER_SETOR)).toHaveLength(1);
  });
});
