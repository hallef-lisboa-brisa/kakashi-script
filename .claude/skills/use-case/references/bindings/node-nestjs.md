---
skill: use-case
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

# Binding node-nestjs — use-case

> Instancia o contrato de `../../SKILL.md` em Node.js com NestJS. Regra que valha
> em qualquer stack pertence ao `SKILL.md`, não a este arquivo.
>
> **Documentação oficial:** Consulte sempre a documentação oficial atualizada via
> Context7 (`/websites/nestjs` ou `/nestjs/docs.nestjs.com`) ou em `https://docs.nestjs.com`.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Casos de uso | `src/{module}/use-cases/{action}-{module}.use-case.ts` |
| DTOs de resposta | `src/{module}/dto/{action}-{module}-response.dto.ts` |
| Contrato de repositório | `src/{module}/contracts/{module}.repository.ts` |
| Módulo | `src/{module}/{module}.module.ts` |

## Passo 1 — Nomear a operação e definir a assinatura

O caso de uso é um `@Injectable()` com método único ou principal de execução:

```typescript
import { Injectable } from '@nestjs/common';

@Injectable()
export class ConsultarCpfUseCase {
  constructor(private readonly costumerRepo: CostumerRepository) {}

  async executar(cpf: string): Promise<ConsultaCpfResponseDto> {
```

| Padrão | Exemplo |
| ------ | ------- |
| `{Acao}{Recurso}UseCase` | `ConsultarCpfUseCase`, `CriarContratoUseCase`, `AtualizarEnderecoUseCase` |
| Método de execução | `executar(...)` ou `execute(...)` |

## Passo 2 — Declarar o tipo de resposta da aplicação

Classes DTO de resposta dedicadas para a camada de aplicação:

```typescript
export class ConsultaCpfResponseDto {
  cpf: string;
  nome: string;
  dataNascimento?: string;
}

export class ListarClientesResponseDto {
  itens: ConsultaCpfResponseDto[];
  total: number;
}
```

## Passo 3 — Implementar o fluxo

O caso de uso orquestra a chamada, valida ausência e transforma para o DTO:

```typescript
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { CostumerRepository } from '../contracts/costumer.repository.js';
import { ConsultaCpfResponseDto } from '../dto/consulta-cpf-response.dto.js';

@Injectable()
export class ConsultarCpfUseCase {
  constructor(private readonly costumerRepository: CostumerRepository) {}

  async executar(cpf: string): Promise<ConsultaCpfResponseDto> {
    // 1. Validação de regra inicial
    if (!this.validarDigitos(cpf)) {
      throw new BadRequestException('CPF inválido para consulta');
    }

    // 2. Obtenção do dado via repositório
    const cliente = await this.costumerRepository.buscarPorCpf(cpf);

    // 3. Checagem explícita de ausência
    if (!cliente) {
      throw new NotFoundException(`Cliente com CPF ${cpf} não encontrado`);
    }

    // 4. Transformação em DTO de resposta
    return {
      cpf: cliente.cpf,
      nome: cliente.nome.toUpperCase(),
      dataNascimento: cliente.dataNascimento?.toISOString(),
    };
  }

  private validarDigitos(cpf: string): boolean {
    return cpf.length === 11;
  }
}
```

## Passo 4 — Classificar cada erro do fluxo

Erros de negócio usam exceções semânticas do NestJS; erros de infraestrutura encapsulam o contexto original:

```typescript
// Erro de negócio / validação — 400 ou 404
throw new BadRequestException('CPF inválido');
throw new NotFoundException(`Registro ${id} não encontrado`);

// Erro de infraestrutura — encapsulado com contexto sem vazar detalhes internos
try {
  await this.provedorExterno.sincronizar(cliente);
} catch (error: unknown) {
  throw new Error(`Falha na integração com provedor externo ao sincronizar CPF: ${(error as Error).message}`);
}
```

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Testes unitários do caso de uso | `npm run test -- src/{module}/use-cases/` |
| Testes em modo watch | `npm run test:watch -- src/{module}/use-cases/` |
| Cobertura de testes | `npm run test:cov` |
| Checagem de tipos | `npx tsc --noEmit` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | Vitest ou Jest com `@nestjs/testing` |
| Local do arquivo | `src/{module}/use-cases/{action}-{module}.use-case.spec.ts` |
| Dublê do repositório | Objeto mock fornecido no `Test.createTestingModule` via `{ provide: CostumerRepository, useValue: mockRepo }` |
| Caminhos tristes obrigatórios | CPF inválido disparando `BadRequestException` · repositório retornando `null` disparando `NotFoundException` · falha de infraestrutura propagando erro |

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConsultarCpfUseCase } from './consultar-cpf.use-case.js';
import { CostumerRepository } from '../contracts/costumer.repository.js';

describe('ConsultarCpfUseCase', () => {
  let useCase: ConsultarCpfUseCase;
  const mockRepo = {
    buscarPorCpf: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConsultarCpfUseCase,
        {
          provide: CostumerRepository,
          useValue: mockRepo,
        },
      ],
    }).compile();

    useCase = module.get<ConsultarCpfUseCase>(ConsultarCpfUseCase);
  });

  it('deve lançar NotFoundException quando o cliente não for encontrado', async () => {
    mockRepo.buscarPorCpf.mockResolvedValue(null);
    await expect(useCase.executar('12345678901')).rejects.toThrow(NotFoundException);
  });
});
```
