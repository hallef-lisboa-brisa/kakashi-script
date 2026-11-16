---
skill: repository
stack: node-nestjs
status: completo
origem:
  repo: nestjs/docs.nestjs.com
  commit: 3a03085f5192f132a4746033ae4b83010740cf04
  arquivos:
    - content/fundamentals/dependency-injection.md
    - content/recipes/prisma.md
mantenedor: time de arquitetura
---

# Binding node-nestjs — repository

> Instancia o contrato de `../../SKILL.md` em Node.js com NestJS. Regra que valha
> em qualquer stack pertence ao `SKILL.md`, não a este arquivo.
>
> **Documentação oficial:** Consulte sempre a documentação oficial atualizada via
> Context7 (`/websites/nestjs` ou `/nestjs/docs.nestjs.com`) ou em `https://docs.nestjs.com`.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Contrato da interface | `src/{module}/contracts/{module}.repository.ts` |
| Implementação do repositório | `src/{module}/repositories/prisma-{module}.repository.ts` |
| Serviço de banco / Prisma | `src/database/prisma.service.ts` |
| Módulo | `src/{module}/{module}.module.ts` |

## Passo 1 — Confirmar qual contrato do domínio será implementado

O contrato é declarado como classe abstrata para servir de tipagem e de token de DI em tempo de execução:

```typescript
// src/{module}/contracts/costumer.repository.ts
import { Costumer } from '../entities/costumer.entity.js';

export abstract class CostumerRepository {
  abstract buscarPorCpf(cpf: string): Promise<Costumer | null>;
  abstract salvar(costumer: Costumer): Promise<Costumer>;
}
```

## Passo 2 — Declarar o repositório com as conexões e clientes de que precisa

A classe concreta é decorada com `@Injectable()` e recebe as conexões injetadas no construtor:

```typescript
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { CostumerRepository } from '../contracts/costumer.repository.js';
import { Costumer } from '../entities/costumer.entity.js';

@Injectable()
export class PrismaCostumerRepository implements CostumerRepository {
  constructor(private readonly prisma: PrismaService) {}
```

## Passo 3 — Expor o construtor que devolve o contrato do domínio

O NestJS faz a amarração entre o contrato abstrato e a implementação concreta através do `Module`:

```typescript
// src/{module}/{module}.module.ts
import { Module } from '@nestjs/common';
import { CostumerRepository } from './contracts/costumer.repository.js';
import { PrismaCostumerRepository } from './repositories/prisma-costumer.repository.js';

@Module({
  providers: [
    {
      provide: CostumerRepository,
      useClass: PrismaCostumerRepository,
    },
  ],
  exports: [CostumerRepository],
})
export class CostumerModule {}
```

## Passo 4 — Implementar cada método

Execução de queries seguras, tratamento de ausência retornando `null` e mapeamento para o domínio:

```typescript
  async buscarPorCpf(cpf: string): Promise<Costumer | null> {
    try {
      const registro = await this.prisma.costumer.findUnique({
        where: { cpf },
      });

      if (!registro) {
        return null; // Ausência esperada, sem erro
      }

      return new Costumer({
        id: registro.id,
        cpf: registro.cpf,
        nome: registro.nome,
        ativo: registro.ativo,
        criadoEm: registro.criadoEm,
      });
    } catch (error: unknown) {
      throw new Error(`Falha de persistência ao buscar cliente por CPF: ${(error as Error).message}`);
    }
  }

  async salvar(costumer: Costumer): Promise<Costumer> {
    try {
      const salvo = await this.prisma.costumer.upsert({
        where: { id: costumer.id },
        update: { nome: costumer.nome, ativo: costumer.ativo },
        create: {
          id: costumer.id,
          cpf: costumer.cpf,
          nome: costumer.nome,
          ativo: costumer.ativo,
        },
      });

      return new Costumer(salvo);
    } catch (error: unknown) {
      throw new Error(`Falha de persistência ao salvar cliente: ${(error as Error).message}`);
    }
  }
```

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Testes unitários do repositório | `npm run test -- src/{module}/repositories/` |
| Testes de integração | `npm run test:int` |
| Migrações do banco | `npx prisma migrate dev` |
| Geração de cliente de banco | `npx prisma generate` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | Vitest ou Jest com `@nestjs/testing` |
| Local do arquivo | `src/{module}/repositories/prisma-{module}.repository.spec.ts` |
| Dublê do cliente de banco | Objeto mock do PrismaService com `findUnique: vi.fn()`, `upsert: vi.fn()` |
| Caminhos tristes obrigatórios | Registro não existente retornando `null` (sem lançar erro) · banco inalcançável gerando erro com mensagem contextualizada |

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaCostumerRepository } from './prisma-costumer.repository.js';
import { PrismaService } from '../../database/prisma.service.js';

describe('PrismaCostumerRepository', () => {
  let repository: PrismaCostumerRepository;
  const prismaMock = {
    costumer: {
      findUnique: vi.fn(),
    },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PrismaCostumerRepository,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    repository = module.get<PrismaCostumerRepository>(PrismaCostumerRepository);
  });

  it('deve retornar null quando o cliente não existir no banco', async () => {
    prismaMock.costumer.findUnique.mockResolvedValue(null);
    const resultado = await repository.buscarPorCpf('12345678901');
    expect(resultado).toBeNull();
  });
});
```
