import { Logger } from '@nestjs/common';
import { SinalProcesso } from './sinal-processo';

describe('SinalProcesso', () => {
  let sinal: SinalProcesso;
  let sair: jest.SpyInstance;
  const antes = {
    SIGINT: process.listenerCount('SIGINT'),
    SIGTERM: process.listenerCount('SIGTERM'),
  };

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    sair = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    sinal = new SinalProcesso();
    sinal.onModuleInit();
  });
  afterEach(() => {
    sinal.onModuleDestroy();
    jest.restoreAllMocks();
  });

  it('começa não solicitada', () => {
    expect(sinal.solicitada).toBe(false);
  });

  it('SIGINT liga a flag e não sai', () => {
    process.emit('SIGINT');
    expect(sinal.solicitada).toBe(true);
    expect(sair).not.toHaveBeenCalled();
  });

  it('SIGTERM liga a flag e não sai', () => {
    process.emit('SIGTERM');
    expect(sinal.solicitada).toBe(true);
    expect(sair).not.toHaveBeenCalled();
  });

  it('segundo SIGTERM força exit 143', () => {
    process.emit('SIGTERM');
    process.emit('SIGTERM');
    expect(sair).toHaveBeenCalledWith(143);
  });

  it('SIGINT seguido de SIGTERM força exit 143', () => {
    process.emit('SIGINT');
    process.emit('SIGTERM');
    expect(sair).toHaveBeenCalledWith(143);
  });

  it('segundo SIGINT força exit 130', () => {
    process.emit('SIGINT');
    process.emit('SIGINT');
    expect(sair).toHaveBeenCalledWith(130);
  });

  it('destroy remove os listeners', () => {
    sinal.onModuleDestroy();
    expect(process.listenerCount('SIGINT')).toBe(antes.SIGINT);
    expect(process.listenerCount('SIGTERM')).toBe(antes.SIGTERM);
  });
});
