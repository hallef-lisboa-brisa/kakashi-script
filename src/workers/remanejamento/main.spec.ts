import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bootstrap } from './main';

const TOKEN = 'sentinela-token-AAAA1111';
const HEADER = 'sentinela-header-BBBB2222';

const valido: Record<string, string> = {
  USER_IDS: '[10059,10060]',
  COD_DEPARTAMENTO: '18',
  COD_SETOR: '5',
  COD_GRUPO: '7',
  TOKEN_ACESSO: TOKEN,
  X_AUTH_BRISANET: HEADER,
  DOMINIO_URL: 'https://exemplo.interno/',
};

describe('processo do worker (build real em diretório temporário)', () => {
  const raiz = join(__dirname, '..', '..', '..');
  let build: string;
  let cwd: string;

  beforeAll(() => {
    build = mkdtempSync(join(tmpdir(), 'kakashi-build-'));
    cwd = mkdtempSync(join(tmpdir(), 'kakashi-cwd-'));
    const r = spawnSync(
      process.execPath,
      [
        join(raiz, 'node_modules', 'typescript', 'bin', 'tsc'),
        '-p',
        join(raiz, 'tsconfig.build.json'),
        '--outDir',
        build,
        '--incremental',
        'false',
      ],
      { cwd: raiz, encoding: 'utf8' },
    );
    if (r.status !== 0) throw new Error('falha ao compilar para o teste de processo');
  }, 120_000);

  afterAll(() => {
    rmSync(build, { recursive: true, force: true });
    rmSync(cwd, { recursive: true, force: true });
  });

  const rodar = (env: Record<string, string>) =>
    spawnSync(process.execPath, [join(build, 'workers', 'remanejamento', 'main.js')], {
      cwd,
      encoding: 'utf8',
      env: { PATH: process.env.PATH ?? '', NODE_PATH: join(raiz, 'node_modules'), ...env },
    });

  it('env inválido: exit 1, cita a variável, sem segredos e sem output/', () => {
    const { COD_SETOR: _omitido, ...incompleto } = valido;
    void _omitido;
    const r = rodar(incompleto);
    expect(r.status).toBe(1);
    expect(r.stderr + r.stdout).toContain('COD_SETOR');
    expect(r.stderr + r.stdout).not.toContain(TOKEN);
    expect(r.stderr + r.stdout).not.toContain(HEADER);
    expect(existsSync(join(cwd, 'output'))).toBe(false);
  });

  it('env válido: exit 0, loga resumo sem segredos e sem output/', () => {
    const r = rodar(valido);
    expect(r.status).toBe(0);
    const saida = r.stderr + r.stdout;
    expect(saida).toContain('2 funcionário(s), destino depto 18 / setor 5 / grupo 7');
    expect(saida).not.toContain(TOKEN);
    expect(saida).not.toContain(HEADER);
    expect(existsSync(join(cwd, 'output'))).toBe(false);
  });

  it('lê o .env da pasta atual quando existir', () => {
    writeFileSync(
      join(cwd, '.env'),
      Object.entries(valido)
        .map(([k, v]) => `${k}=${v}`)
        .join('\n'),
    );
    try {
      expect(rodar({}).status).toBe(0);
    } finally {
      rmSync(join(cwd, '.env'));
    }
  });
});

describe('bootstrap (em processo)', () => {
  const original = { ...process.env };
  afterEach(() => {
    for (const k of Object.keys(valido)) delete process.env[k];
    Object.assign(process.env, original);
    jest.restoreAllMocks();
  });

  it('retorna 1 com env inválido', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
    for (const k of Object.keys(valido)) delete process.env[k];
    await expect(bootstrap()).resolves.toBe(1);
  });

  it('retorna 0 com env válido', async () => {
    jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    Object.assign(process.env, valido);
    await expect(bootstrap()).resolves.toBe(0);
  });
});
