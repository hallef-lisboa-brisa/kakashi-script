---
skill: domain-model
stack: node-nestjs
status: completo
origem:
  repo: nestjs/docs.nestjs.com
  commit: 3a03085f5192f132a4746033ae4b83010740cf04
  arquivos:
    - content/recipes/prisma.md
    - content/fundamentals/dependency-injection.md
mantenedor: time de arquitetura
---

# Binding node-nestjs — domain-model

> Instancia o contrato de `../../SKILL.md` em Node.js com NestJS. Regra que valha
> em qualquer stack pertence ao `SKILL.md`, não a este arquivo.
>
> **Documentação oficial:** Consulte sempre a documentação oficial atualizada via
> Context7 (`/websites/nestjs` ou `/nestjs/docs.nestjs.com`) ou em `https://docs.nestjs.com`.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Entidade de domínio | `src/{module}/entities/{module}.entity.ts` |
| Contrato de repositório | `src/{module}/contracts/{module}.repository.ts` |
| DTO de resposta | `src/{module}/dto/{action}-{module}-response.dto.ts` |

## Passo 1 — Identificar os campos, seus tipos e quais são opcionais

Mapeamento de tipos puros TypeScript com indicação estrita de nulidade ou opcionalidade:

```typescript
export interface CostumerProps {
  id: string;
  cpf: string;
  nome: string;
  ativo: boolean;
  dataNascimento?: Date | null;
  criadoEm: Date;
}
```

## Passo 2 — Declarar o tipo de domínio no arquivo de modelos da camada

A entidade de domínio é uma classe TypeScript pura, sem decorators de ORM ou HTTP:

```typescript
// src/{module}/entities/costumer.entity.ts
export class Costumer {
  readonly id: string;
  readonly cpf: string;
  nome: string;
  ativo: boolean;
  readonly dataNascimento?: Date | null;
  readonly criadoEm: Date;

  constructor(props: Partial<Costumer>) {
    Object.assign(this, props);
  }
}
```

## Passo 3 — Declarar ou atualizar o contrato com os métodos da infraestrutura

Classe abstrata contendo as operações necessárias para a persistência e busca:

```typescript
// src/{module}/contracts/costumer.repository.ts
import { Costumer } from '../entities/costumer.entity.js';

export abstract class CostumerRepository {
  abstract buscarPorCpf(cpf: string): Promise<Costumer | null>;
  abstract salvar(costumer: Costumer): Promise<Costumer>;
  abstract desativar(id: string): Promise<void>;
}
```

## Passo 4 — Conferir que o serviço e o repositório satisfazem o contrato

O compilador TypeScript acusa qualquer método ausente na classe que estende ou implementa o contrato:

```typescript
// src/{module}/repositories/prisma-costumer.repository.ts
@Injectable()
export class PrismaCostumerRepository implements CostumerRepository {
  // O compilador força a implementação de todos os métodos abstratos
}
```

## Passo 5 — Conferir que nenhum campo interno vazou para o tipo de resposta

O DTO de resposta da aplicação seleciona explicitamente os campos públicos:

```typescript
// src/{module}/dto/consultar-cpf-response.dto.ts
export class ConsultarCpfResponseDto {
  cpf: string;
  nome: string;
  // Campos como id interno, hash de senha ou logs de auditoria não são expostos
}
```

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Checagem de tipos | `npx tsc --noEmit` |
| Testes unitários do modelo | `npm run test -- src/{module}/entities/` |
| Formatação | `npm run format` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | Vitest ou Jest |
| Local do arquivo | `src/{module}/entities/{module}.entity.spec.ts` |
| Foco do teste | Instanciação correta, imutabilidade de campos readonly e valores default |
| Caminhos tristes obrigatórios | Campos opcionais não fornecidos · manipulação de propriedades nulas |

```typescript
import { Costumer } from './costumer.entity.js';

describe('Costumer Entity', () => {
  it('deve instanciar uma entidade de domínio com sucesso', () => {
    const costumer = new Costumer({
      id: '1',
      cpf: '12345678901',
      nome: 'Cliente Exemplo',
      ativo: true,
      criadoEm: new Date(),
    });

    expect(costumer.id).toBe('1');
    expect(costumer.cpf).toBe('12345678901');
    expect(costumer.ativo).toBe(true);
  });
});
```
