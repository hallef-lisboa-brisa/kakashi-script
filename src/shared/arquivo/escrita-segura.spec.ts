import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { escreverArquivoSeguro } from './escrita-segura';

const posix = process.platform !== 'win32';
const modo = (p: string) => statSync(p).mode & 0o777;

describe('escreverArquivoSeguro', () => {
  let base: string;
  let raiz: string;
  let dir: string;
  let arquivo: string;

  beforeEach(() => {
    base = mkdtempSync(join(tmpdir(), 'kakashi-seg-'));
    raiz = join(base, 'output');
    dir = join(raiz, 'snapshots');
    arquivo = join(dir, 'a.json');
  });
  afterEach(() => rmSync(base, { recursive: true, force: true }));

  it('escrita normal grava o conteúdo com 0600 e diretórios 0700', async () => {
    await escreverArquivoSeguro(raiz, dir, arquivo, 'x');
    expect(readFileSync(arquivo, 'utf8')).toBe('x');
    expect(existsSync(`${arquivo}.tmp`)).toBe(false);
    if (posix) {
      expect(modo(arquivo)).toBe(0o600);
      expect(modo(dir)).toBe(0o700);
    }
  });

  it('output/ raiz pré-existente 0755 vira 0700', async () => {
    mkdirSync(raiz, { mode: 0o755 });
    chmodSync(raiz, 0o755);
    await escreverArquivoSeguro(raiz, dir, arquivo, 'x');
    if (posix) expect(modo(raiz)).toBe(0o700);
  });

  it('symlink no diretório de saída raiz é recusado', async () => {
    const alvo = join(base, 'alvo');
    mkdirSync(alvo);
    symlinkSync(alvo, raiz);
    await expect(escreverArquivoSeguro(raiz, dir, arquivo, 'x')).rejects.toThrow(/symlink/);
    expect(existsSync(join(alvo, 'snapshots'))).toBe(false);
  });

  it('symlink no subdiretório é recusado', async () => {
    const alvo = join(base, 'alvo');
    mkdirSync(alvo);
    mkdirSync(raiz);
    symlinkSync(alvo, dir);
    await expect(escreverArquivoSeguro(raiz, dir, arquivo, 'x')).rejects.toThrow(/symlink/);
    expect(existsSync(join(alvo, 'a.json'))).toBe(false);
  });

  it('symlink no .tmp é recusado e o alvo fica intacto', async () => {
    mkdirSync(dir, { recursive: true });
    const alvo = join(base, 'alvo.txt');
    writeFileSync(alvo, 'original');
    symlinkSync(alvo, `${arquivo}.tmp`);
    await expect(escreverArquivoSeguro(raiz, dir, arquivo, 'x')).rejects.toThrow(/symlink/);
    expect(readFileSync(alvo, 'utf8')).toBe('original');
    expect(existsSync(arquivo)).toBe(false);
  });

  it('.tmp residual comum é removido e a escrita prossegue', async () => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${arquivo}.tmp`, 'lixo');
    await escreverArquivoSeguro(raiz, dir, arquivo, 'novo');
    expect(readFileSync(arquivo, 'utf8')).toBe('novo');
  });
});
