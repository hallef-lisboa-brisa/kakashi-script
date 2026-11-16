import { LIMITE_MENSAGEM } from '../entities/limites';

/** Formas em que um segredo pode aparecer: literal, escapada em JSON e codificada em URL. */
function variantes(segredo: string): string[] {
  const formas = [segredo, JSON.stringify(segredo).slice(1, -1), encodeURIComponent(segredo)];
  // Mais longas primeiro, para não mascarar parcialmente uma forma que contém outra.
  return [...new Set(formas)].filter(Boolean).sort((a, b) => b.length - a.length);
}

/** Troca cada segredo (literal, escapado em JSON e URL-encoded) por `***` e trunca em 500 caracteres. Entrada não-string vira texto vazio. */
export function sanitizarErro(texto: unknown, segredos: readonly string[]): string {
  if (typeof texto !== 'string') return '';
  let saida = texto;
  for (const segredo of segredos) {
    if (!segredo) continue;
    for (const forma of variantes(segredo)) saida = saida.split(forma).join('***');
  }
  return saida.slice(0, LIMITE_MENSAGEM);
}
