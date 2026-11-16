---
skill: domain-service
stack: node-nestjs
status: completo
origem:
  repo: nestjs/docs.nestjs.com
  commit: 3a03085f5192f132a4746033ae4b83010740cf04
  arquivos:
    - content/providers.md
    - content/fundamentals/dependency-injection.md
mantenedor: time de arquitetura
---

# Binding node-nestjs — domain-service

> Instancia o contrato de `../../SKILL.md` em Node.js com NestJS. Regra que valha
> em qualquer stack pertence ao `SKILL.md`, não a este arquivo.
>
> **Documentação oficial:** Consulte sempre a documentação oficial atualizada via
> Context7 (`/websites/nestjs` ou `/nestjs/docs.nestjs.com`) ou em `https://docs.nestjs.com`.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Serviço de domínio | `src/{module}/services/{action}-{module}.domain-service.ts` |
| Contratos injetados | `src/{module}/contracts/{module}.repository.ts` |
| Entidades envolvidas | `src/{module}/entities/{module}.entity.ts` |
| Módulo | `src/{module}/{module}.module.ts` |

## Passo 1 — Confirmar que o contrato já existe e que a regra justifica a camada

O serviço de domínio é utilizado quando a regra de negócio não pertence a uma única entidade e opera pura sem acoplamento a frameworks de I/O ou HTTP:

```typescript
// Contrato pré-existente
import { CostumerRepository } from '../contracts/costumer.repository.js';
import { Costumer } from '../entities/costumer.entity.js';
```

## Passo 2 — Declarar o serviço com a dependência do contrato como campo

O serviço é um `@Injectable()` que recebe o contrato abstrato via construtor:

```typescript
import { Injectable } from '@nestjs/common';
import { CostumerRepository } from '../contracts/costumer.repository.js';

@Injectable()
export class ValidarElegibilidadeCostumerService {
  constructor(private readonly costumerRepository: CostumerRepository) {}
```

## Passo 3 — Expor o construtor que recebe o contrato e devolve o contrato

O NestJS instancia o serviço através da injeção de dependência declarada no módulo:

```typescript
// src/{module}/{module}.module.ts
import { Module } from '@nestjs/common';
import { ValidarElegibilidadeCostumerService } from './services/validar-elegibilidade-costumer.domain-service.js';
import { CostumerRepository } from './contracts/costumer.repository.js';
import { PrismaCostumerRepository } from './repositories/prisma-costumer.repository.js';

@Module({
  providers: [
    ValidarElegibilidadeCostumerService,
    {
      provide: CostumerRepository,
      useClass: PrismaCostumerRepository,
    },
  ],
  exports: [ValidarElegibilidadeCostumerService],
})
export class CostumerModule {}
```

## Passo 4 — Implementar cada método: regra pura primeiro, delegação depois

Execução de regras de cálculo ou validação de regras de negócio antes de interagir com o contrato:

```typescript
  async avaliarElegibilidade(cpf: string, rendaMensal: number): Promise<boolean> {
    // 1. Regra pura de negócio independente de I/O
    if (rendaMensal < 1000) {
      return false;
    }

    // 2. Consulta de apoio via contrato injetado
    const cliente = await this.costumerRepository.buscarPorCpf(cpf);
    if (!cliente || !cliente.ativo) {
      return false;
    }

    return true;
  }
```

## Passo 5 — Confirmar que a infraestrutura satisfaz o mesmo contrato

O compilador TypeScript garante a compatibilidade estrutural entre os tipos exigidos pelo serviço e os fornecidos pelo repositório injetado.

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Testes unitários do serviço de domínio | `npm run test -- src/{module}/services/` |
| Cobertura dos testes | `npm run test:cov` |
| Checagem de tipos estática | `npx tsc --noEmit` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | Vitest ou Jest com `@nestjs/testing` |
| Local do arquivo | `src/{module}/services/{action}-{module}.domain-service.spec.ts` |
| Dublê das dependências | Mocks de funções do repositório (`buscarPorCpf: vi.fn()`) |
| Caminhos tristes obrigatórios | Violação de regra de negócio pura sem I/O · cliente inativo reprovando a regra |

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { ValidarElegibilidadeCostumerService } from './validar-elegibilidade-costumer.domain-service.js';
import { CostumerRepository } from '../contracts/costumer.repository.js';

describe('ValidarElegibilidadeCostumerService', () => {
  let service: ValidarElegibilidadeCostumerService;
  const mockRepo = {
    buscarPorCpf: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ValidarElegibilidadeCostumerService,
        {
          provide: CostumerRepository,
          useValue: mockRepo,
        },
      ],
    }).compile();

    service = module.get<ValidarElegibilidadeCostumerService>(ValidarElegibilidadeCostumerService);
  });

  it('deve reprovar quando a renda mensal for insuficiente sem consultar o repositório', async () => {
    const resultado = await service.avaliarElegibilidade('12345678901', 500);
    expect(resultado).toBe(false);
    expect(mockRepo.buscarPorCpf).not.toHaveBeenCalled();
  });
});
```
