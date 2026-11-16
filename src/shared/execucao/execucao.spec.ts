import { gerarTimestamp } from './execucao';

describe('gerarTimestamp', () => {
  it('formata ISO sem milissegundos e com ":" trocado por "-"', () => {
    expect(gerarTimestamp(new Date('2026-11-16T14:30:00.123Z'))).toBe('2026-11-16T14-30-00');
  });
});
