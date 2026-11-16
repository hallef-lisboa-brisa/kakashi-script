import {
  chmodSync,
  symlinkSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ArquivoSnapshotRepository } from './arquivo-snapshot.repository';

const falhaRename = { ativa: false };
jest.mock('node:fs/promises', () => {
  const real = jest.requireActual<typeof import('node:fs/promises')>('node:fs/promises');
  return {
    ...real,
    rename: (...args: Parameters<typeof real.rename>) => {
      if (falhaRename.ativa) {
        falhaRename.ativa = false;
        return Promise.reject(new Error('rename falhou'));
      }
      return real.rename(...args);
    },
  };
});

describe('ArquivoSnapshotRepository', () => {
  let saida: string;
  const TS = '2026-11-16T14-30-00';
  const criar = (timestamp = TS) =>
    new ArquivoSnapshotRepository({ timestamp, diretorioSaida: saida });
  const arquivo = (nome = `snapshot-${TS}.json`) => join(saida, 'snapshots', nome);
  const ler = (nome?: string) => JSON.parse(readFileSync(arquivo(nome), 'utf8'));

  beforeEach(() => {
    saida = mkdtempSync(join(tmpdir(), 'kakashi-snap-'));
  });
  afterEach(() => {
    chmodSync(saida, 0o755);
    rmSync(saida, { recursive: true, force: true });
  });

  it('cria output/snapshots e o arquivo com o nome do timestamp', async () => {
    expect(existsSync(join(saida, 'snapshots'))).toBe(false);
    await criar().registrar(10059, {
      departamentoId: 18,
      setoresIds: [993],
      gruposIds: [599, 600],
    });
    expect(ler()).toEqual({
      '10059': { departamento_id: 18, setores_ids: [993], grupos_ids: [599, 600] },
    });
  });

  it('dois funcionários no mesmo arquivo; sempre JSON válido; sem .tmp sobrando', async () => {
    const repo = criar();
    await repo.registrar(10059, { departamentoId: 1, setoresIds: [], gruposIds: [] });
    expect(Object.keys(ler())).toEqual(['10059']);
    await repo.registrar(10060, { departamentoId: 2, setoresIds: [3], gruposIds: [] });
    expect(Object.keys(ler())).toEqual(['10059', '10060']);
    expect(ler()['10059']).toEqual({ departamento_id: 1, setores_ids: [], grupos_ids: [] });
    expect(readdirSync(join(saida, 'snapshots'))).toEqual([`snapshot-${TS}.json`]);
  });

  it('conteúdo só com departamento_id, setores_ids e grupos_ids', async () => {
    await criar().registrar(1, { departamentoId: 1, setoresIds: [], gruposIds: [] });
    expect(Object.keys(ler()['1']).sort()).toEqual([
      'departamento_id',
      'grupos_ids',
      'setores_ids',
    ]);
  });

  it('execução distinta não sobrescreve arquivo existente (mesmo timestamp ganha sufixo -2)', async () => {
    await criar().registrar(1, { departamentoId: 1, setoresIds: [], gruposIds: [] });
    const segunda = criar();
    await segunda.registrar(2, { departamentoId: 9, setoresIds: [], gruposIds: [] });
    expect(Object.keys(ler())).toEqual(['1']);
    expect(Object.keys(ler(`snapshot-${TS}-2.json`))).toEqual(['2']);
    await criar('2026-11-16T15-00-00').registrar(3, {
      departamentoId: 1,
      setoresIds: [],
      gruposIds: [],
    });
    expect(Object.keys(ler())).toEqual(['1']);
  });

  const semRoot = process.getuid?.() === 0 ? it.skip : it;
  semRoot(
    'falha de escrita relança, preserva o arquivo anterior e faz rollback em memória',
    async () => {
      const repo = criar();
      await repo.registrar(1, { departamentoId: 1, setoresIds: [], gruposIds: [] });
      const antes = readFileSync(arquivo(), 'utf8');
      // o repositório reaplica 0o700 no diretório, então a falha vem de um .tmp que é diretório
      mkdirSync(`${arquivo()}.tmp`);
      await expect(
        repo.registrar(2, { departamentoId: 2, setoresIds: [], gruposIds: [] }),
      ).rejects.toThrow();
      rmSync(`${arquivo()}.tmp`, { recursive: true });
      expect(readFileSync(arquivo(), 'utf8')).toBe(antes);
      await repo.registrar(3, { departamentoId: 3, setoresIds: [], gruposIds: [] });
      expect(Object.keys(ler())).toEqual(['1', '3']);
    },
  );

  const semModo = process.platform === 'win32' ? it.skip : it;
  semModo('arquivo final 0o600 e diretório snapshots 0o700', async () => {
    await criar().registrar(1, { departamentoId: 1, setoresIds: [], gruposIds: [] });
    expect(statSync(arquivo()).mode & 0o777).toBe(0o600);
    expect(statSync(join(saida, 'snapshots')).mode & 0o777).toBe(0o700);
  });

  it('falha de rename: .tmp não sobra, erro original relançado, arquivo anterior íntegro e memória revertida', async () => {
    const repo = criar();
    await repo.registrar(1, { departamentoId: 1, setoresIds: [], gruposIds: [] });
    const antes = readFileSync(arquivo(), 'utf8');
    falhaRename.ativa = true;
    await expect(
      repo.registrar(2, { departamentoId: 2, setoresIds: [], gruposIds: [] }),
    ).rejects.toThrow('rename falhou');
    expect(readdirSync(join(saida, 'snapshots'))).toEqual([`snapshot-${TS}.json`]);
    expect(readFileSync(arquivo(), 'utf8')).toBe(antes);
    expect(Object.keys(ler())).toEqual(['1']);
    await repo.registrar(3, { departamentoId: 3, setoresIds: [], gruposIds: [] });
    expect(Object.keys(ler())).toEqual(['1', '3']);
  });

  it('recusa symlink no diretório de snapshots', async () => {
    const alvo = mkdtempSync(join(tmpdir(), 'kakashi-alvo-'));
    symlinkSync(alvo, join(saida, 'snapshots'));
    await expect(
      criar().registrar(1, { departamentoId: 1, setoresIds: [2], gruposIds: [3] }),
    ).rejects.toThrow(/symlink/);
    expect(readdirSync(alvo)).toHaveLength(0);
    rmSync(alvo, { recursive: true, force: true });
  });

  it('falha ao criar diretório (caminho é um arquivo) relança', async () => {
    writeFileSync(join(saida, 'snapshots'), 'x');
    await expect(
      criar().registrar(1, { departamentoId: 1, setoresIds: [], gruposIds: [] }),
    ).rejects.toThrow();
  });

  semModo('diretório pré-existente com 0o755 passa a 0o700 após registrar', async () => {
    mkdirSync(join(saida, 'snapshots'), { mode: 0o755 });
    chmodSync(join(saida, 'snapshots'), 0o755);
    await criar().registrar(1, { departamentoId: 1, setoresIds: [], gruposIds: [] });
    expect(statSync(join(saida, 'snapshots')).mode & 0o777).toBe(0o700);
  });

  it('caminho(): null antes de gravar, nome efetivo depois (inclusive sufixo -2)', async () => {
    const primeira = criar();
    expect(primeira.caminho()).toBeNull();
    await primeira.registrar(1, { departamentoId: 1, setoresIds: [], gruposIds: [] });
    expect(primeira.caminho()).toBe(arquivo());
    const segunda = criar();
    await segunda.registrar(2, { departamentoId: 1, setoresIds: [], gruposIds: [] });
    expect(segunda.caminho()).toBe(arquivo(`snapshot-${TS}-2.json`));
  });
});
