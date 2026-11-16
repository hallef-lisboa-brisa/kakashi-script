import { Relogio } from './relogio';
import { RitmoService } from './ritmo.service';
import { relogioReal } from './relogio';

class RelogioFalso implements Relogio {
  t = 0;
  esperas: number[] = [];
  agora(): number {
    return this.t;
  }
  async esperar(ms: number): Promise<void> {
    this.esperas.push(ms);
    this.t += ms;
  }
}

function criar(ritmo = 1000) {
  const relogio = new RelogioFalso();
  return { relogio, servico: new RitmoService({ RITMO_MS: ritmo }, relogio) };
}

describe('RitmoService', () => {
  it('primeira tarefa começa sem espera', async () => {
    const { servico, relogio } = criar();
    await expect(servico.executar(async () => 'ok')).resolves.toBe('ok');
    expect(relogio.esperas).toEqual([]);
  });

  it('duas tarefas imediatas: ≥ RITMO_MS entre os inícios', async () => {
    const { servico, relogio } = criar();
    const inicios: number[] = [];
    await servico.executar(async () => void inicios.push(relogio.t));
    await servico.executar(async () => void inicios.push(relogio.t));
    expect(inicios[1] - inicios[0]).toBeGreaterThanOrEqual(1000);
  });

  it('intervalo já decorrido: sem espera extra', async () => {
    const { servico, relogio } = criar();
    await servico.executar(async () => undefined);
    relogio.t += 1500;
    await servico.executar(async () => undefined);
    expect(relogio.esperas).toEqual([]);
  });

  it('RITMO_MS=2000 espaça os inícios em ≥ 2000 ms', async () => {
    const { servico, relogio } = criar(2000);
    const inicios: number[] = [];
    await servico.executar(async () => void inicios.push(relogio.t));
    await servico.executar(async () => void inicios.push(relogio.t));
    expect(inicios[1] - inicios[0]).toBeGreaterThanOrEqual(2000);
  });

  it('conta o tempo da própria tarefa dentro do intervalo entre inícios', async () => {
    const { servico, relogio } = criar();
    await servico.executar(async () => {
      relogio.t += 400;
    });
    await servico.executar(async () => undefined);
    expect(relogio.esperas).toEqual([600]);
  });

  it('solicitações simultâneas rodam uma de cada vez, em ordem, sem sobreposição', async () => {
    const { servico, relogio } = criar();
    const eventos: string[] = [];
    let emAndamento = 0;
    let maxConcorrencia = 0;
    const tarefa = (nome: string) => async () => {
      emAndamento++;
      maxConcorrencia = Math.max(maxConcorrencia, emAndamento);
      eventos.push(`${nome}@${relogio.t}`);
      await Promise.resolve();
      emAndamento--;
    };
    await Promise.all([
      servico.executar(tarefa('a')),
      servico.executar(tarefa('b')),
      servico.executar(tarefa('c')),
    ]);
    expect(eventos).toEqual(['a@0', 'b@1000', 'c@2000']);
    expect(maxConcorrencia).toBe(1);
  });

  it('tarefa que rejeita propaga o erro e não trava as seguintes', async () => {
    const { servico } = criar();
    const falha = servico.executar(async () => {
      throw new Error('boom');
    });
    const seguinte = servico.executar(async () => 'depois');
    await expect(falha).rejects.toThrow('boom');
    await expect(seguinte).resolves.toBe('depois');
  });

  it('relogio real: agora é número e esperar resolve', async () => {
    expect(typeof relogioReal.agora()).toBe('number');
    await expect(relogioReal.esperar(1)).resolves.toBeUndefined();
  });
});
