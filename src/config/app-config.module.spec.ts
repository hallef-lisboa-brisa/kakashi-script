import { Test } from '@nestjs/testing';
import { Env } from './env.schema';

const CHAVES = [
  'USER_IDS',
  'COD_DEPARTAMENTO',
  'COD_SETOR',
  'COD_GRUPO',
  'TOKEN_ACESSO',
  'X_AUTH_BRISANET',
  'DOMINIO_URL',
  'RITMO_MS',
  'HTTP_TIMEOUT_MS',
];

// O ConfigModule.forRoot valida ao importar o módulo; por isso o import é tardio, após definir o env.
function carregarModulo(): typeof import('./app-config.module') & typeof import('./env.token') {
  let modulo!: typeof import('./app-config.module') & typeof import('./env.token');
  jest.isolateModules(() => {
    /* eslint-disable @typescript-eslint/no-require-imports */
    modulo = { ...require('./app-config.module'), ...require('./env.token') };
    /* eslint-enable @typescript-eslint/no-require-imports */
  });
  return modulo;
}

describe('AppConfigModule', () => {
  const original: Record<string, string | undefined> = {};

  beforeEach(() => {
    CHAVES.forEach((c) => {
      original[c] = process.env[c];
      delete process.env[c];
    });
  });
  afterEach(() => {
    CHAVES.forEach((c) => {
      if (original[c] === undefined) delete process.env[c];
      else process.env[c] = original[c];
    });
  });

  const valido = {
    USER_IDS: '[10059,10060]',
    COD_DEPARTAMENTO: '18',
    COD_SETOR: '5',
    COD_GRUPO: '7',
    TOKEN_ACESSO: 'sentinela-token',
    X_AUTH_BRISANET: 'sentinela-header',
    DOMINIO_URL: 'https://exemplo.interno/',
  };

  it('resolve ENV tipado a partir de um env válido', async () => {
    Object.assign(process.env, valido);
    const { AppConfigModule, ENV } = carregarModulo();
    const modulo = await Test.createTestingModule({ imports: [AppConfigModule] }).compile();
    const env = modulo.get<Env>(ENV);
    expect(env.USER_IDS).toEqual([10059, 10060]);
    expect(env.COD_DEPARTAMENTO).toBe(18);
    expect(env.DOMINIO_URL).toBe('https://exemplo.interno');
    expect(env.RITMO_MS).toBe(1000);
    expect(env.HTTP_TIMEOUT_MS).toBe(30000);
  });
});
