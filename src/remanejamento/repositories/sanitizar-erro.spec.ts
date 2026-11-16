import { sanitizarErro } from './sanitizar-erro';

describe('sanitizarErro', () => {
  const segredos = ['tok-AAAA', 'hdr-BBBB'];

  it('substitui ambos os segredos, todas as ocorrências', () => {
    const r = sanitizarErro('x tok-AAAA y hdr-BBBB z tok-AAAA', segredos);
    expect(r).toBe('x *** y *** z ***');
  });

  it('trunca em 500 caracteres', () => {
    expect(sanitizarErro('a'.repeat(900), segredos)).toHaveLength(500);
  });

  it('segredo cortado pelo limite não vaza: substitui antes de truncar', () => {
    const r = sanitizarErro('a'.repeat(498) + 'tok-AAAA', segredos);
    expect(r).not.toContain('tok');
  });

  it('entrada não-string vira texto vazio', () => {
    expect(sanitizarErro({ a: 1 }, segredos)).toBe('');
    expect(sanitizarErro(undefined, segredos)).toBe('');
  });

  it('mascara forma escapada em JSON e URL-encoded de segredo com aspas, barra e espaço', () => {
    const seg = 'a"b\\c d';
    const json = JSON.stringify(seg).slice(1, -1);
    const url = encodeURIComponent(seg);
    const r = sanitizarErro(`L:${seg} J:${json} U:${url}`, [seg]);
    expect(r).toBe('L:*** J:*** U:***');
    expect(sanitizarErro(JSON.stringify({ x: seg }), [seg])).toBe('{"x":"***"}');
  });

  it('mascara forma escapada antes de truncar', () => {
    const seg = 'a"b c';
    const r = sanitizarErro('z'.repeat(497) + encodeURIComponent(seg), [seg]);
    expect(r).not.toContain('a%22');
  });

  it('ignora segredo vazio', () => {
    expect(sanitizarErro('abc', [''])).toBe('abc');
  });
});
