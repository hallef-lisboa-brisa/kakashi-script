import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
  chmodSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Relatorio } from '../entities/resultado-lote.entity';
import { ArquivoRelatorioRepository } from './arquivo-relatorio.repository';

const TS = '2026-11-16T14-30-00';
const SEGREDO = 'sentinela-segredo-ZZZZ9999';

const relatorio: Relatorio = {
  execucao: {
    inicio: 'a',
    fim: 'b',
    ambiente: 'https://x',
    destino: { departamento_id: 1, setor_id: 2, grupo_id: 3 },
    total: 1,
    remanejados: 0,
    falhas: 1,
    nao_processados: 0,
    interrompida: false,
    arquivo_snapshot: null,
  },
  resultados: [
    {
      user_id: 1,
      status: 'FALHA',
      passo_falha: null,
      alvo_id: null,
      status_http: 500,
      erro: 'boom',
    },
  ],
};

describe('ArquivoRelatorioRepository', () => {
  let saida: string;
  let caminhoSnapshot: string | null;
  const criar = () =>
    new ArquivoRelatorioRepository(
      { timestamp: TS, diretorioSaida: saida },
      { registrar: jest.fn(), caminho: () => caminhoSnapshot },
    );
  const dir = () => join(saida, 'relatorios');

  beforeEach(() => {
    saida = mkdtempSync(join(tmpdir(), 'kakashi-rel-'));
    caminhoSnapshot = join(saida, 'snapshots', `snapshot-${TS}.json`);
  });
  afterEach(() => rmSync(saida, { recursive: true, force: true }));

  it('cria o diretório e grava com o nome-base do snapshot', async () => {
    expect(existsSync(dir())).toBe(false);
    const caminho = await criar().salvar(relatorio);
    expect(caminho).toBe(join(dir(), `relatorio-${TS}.json`));
    expect(JSON.parse(readFileSync(caminho, 'utf8'))).toEqual(relatorio);
    expect(readdirSync(dir())).toEqual([`relatorio-${TS}.json`]);
  });

  it('acompanha o sufixo -2 do snapshot', async () => {
    caminhoSnapshot = join(saida, 'snapshots', `snapshot-${TS}-2.json`);
    expect(await criar().salvar(relatorio)).toBe(join(dir(), `relatorio-${TS}-2.json`));
  });

  it('sem snapshot usa o timestamp da execução', async () => {
    caminhoSnapshot = null;
    expect(await criar().salvar(relatorio)).toBe(join(dir(), `relatorio-${TS}.json`));
  });

  const semModo = process.platform === 'win32' ? it.skip : it;
  semModo('arquivo 0600; diretório 0700 mesmo se já existia com 0755', async () => {
    mkdirSync(dir(), { recursive: true });
    chmodSync(dir(), 0o755);
    const caminho = await criar().salvar(relatorio);
    expect(statSync(caminho).mode & 0o777).toBe(0o600);
    expect(statSync(dir()).mode & 0o777).toBe(0o700);
  });

  it('não sobrescreve relatório existente (sufixo)', async () => {
    const primeiro = await criar().salvar(relatorio);
    const segundo = await criar().salvar({ ...relatorio, resultados: [] });
    expect(segundo).toBe(join(dir(), `relatorio-${TS}-2.json`));
    expect(JSON.parse(readFileSync(primeiro, 'utf8'))).toEqual(relatorio);
  });

  it('falha de escrita relança e não deixa .tmp', async () => {
    mkdirSync(dir(), { recursive: true });
    // .tmp ocupado por um diretório: writeFile falha
    mkdirSync(join(dir(), `relatorio-${TS}.json.tmp`));
    await expect(criar().salvar(relatorio)).rejects.toThrow();
    expect(existsSync(join(dir(), `relatorio-${TS}.json`))).toBe(false);
    rmSync(join(dir(), `relatorio-${TS}.json.tmp`), { recursive: true });
  });

  it('falha ao criar o diretório (caminho é um arquivo) relança', async () => {
    writeFileSync(dir(), 'x');
    await expect(criar().salvar(relatorio)).rejects.toThrow();
  });

  it('recusa symlink no diretório de relatórios', async () => {
    const alvo = mkdtempSync(join(tmpdir(), 'kakashi-alvo-'));
    symlinkSync(alvo, dir());
    await expect(criar().salvar(relatorio)).rejects.toThrow(/symlink/);
    expect(readdirSync(alvo)).toHaveLength(0);
    rmSync(alvo, { recursive: true, force: true });
  });

  it('conteúdo não contém segredos', async () => {
    const caminho = await criar().salvar(relatorio);
    expect(readFileSync(caminho, 'utf8')).not.toContain(SEGREDO);
  });
});
