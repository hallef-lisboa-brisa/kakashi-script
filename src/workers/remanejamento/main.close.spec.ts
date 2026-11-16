const SEGREDO = 'sentinela-segredo-CCCC3333';

describe('bootstrap: falha em app.close() após o lote', () => {
  const original = { ...process.env };
  let escrito: string[];

  beforeEach(() => {
    escrito = [];
    process.env.TOKEN = 'x';
    // resetModules recria o Logger: captura pela saída do processo
    for (const canal of [process.stdout, process.stderr]) {
      jest.spyOn(canal, 'write').mockImplementation((c) => {
        escrito.push(String(c));
        return true;
      });
    }
  });
  afterEach(() => {
    process.env = { ...original };
    jest.restoreAllMocks();
    jest.dontMock('../../config/env.schema');
    jest.dontMock('@nestjs/core');
    jest.dontMock('./remanejamento-worker.module');
    jest.dontMock('../../lote/use-cases/executar-lote.use-case');
    jest.resetModules();
  });

  async function executarComExitDoLote(exitCode: number): Promise<number> {
    jest.resetModules();
    jest.doMock('../../config/env.schema', () => ({
      EnvInvalidoError: class extends Error {},
      validarEnv: () => ({ USER_IDS: [1], COD_DEPARTAMENTO: 1, COD_SETOR: 2, COD_GRUPO: 3 }),
    }));
    jest.doMock('./remanejamento-worker.module', () => ({ RemanejamentoWorkerModule: class {} }));
    jest.doMock('../../lote/use-cases/executar-lote.use-case', () => ({
      ExecutarLoteUseCase: class {},
    }));
    jest.doMock('@nestjs/core', () => ({
      NestFactory: {
        createApplicationContext: () =>
          Promise.resolve({
            get: () => ({ executar: () => Promise.resolve({ exitCode }) }),
            close: () => Promise.reject(new RangeError(`falha com ${SEGREDO}`)),
          }),
      },
    }));
    const { bootstrap } = await import('./main');
    return bootstrap();
  }

  it('close lança após lote 0 -> exit 2, log sem segredo', async () => {
    await expect(executarComExitDoLote(0)).resolves.toBe(2);
    const log = escrito.join('\n');
    expect(log).toContain('após o lote');
    expect(log).toContain('RangeError');
    expect(log).not.toContain(SEGREDO);
  });

  it('close lança após lote 2 -> exit 2', async () => {
    await expect(executarComExitDoLote(2)).resolves.toBe(2);
  });
});
