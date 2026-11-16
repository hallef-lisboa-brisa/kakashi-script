# Proposal

## Why

O Kakashi Script (remanejamento em lote de funcionários pela API admin de
gerência; ver `docs/specs/kakashi-script-prd-global.md`) ainda não tem código.
Antes de qualquer chamada que altere lotações, o projeto precisa de uma base
que garanta duas proteções do PRD: falhar cedo com configuração inválida, sem
tocar a API nem vazar segredos (PRD §1), e nunca disparar requisições mais
rápido que 1 por segundo (PRD §4). É a Fase 1 do Roadmap
(`docs/specs/kakashi-script-roadmap.md`).

## What Changes

- Inicializar o repositório git e o projeto NestJS standalone (TypeScript strict, Node 20, sem servidor HTTP), com ESLint, Prettier e Jest.
- Carregar e validar o `.env`: `USER_IDS`, `COD_DEPARTAMENTO`, `COD_SETOR`, `COD_GRUPO`, `TOKEN_ACESSO`, `X_AUTH_BRISANET`, `DOMINIO_URL`, e os opcionais `RITMO_MS` e `HTTP_TIMEOUT_MS`. `X_AUTH_BRISANET` deixa de ser valor fixo e passa a ser variável de ambiente.
- Criar o ponto de entrada `npm run remanejar`. Nesta change ele só valida a configuração e encerra: exit 1 com a lista de variáveis inválidas, sem imprimir valores; exit 0 quando a configuração é válida.
- Criar o controle de ritmo reutilizável, com intervalo mínimo configurável e nunca abaixo de 1000 ms, que as próximas changes vão chamar antes de cada requisição HTTP.
- Versionar `.env.example` sem valores sensíveis; deixar `.env` e `output/` fora do git.

Fora desta change: chamadas à API de gerência, snapshot, remanejamento, laço do
lote e relatório (changes `remanejar-funcionario` e `executar-lote-e-relatorio`).

## Capabilities

### New Capabilities

- `configuracao-execucao`: carga e validação das variáveis de ambiente da execução, falha antes de qualquer requisição e proteção dos segredos (`TOKEN_ACESSO`, `X_AUTH_BRISANET`) em toda saída.
- `ritmo-requisicoes`: garantia de intervalo mínimo entre requisições HTTP consecutivas à API externa, sem paralelismo, para não sobrecarregar o sistema de destino.

### Modified Capabilities

<!-- Nenhuma: não existem specs no projeto ainda. -->

## Impact

- **Código novo:** `package.json`, configs TS/Nest/Jest/ESLint, `src/config/`, `src/shared/ritmo/`, `src/workers/remanejamento/main.ts` e o módulo do worker.
- **Dependências:** `@nestjs/core`, `@nestjs/common`, `@nestjs/config`, `zod`, `reflect-metadata`, `rxjs`; dev: `typescript`, `@nestjs/cli`, `@nestjs/testing`, `jest`, `ts-jest`, `eslint`, `prettier`.
- **Repositório:** `git init` e `.gitignore`. O `docs/doc-tecnica.md` contém um valor de `X-Auth-Brisanet` e cookies de sessão que **não** devem ser commitados como estão.
- **Sistemas externos:** nenhum nesta change (nenhuma chamada à API de gerência).
- **Catálogo Backstage:** não se aplica. Script temporário, de uso por poucos dias; catalogação dispensada pelo usuário em 2026-11-16.
