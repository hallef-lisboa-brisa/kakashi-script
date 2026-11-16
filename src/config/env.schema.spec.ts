import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { EnvInvalidoError, envSchema, formatarErrosEnv, validarEnv } from './env.schema';

const TOKEN = 'sentinela-token-AAAA1111';
const HEADER = 'sentinela-header-BBBB2222';

const valido = (): Record<string, string> => ({
  USER_IDS: '[10059,10060]',
  COD_DEPARTAMENTO: '18',
  COD_SETOR: '5',
  COD_GRUPO: '7',
  TOKEN_ACESSO: TOKEN,
  X_AUTH_BRISANET: HEADER,
  DOMINIO_URL: 'https://exemplo.interno/',
});

function mensagem(raw: Record<string, unknown>): string {
  try {
    validarEnv(raw);
  } catch (e) {
    expect(e).toBeInstanceOf(EnvInvalidoError);
    return (e as Error).message;
  }
  throw new Error('esperava falha de validação');
}

describe('validarEnv', () => {
  it('aceita configuração completa e aplica defaults e normalizações', () => {
    const env = validarEnv(valido());
    expect(env).toEqual({
      USER_IDS: [10059, 10060],
      COD_DEPARTAMENTO: 18,
      COD_SETOR: 5,
      COD_GRUPO: 7,
      TOKEN_ACESSO: TOKEN,
      X_AUTH_BRISANET: HEADER,
      DOMINIO_URL: 'https://exemplo.interno',
      RITMO_MS: 1000,
      HTTP_TIMEOUT_MS: 30000,
    });
  });

  it.each(Object.keys(valido()))('variável obrigatória ausente: %s', (nome) => {
    const raw = valido();
    delete raw[nome];
    expect(mensagem(raw)).toContain(`- ${nome}:`);
  });

  it('lista várias variáveis inválidas na mesma mensagem', () => {
    const raw = valido();
    delete raw.TOKEN_ACESSO;
    raw.DOMINIO_URL = '';
    const msg = mensagem(raw);
    expect(msg).toContain('- TOKEN_ACESSO:');
    expect(msg).toContain('- DOMINIO_URL:');
  });

  it.each(['[]', '10059,abc', '[10059,"x"]', '[0]', '[1.5]', '{"a":1}', ''])(
    'USER_IDS inválido: %j',
    (valor) => {
      expect(mensagem({ ...valido(), USER_IDS: valor })).toContain('- USER_IDS:');
    },
  );

  it('USER_IDS válido preserva a ordem', () => {
    expect(validarEnv({ ...valido(), USER_IDS: '[3,1,2]' }).USER_IDS).toEqual([3, 1, 2]);
  });

  it.each(['COD_DEPARTAMENTO', 'COD_SETOR', 'COD_GRUPO'])('%s não numérico', (nome) => {
    expect(mensagem({ ...valido(), [nome]: 'grupo-a' })).toContain(`- ${nome}:`);
  });

  it('código zero, negativo ou decimal é inválido', () => {
    expect(mensagem({ ...valido(), COD_SETOR: '0' })).toContain('- COD_SETOR:');
    expect(mensagem({ ...valido(), COD_SETOR: '-3' })).toContain('- COD_SETOR:');
    expect(mensagem({ ...valido(), COD_SETOR: '1.5' })).toContain('- COD_SETOR:');
  });

  it('DOMINIO_URL: remove barra final e rejeita não-URL e protocolo não http', () => {
    expect(validarEnv({ ...valido(), DOMINIO_URL: 'https://exemplo.interno/' }).DOMINIO_URL).toBe(
      'https://exemplo.interno',
    );
    expect(mensagem({ ...valido(), DOMINIO_URL: 'exemplo.interno' })).toContain('- DOMINIO_URL:');
    expect(mensagem({ ...valido(), DOMINIO_URL: 'ftp://exemplo.interno' })).toContain(
      '- DOMINIO_URL:',
    );
  });

  it('RITMO_MS abaixo do mínimo, não numérico; acima do mínimo é aceito', () => {
    expect(mensagem({ ...valido(), RITMO_MS: '500' })).toContain(
      'RITMO_MS abaixo do mínimo de 1000',
    );
    expect(mensagem({ ...valido(), RITMO_MS: 'x' })).toContain('- RITMO_MS:');
    expect(validarEnv({ ...valido(), RITMO_MS: '2000' }).RITMO_MS).toBe(2000);
  });

  it('HTTP_TIMEOUT_MS customizado e inválido', () => {
    expect(validarEnv({ ...valido(), HTTP_TIMEOUT_MS: '5000' }).HTTP_TIMEOUT_MS).toBe(5000);
    expect(mensagem({ ...valido(), HTTP_TIMEOUT_MS: '-1' })).toContain('- HTTP_TIMEOUT_MS:');
  });
});

describe('limites e regras adicionais', () => {
  it('rejeita RITMO_MS acima de 60000', () => {
    expect(validarEnv({ ...valido(), RITMO_MS: '60000' }).RITMO_MS).toBe(60000);
    expect(mensagem({ ...valido(), RITMO_MS: '60001' })).toBe(
      '- RITMO_MS: RITMO_MS acima do máximo de 60000',
    );
  });

  it('rejeita HTTP_TIMEOUT_MS fora da faixa 1000-300000', () => {
    expect(validarEnv({ ...valido(), HTTP_TIMEOUT_MS: '300000' }).HTTP_TIMEOUT_MS).toBe(300000);
    expect(mensagem({ ...valido(), HTTP_TIMEOUT_MS: '300001' })).toContain('acima do máximo');
    expect(mensagem({ ...valido(), HTTP_TIMEOUT_MS: '999' })).toContain('abaixo do mínimo');
  });

  it('rejeita USER_IDS com duplicados sem ecoar valores', () => {
    expect(mensagem({ ...valido(), USER_IDS: '[10059,10059]' })).toBe(
      '- USER_IDS: USER_IDS com IDs duplicados',
    );
  });

  it('rejeita USER_IDS com id acima de MAX_SAFE_INTEGER', () => {
    const msg = mensagem({ ...valido(), USER_IDS: '[9007199254740993]' });
    expect(msg).toContain('- USER_IDS:');
    expect(msg).not.toContain('9007199254740993');
  });

  it('rejeita código COD_* acima de MAX_SAFE_INTEGER', () => {
    const msg = mensagem({ ...valido(), COD_SETOR: '9007199254740993' });
    expect(msg).toContain('- COD_SETOR:');
    expect(msg).not.toContain('9007199254740993');
  });

  it('limita USER_IDS a 10000 itens', () => {
    const ids = (n: number) => JSON.stringify(Array.from({ length: n }, (_, i) => i + 1));
    expect(validarEnv({ ...valido(), USER_IDS: ids(10000) }).USER_IDS).toHaveLength(10000);
    expect(mensagem({ ...valido(), USER_IDS: ids(10001) })).toBe(
      '- USER_IDS: USER_IDS excede o limite de 10000 IDs',
    );
  });

  it('rejeita DOMINIO_URL com credenciais sem vazar usuário nem senha', () => {
    const msg = mensagem({ ...valido(), DOMINIO_URL: 'https://joao:S3nh4Secreta@exemplo.interno' });
    expect(msg).toBe('- DOMINIO_URL: DOMINIO_URL não pode conter credenciais');
    expect(msg).not.toContain('S3nh4Secreta');
    expect(msg).not.toContain('joao');
    expect(mensagem({ ...valido(), DOMINIO_URL: 'https://joao@exemplo.interno' })).toContain(
      'credenciais',
    );
  });

  it('continua aceitando http', () => {
    expect(validarEnv({ ...valido(), DOMINIO_URL: 'http://exemplo.interno' }).DOMINIO_URL).toBe(
      'http://exemplo.interno',
    );
  });
});

describe('redação de segredos', () => {
  it('não ecoa TOKEN_ACESSO nem X_AUTH_BRISANET quando outra variável é inválida', () => {
    const raw = { ...valido(), COD_SETOR: 'abc' };
    const msg = mensagem(raw);
    expect(msg).toContain('- COD_SETOR:');
    expect(msg).not.toContain(TOKEN);
    expect(msg).not.toContain(HEADER);
  });

  it('não ecoa valor inválido de outras variáveis', () => {
    const msg = mensagem({ ...valido(), COD_GRUPO: 'valor-estranho-xyz' });
    expect(msg).not.toContain('valor-estranho-xyz');
  });

  it('X_AUTH_BRISANET vazio cita só o nome e o motivo', () => {
    const msg = mensagem({ ...valido(), X_AUTH_BRISANET: '' });
    expect(msg).toBe('- X_AUTH_BRISANET: X_AUTH_BRISANET não pode ser vazia');
  });

  it('formatarErrosEnv agrega motivos da mesma variável', () => {
    const resultado = envSchema.safeParse({ ...valido(), RITMO_MS: '0', HTTP_TIMEOUT_MS: 'x' });
    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(formatarErrosEnv(resultado.error).split('\n')).toHaveLength(2);
    }
  });
});

describe('.env.example', () => {
  it('é aceito por validarEnv e lista as 9 variáveis', () => {
    const conteudo = readFileSync(join(__dirname, '..', '..', '.env.example'), 'utf8');
    const raw = parseEnv(conteudo);
    expect(Object.keys(raw)).toHaveLength(9);
    expect(() => validarEnv(raw)).not.toThrow();
  });
});
