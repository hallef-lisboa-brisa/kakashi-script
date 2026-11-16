import { chmod, lstat, mkdir, rename, rm, writeFile } from 'node:fs/promises';

/** Garante diretório real (não symlink) com modo 0700. */
async function prepararDiretorio(caminho: string): Promise<void> {
  await mkdir(caminho, { recursive: true, mode: 0o700 });
  const info = await lstat(caminho);
  if (info.isSymbolicLink() || !info.isDirectory()) {
    throw new Error('diretório de saída inválido (symlink ou não é diretório)');
  }
  // o diretório pode já existir com outro modo
  await chmod(caminho, 0o700);
}

async function gravarExclusivo(temporario: string, conteudo: string): Promise<void> {
  await writeFile(temporario, conteudo, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
}

/**
 * Escrita atômica endurecida: recusa symlink em `raiz` e `diretorio`, aplica 0700 nos dois,
 * grava o `.tmp` com flag exclusiva (0600) e faz rename. Um `.tmp` residual é removido
 * (uma tentativa) só se não for symlink.
 */
export async function escreverArquivoSeguro(
  raiz: string,
  diretorio: string,
  arquivo: string,
  conteudo: string,
): Promise<void> {
  const temporario = `${arquivo}.tmp`;
  try {
    await prepararDiretorio(raiz);
    await prepararDiretorio(diretorio);
    try {
      await gravarExclusivo(temporario, conteudo);
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== 'EEXIST') throw erro;
      const info = await lstat(temporario);
      if (info.isSymbolicLink())
        throw new Error('arquivo temporário é um symlink', { cause: erro });
      await rm(temporario, { force: true });
      await gravarExclusivo(temporario, conteudo);
    }
    await rename(temporario, arquivo);
  } catch (erro) {
    await removerTemporarioSeguro(temporario);
    throw erro;
  }
}

/** Remove o `.tmp` só quando é arquivo comum (nunca segue/remove symlink alheio). */
async function removerTemporarioSeguro(temporario: string): Promise<void> {
  try {
    const info = await lstat(temporario);
    if (!info.isSymbolicLink()) await rm(temporario, { force: true });
  } catch {
    /* inexistente */
  }
}
