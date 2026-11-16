import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer, IncomingMessage, Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bootstrap } from './main';

const TOKEN = 'sentinela-token-AAAA1111';
const HEADER = 'sentinela-header-BBBB2222';

/**
 * Servidor local (127.0.0.1, porta efêmera) que imita a API de gerência. Cada funcionário já
 * está no setor 5 e grupo 7 de destino, então o remanejamento é GET + PUT (2 requisições, 2 s
 * com RITMO_MS=1000). `falharPutDe` faz o PUT desse ID responder 500 com o cookie ecoado no corpo.
 */
function servidorFalso() {
  const recebidas: Array<{ metodo: string; url: string; cookie?: string; auth?: string }> = [];
  const estado = { falharPutDe: null as number | null };
  const server: Server = createServer((req: IncomingMessage, res) => {
    recebidas.push({
      metodo: req.method ?? '',
      url: req.url ?? '',
      cookie: req.headers.cookie,
      auth: req.headers['x-auth-brisanet'] as string | undefined,
    });
    req.resume();
    req.on('end', () => {
      const url = req.url ?? '';
      res.setHeader('Content-Type', 'application/json');
      if (req.method === 'GET') {
        res.end(
          JSON.stringify({
            departamento_id: 18,
            setores: [{ setor_id: 5 }],
            grupos: [{ grupo_id: 7 }],
          }),
        );
        return;
      }
      const alvo = estado.falharPutDe;
      if (req.method === 'PUT' && alvo !== null && url.includes(`/funcionario/${alvo}/`)) {
        res.statusCode = 500;
        res.end(JSON.stringify({ erro: 'falha', cookie: req.headers.cookie }));
        return;
      }
      res.end('{}');
    });
  });
  const iniciar = () =>
    new Promise<string>((resolve) =>
      server.listen(0, '127.0.0.1', () => {
        const porta = (server.address() as { port: number }).port;
        resolve(`http://127.0.0.1:${porta}`);
      }),
    );
  const parar = () => new Promise<void>((resolve) => server.close(() => resolve()));
  return { recebidas, estado, iniciar, parar };
}

const envBase = (url: string, ids = '[10059,10060]'): Record<string, string> => ({
  USER_IDS: ids,
  COD_DEPARTAMENTO: '20',
  COD_SETOR: '5',
  COD_GRUPO: '7',
  TOKEN_ACESSO: TOKEN,
  X_AUTH_BRISANET: HEADER,
  DOMINIO_URL: url,
  RITMO_MS: '1000',
});

describe('processo do worker (build real em diretório temporário)', () => {
  const raiz = join(__dirname, '..', '..', '..');
  let build: string;
  let cwd: string;
  let falso: ReturnType<typeof servidorFalso>;
  let url: string;
  let saidaRepoAntes: string[] | null;

  const listarSaidaRepo = () =>
    existsSync(join(raiz, 'output'))
      ? readdirSync(join(raiz, 'output'), { recursive: true }).map(String)
      : null;

  beforeAll(async () => {
    saidaRepoAntes = listarSaidaRepo();
    build = mkdtempSync(join(tmpdir(), 'kakashi-build-'));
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
    falso = servidorFalso();
    url = await falso.iniciar();
  }, 120_000);

  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), 'kakashi-cwd-'));
    falso.recebidas.length = 0;
    falso.estado.falharPutDe = null;
  });
  afterEach(() => rmSync(cwd, { recursive: true, force: true }));

  afterAll(async () => {
    await falso.parar();
    rmSync(build, { recursive: true, force: true });
    // nenhum arquivo foi criado no repositório
    expect(listarSaidaRepo()).toEqual(saidaRepoAntes);
  });

  // Assíncrono de propósito: spawnSync bloquearia o event loop e o servidor local não responderia.
  const rodar = (env: Record<string, string>) =>
    new Promise<{ status: number | null; saida: string }>((resolve, reject) => {
      const filho = spawn(process.execPath, [join(build, 'workers', 'remanejamento', 'main.js')], {
        cwd,
        env: { PATH: process.env.PATH ?? '', NODE_PATH: join(raiz, 'node_modules'), ...env },
      });
      let saida = '';
      filho.stdout.on('data', (d: Buffer) => (saida += d.toString()));
      filho.stderr.on('data', (d: Buffer) => (saida += d.toString()));
      filho.on('error', reject);
      filho.on('close', (status) => resolve({ status, saida }));
    });

  const lerRelatorio = () => {
    const dir = join(cwd, 'output', 'relatorios');
    const [arq] = readdirSync(dir);
    return { arq, bruto: readFileSync(join(dir, arq), 'utf8') };
  };

  it('env inválido: exit 1, cita a variável, sem segredos e sem output/', async () => {
    const { COD_SETOR: _omitido, ...incompleto } = envBase(url);
    void _omitido;
    const r = await rodar(incompleto);
    expect(r.status).toBe(1);
    expect(r.saida).toContain('COD_SETOR');
    expect(r.saida).not.toContain(TOKEN);
    expect(r.saida).not.toContain(HEADER);
    expect(existsSync(join(cwd, 'output'))).toBe(false);
    expect(falso.recebidas).toHaveLength(0);
  });

  it('lote de 2 IDs com sucesso: exit 0, snapshot e relatório com o mesmo nome-base e 0600', async () => {
    const r = await rodar(envBase(url));
    expect(r.status).toBe(0);
    expect(r.saida).toMatch(/\[2\/2\] user 10060 → REMANEJADO/);
    expect(r.saida).not.toContain(TOKEN);
    expect(r.saida).not.toContain(HEADER);
    const [snap] = readdirSync(join(cwd, 'output', 'snapshots'));
    const { arq, bruto } = lerRelatorio();
    expect(snap.replace(/^snapshot-/, '')).toBe(arq.replace(/^relatorio-/, ''));
    for (const f of [join('snapshots', snap), join('relatorios', arq)]) {
      expect(statSync(join(cwd, 'output', f)).mode & 0o777).toBe(0o600);
    }
    const rel = JSON.parse(bruto);
    expect(rel.execucao).toMatchObject({
      total: 2,
      remanejados: 2,
      falhas: 0,
      interrompida: false,
      ambiente: url,
    });
    expect(bruto).not.toContain(TOKEN);
    expect(bruto).not.toContain(HEADER);
    // o servidor recebeu as credenciais (nas requisições) que não vazaram para a saída
    expect(falso.recebidas.length).toBeGreaterThan(0);
    for (const q of falso.recebidas) {
      expect(q.cookie).toContain(TOKEN);
      expect(q.auth).toBe(HEADER);
    }
  }, 25_000); // medido ~5 s (4 requisições a 1 s de ritmo + build já feito); folga para CI lento

  it('500 no PUT de um ID: exit 2 e relatório com FALHA/TROCAR_DEPARTAMENTO, sem segredos', async () => {
    falso.estado.falharPutDe = 10060;
    const r = await rodar(envBase(url));
    expect(r.status).toBe(2);
    expect(r.saida).toContain('10060 · TROCAR_DEPARTAMENTO · alvo 20 · HTTP 500');
    expect(r.saida).not.toContain(TOKEN);
    expect(r.saida).not.toContain(HEADER);
    const { bruto } = lerRelatorio();
    expect(bruto).not.toContain(TOKEN); // o corpo do 500 ecoava o cookie: foi mascarado
    const item = JSON.parse(bruto).resultados.find((i: { user_id: number }) => i.user_id === 10060);
    expect(item).toMatchObject({
      status: 'FALHA',
      passo_falha: 'TROCAR_DEPARTAMENTO',
      alvo_id: 20,
      status_http: 500,
    });
  }, 25_000); // medido ~5 s

  it('lê o .env da pasta atual quando existir', async () => {
    writeFileSync(
      join(cwd, '.env'),
      Object.entries(envBase(url, '[10059]'))
        .map(([k, v]) => `${k}=${v}`)
        .join('\n'),
    );
    const r = await rodar({});
    expect(r.status).toBe(0);
    expect(existsSync(join(cwd, 'output', 'relatorios'))).toBe(true);
  }, 20_000); // medido ~3 s
});

describe('bootstrap (em processo)', () => {
  const original = { ...process.env };
  const cwdOriginal = process.cwd();
  let temp: string;
  let falso: ReturnType<typeof servidorFalso>;

  beforeEach(() => {
    temp = mkdtempSync(join(tmpdir(), 'kakashi-inproc-'));
    process.chdir(temp);
    jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(async () => {
    for (const k of Object.keys(envBase(''))) delete process.env[k];
    Object.assign(process.env, original);
    jest.restoreAllMocks();
    jest.dontMock('./remanejamento-worker.module');
    process.chdir(cwdOriginal);
    rmSync(temp, { recursive: true, force: true });
    if (falso) await falso.parar();
  });

  it('retorna 1 com env inválido, sem criar output/', async () => {
    for (const k of Object.keys(envBase(''))) delete process.env[k];
    await expect(bootstrap()).resolves.toBe(1);
    expect(existsSync(join(temp, 'output'))).toBe(false);
  });

  it('retorna 1 quando a validação lança erro inesperado', async () => {
    jest.resetModules();
    jest.doMock('../../config/env.schema', () => ({
      EnvInvalidoError: class extends Error {},
      validarEnv: () => {
        throw new TypeError('inesperado');
      },
    }));
    const { bootstrap: isolado } = await import('./main');
    await expect(isolado()).resolves.toBe(1);
    jest.dontMock('../../config/env.schema');
    jest.resetModules();
  });

  it('retorna 1 quando o contexto não pode ser criado (log só com o nome do erro)', async () => {
    jest.resetModules();
    jest.doMock('./remanejamento-worker.module', () => {
      throw new RangeError(`falha com ${TOKEN}`);
    });
    const { bootstrap: isolado } = await import('./main');
    Object.assign(process.env, envBase('http://127.0.0.1:1'));
    const escrito: string[] = [];
    for (const canal of [process.stdout, process.stderr]) {
      jest.spyOn(canal, 'write').mockImplementation((c) => {
        escrito.push(String(c));
        return true;
      });
    }
    await expect(isolado()).resolves.toBe(1);
    expect(escrito.join('')).toContain('RangeError');
    expect(escrito.join('')).not.toContain(TOKEN);
    expect(existsSync(join(temp, 'output'))).toBe(false);
    jest.resetModules();
  });

  it('retorna 0 com um lote de 1 ID bem-sucedido', async () => {
    falso = servidorFalso();
    Object.assign(process.env, envBase(await falso.iniciar(), '[10059]'));
    await expect(bootstrap()).resolves.toBe(0);
    expect(readdirSync(join(temp, 'output', 'relatorios'))).toHaveLength(1);
    expect(process.listenerCount('SIGINT')).toBe(0);
  }, 15_000); // medido ~3 s (2 requisições a 1 s de ritmo)
});
