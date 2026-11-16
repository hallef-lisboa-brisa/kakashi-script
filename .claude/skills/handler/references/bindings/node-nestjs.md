---
skill: handler
stack: node-nestjs
status: completo
origem:
  repo: nestjs/docs.nestjs.com
  commit: 3a03085f5192f132a4746033ae4b83010740cf04
  arquivos:
    - content/controllers.md
    - content/pipes.md
    - content/openapi/operations.md
mantenedor: time de arquitetura
---

# Binding node-nestjs — handler

> Instancia o contrato de `../../SKILL.md` em Node.js com NestJS. Regra que valha
> em qualquer stack pertence ao `SKILL.md`, não a este arquivo.
>
> **Documentação oficial:** Consulte sempre a documentação oficial atualizada via
> Context7 (`/websites/nestjs` ou `/nestjs/docs.nestjs.com`) ou em `https://docs.nestjs.com`.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Controller | `src/{module}/{module}.controller.ts` |
| DTOs de entrada | `src/{module}/dto/{action}-{module}.dto.ts` |
| Módulo do recurso | `src/{module}/{module}.module.ts` |
| Mapeador de erro / Filtro | `src/common/filters/http-exception.filter.ts` |
| Módulo raiz | `src/app.module.ts` |

## Passo 1 — Declarar a operação de transporte e a documentação de API que a acompanha

Anotações `@Controller`, `@ApiTags`, `@ApiOperation` e decorators de rota:

```typescript
import { Controller, Get, Post, Body, Param, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';

@ApiTags('{module}')
@Controller('{module}')
export class CostumerController {
  constructor(private readonly consultarCpfUseCase: ConsultarCpfUseCase) {}

  @Get('cpf/:cpf')
  @ApiOperation({ summary: 'Busca dados do cliente pelo CPF' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Dados encontrados' })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Cliente não encontrado' })
  async consultarCPF(@Param('cpf') cpf: string) {
```

## Passo 2 — Declarar o tipo de entrada e de onde vem cada campo

DTOs com classes tipadas e decorators de validação e documentação:

```typescript
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class ConsultarCpfDto {
  @ApiProperty({ description: 'CPF do cliente (somente dígitos)', example: '12345678901' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{11}$/, { message: 'CPF deve conter exatamente 11 dígitos numéricos' })
  cpf: string;
}
```

| Origem | Decorator NestJS |
| ------ | ---------------- |
| Corpo JSON | `@Body()` |
| Parâmetro de rota | `@Param('nome')` |
| Query string | `@Query('nome')` |
| Cabeçalho | `@Headers('nome')` |

## Passo 3 — Vincular e validar a entrada, saindo pelo mapeador de erro se falhar

O `ValidationPipe` valida os DTOs e rejeita payloads inválidos com `BadRequestException`:

```typescript
// src/main.ts - ativação global
app.useGlobalPipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
);
```

```typescript
// src/common/filters/http-exception.filter.ts - mapeador canônico de erros da API
import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

@Catch()
export class CatchEverythingFilter implements ExceptionFilter {
  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.httpAdapterHost;
    const ctx = host.switchToHttp();

    const httpStatus =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const responseBody = {
      statusCode: httpStatus,
      timestamp: new Date().toISOString(),
      path: httpAdapter.getRequestUrl(ctx.getRequest()),
      message: exception instanceof HttpException ? exception.getResponse() : 'Erro interno do servidor',
    };

    httpAdapter.reply(ctx.getResponse(), responseBody, httpStatus);
  }
}
```

## Passo 4 — Delegar ao caso de uso e devolver o resultado com o status adequado

O handler delega ao provider injetado e retorna com status explícito:

```typescript
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Criar novo contrato' })
  async criar(@Body() dto: CriarContratoDto): Promise<ContratoResponseDto> {
    return this.criarContratoUseCase.executar(dto);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async buscarPorId(@Param('id') id: string): Promise<ContratoResponseDto> {
    return this.buscarContratoUseCase.executar(id);
  }
```

## Passo 5 — Registrar a rota no roteador do módulo e conferir que ela sobe na aplicação

Registro do controller e providers no módulo do recurso e importação no `AppModule`:

```typescript
// src/{module}/{module}.module.ts
import { Module } from '@nestjs/common';
import { CostumerController } from './costumer.controller.js';
import { ConsultarCpfUseCase } from './use-cases/consultar-cpf.use-case.js';

@Module({
  controllers: [CostumerController],
  providers: [ConsultarCpfUseCase],
  exports: [ConsultarCpfUseCase],
})
export class CostumerModule {}

// src/app.module.ts
@Module({
  imports: [CostumerModule],
})
export class AppModule {}
```

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Iniciar em desenvolvimento | `npm run start:dev` |
| Testes unitários da camada | `npm run test -- src/{module}/{module}.controller.spec.ts` |
| Testes E2E da API | `npm run test:e2e` |
| Build da aplicação | `npm run build` |
| Linter e formatação | `npm run lint` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | Vitest ou Jest com `@nestjs/testing` |
| Local do arquivo | `src/{module}/{module}.controller.spec.ts` |
| Dublê do caso de uso | Mock de classe ou objeto com funções mock (`vi.fn()` / `jest.fn()`) no `providers` com `useValue` |
| Caminhos tristes obrigatórios | DTO inválido (validado pelo pipe) · caso de uso lançando `NotFoundException` ou erro de negócio · erro de infraestrutura gerando 500 |

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { CostumerController } from './costumer.controller.js';
import { ConsultarCpfUseCase } from './use-cases/consultar-cpf.use-case.js';

describe('CostumerController', () => {
  let controller: CostumerController;
  const mockUseCase = {
    executar: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CostumerController],
      providers: [
        {
          provide: ConsultarCpfUseCase,
          useValue: mockUseCase,
        },
      ],
    }).compile();

    controller = module.get<CostumerController>(CostumerController);
  });

  it('deve retornar dados do cliente com status 200', async () => {
    mockUseCase.executar.mockResolvedValue({ cpf: '12345678901', nome: 'Cliente Teste' });
    await expect(controller.consultarCPF('12345678901')).resolves.toEqual({
      cpf: '12345678901',
      nome: 'Cliente Teste',
    });
    expect(mockUseCase.executar).toHaveBeenCalledWith('12345678901');
  });
});
```
