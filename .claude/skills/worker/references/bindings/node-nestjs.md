---
skill: worker
stack: node-nestjs
status: completo
origem:
  repo: nestjs/docs.nestjs.com
  commit: 3a03085f5192f132a4746033ae4b83010740cf04
  arquivos:
    - content/application-context.md
    - content/techniques/task-scheduling.md
    - content/techniques/configuration.md
mantenedor: time de arquitetura
---

# Binding node-nestjs — worker

> Instancia o contrato de `../../SKILL.md` em Node.js com NestJS. Regra que valha
> em qualquer stack pertence ao `SKILL.md`, não a este arquivo.
>
> **Documentação oficial:** Consulte sempre a documentação oficial atualizada via
> Context7 (`/websites/nestjs` ou `/nestjs/docs.nestjs.com`) ou em `https://docs.nestjs.com`.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Ponto de entrada do worker | `src/workers/{worker_name}/main.ts` |
| Serviço de processamento | `src/workers/{worker_name}/{worker_name}.service.ts` |
| Módulo do worker | `src/workers/{worker_name}/{worker_name}.module.ts` |
| Dockerfile | `dockerfiles/Dockerfile.worker` |
| Orquestração | `docker-compose.workers.yml` |

## Passo 1 — Criar a unidade de execução isolada do servidor HTTP

O worker inicializa uma aplicação NestJS autônoma sem servidor HTTP através de `NestFactory.createApplicationContext`:

```typescript
// src/workers/{worker_name}/main.ts
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { WorkerModule } from './worker.module.js';
import { ProcessarLoteService } from './processar-lote.service.js';

async function bootstrap() {
  const logger = new Logger('WorkerBootstrap');
  // Criação de contexto sem Express/Fastify HTTP
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: ['log', 'warn', 'error'],
  });
```

## Passo 2 — Carregar a configuração a partir do ambiente e falhar cedo

Validação estrita de variáveis de ambiente obrigatórias antes da execução:

```typescript
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    logger.error('DATABASE_URL obrigatória não definida no ambiente');
    process.exit(1);
  }
```

## Passo 3 — Inicializar dependências e garantir a liberação delas no encerramento

Liberação graciosa de todos os recursos (conexões com banco, pools) através do encerramento do contexto:

```typescript
  try {
    const processador = app.get(ProcessarLoteService);
    await processador.executar();
  } catch (error: unknown) {
    logger.error(`Falha crítica na execução do worker: ${(error as Error).message}`, (error as Error).stack);
    process.exitCode = 1;
  } finally {
    await app.close(); // Executa os hooks onModuleDestroy / onApplicationShutdown
  }
}

bootstrap();
```

## Passo 4 — Registrar o agendamento e a função de processamento

O serviço de processamento orquestra a tarefa, seja executada pontualmente ou agendada com `@nestjs/schedule`:

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class ProcessarLoteService {
  private readonly logger = new Logger(ProcessarLoteService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async executar(): Promise<void> {
    this.logger.log('Iniciando processamento do lote agendado');
    await this.processarItensPendentes();
  }
```

## Passo 5 — Implementar o processamento do lote com isolamento por item

Isolamento de falhas por item com bloco `try/catch` individual e contabilidade final:

```typescript
  async processarItensPendentes(): Promise<{ processados: number; falhas: number }> {
    const pendentes = await this.prisma.item.findMany({
      where: { processado: false },
      take: 100,
    });

    let processados = 0;
    let falhas = 0;

    for (const item of pendentes) {
      try {
        await this.processarItemIndividual(item);
        processados++;
      } catch (error: unknown) {
        falhas++;
        this.logger.error(
          `Falha ao processar item ID ${item.id}: ${(error as Error).message}`,
          (error as Error).stack,
        );
      }
    }

    this.logger.log(`Lote finalizado. Processados com sucesso: ${processados} | Falhas: ${falhas}`);
    return { processados, falhas };
  }

  private async processarItemIndividual(item: { id: string }): Promise<void> {
    await this.prisma.item.update({
      where: { id: item.id },
      data: { processado: true, processadoEm: new Date() },
    });
  }
```

## Passo 6 — Empacotar e registrar a execução na orquestração de deploy

Execução dedicada via Docker parametrizado pelo script de inicialização do worker:

```dockerfile
# dockerfiles/Dockerfile.worker
FROM node:20-alpine AS runner
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY dist/ ./dist

ENV NODE_ENV=production
CMD ["node", "dist/workers/sincronizacao/main.js"]
```

```yaml
# docker-compose.workers.yml
services:
  worker-sincronizacao:
    build:
      context: .
      dockerfile: dockerfiles/Dockerfile.worker
    environment:
      DATABASE_URL: postgres://user:pass@postgres:5432/db
    restart: unless-stopped
```

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Executar worker localmente | `npm run build && node dist/workers/{worker_name}/main.js` |
| Testes unitários do worker | `npm run test -- src/workers/` |
| Build do container do worker | `docker compose -f docker-compose.workers.yml build` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | Vitest ou Jest com `@nestjs/testing` |
| Local do arquivo | `src/workers/{worker_name}/processar-lote.service.spec.ts` |
| Dublê de banco e I/O | Mocks de PrismaService / repositório |
| Caminhos tristes obrigatórios | Falha individual em um item sem interromper o loop dos demais · contagem de falhas e sucessos reportada com precisão |

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { ProcessarLoteService } from './processar-lote.service.js';
import { PrismaService } from '../../database/prisma.service.js';

describe('ProcessarLoteService', () => {
  let service: ProcessarLoteService;
  const prismaMock = {
    item: {
      findMany: vi.fn(),
      update: vi.fn(),
    },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProcessarLoteService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = module.get<ProcessarLoteService>(ProcessarLoteService);
  });

  it('deve continuar o lote e isolar falhas quando um item individual falhar', async () => {
    prismaMock.item.findMany.mockResolvedValue([{ id: '1' }, { id: '2' }]);
    prismaMock.item.update
      .mockRejectedValueOnce(new Error('Falha no item 1'))
      .mockResolvedValueOnce({ id: '2', processado: true });

    const resultado = await service.processarItensPendentes();

    expect(resultado.processados).toBe(1);
    expect(resultado.falhas).toBe(1);
  });
});
```
