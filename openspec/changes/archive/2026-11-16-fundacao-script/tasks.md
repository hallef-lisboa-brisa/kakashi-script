# Tasks

## 1. Repositório e higiene de segredos

- [x] 1.1 Rodar `git init` e criar `.gitignore` com `.env`, `output/`, `dist/`, `coverage/`, `node_modules/`; verificar com `git check-ignore .env output/x dist/x` que todos são ignorados
      **Skills:** `worker`
- [x] 1.2 Substituir em `docs/doc-tecnica.md` o valor do header `X-Auth-Brisanet` por `<X_AUTH_BRISANET>` e os cookies `_dd_s=...` por `<COOKIE_DD_S>` (design D6); verificar com `grep -rnE "<prefixos-do-segredo-exposto>" docs/` sem resultados
      **Skills:** `security-deep-review`

## 2. Scaffold do projeto NestJS standalone

- [x] 2.1 Criar `package.json` (Node `engines` ≥ 20.12, scripts `build`, `remanejar`, `test`, `test:cov`, `lint`), `.nvmrc`, `tsconfig.json` (`strict`), `tsconfig.build.json`, `nest-cli.json`, `jest.config.ts`, ESLint e Prettier, com deps `@nestjs/core`, `@nestjs/common`, `@nestjs/config`, `zod`, `reflect-metadata`, `rxjs` e devDeps `typescript`, `@nestjs/cli`, `@nestjs/testing`, `jest`, `ts-jest`, `@types/jest`, `@types/node`, `eslint`, `prettier`, **sem** `@nestjs/platform-*`; verificar com `npm install && npm run build && npm run lint` sem erros
      **Skills:** `worker`

## 3. Configuração da execução (spec `configuracao-execucao`)

- [x] 3.1 Criar `src/config/env.schema.ts` com `envSchema` (Zod), `type Env`, `validarEnv(raw)` e `formatarErrosEnv(erro)` conforme design D2 (mensagens próprias por campo, sem ecoar valores; normalização da barra final de `DOMINIO_URL`; defaults de `RITMO_MS`=1000 e `HTTP_TIMEOUT_MS`=30000); verificar com `src/config/env.schema.spec.ts` cobrindo todos os cenários da spec (obrigatórias, `USER_IDS` válido/vazio/malformado, códigos não numéricos, URL, `RITMO_MS` < 1000, várias inválidas na mesma mensagem)
      **Skills:** `domain-model`, `worker`
- [x] 3.2 Criar `src/config/app-config.module.ts` global com `ConfigModule.forRoot({ isGlobal: true, validate: validarEnv })` e o provider `ENV` (token exportado) com o `Env` validado (design D3); verificar com teste usando `@nestjs/testing` que `ENV` é resolvido tipado a partir de um env válido
      **Skills:** `worker`
- [x] 3.3 Adicionar ao `env.schema.spec.ts` o teste de redação: com `TOKEN_ACESSO` e `X_AUTH_BRISANET` definidos com valores sentinela e outra variável inválida, a mensagem de `formatarErrosEnv` não contém nenhum dos dois valores; e com `X_AUTH_BRISANET` vazio a mensagem cita só o nome; verificar com `npm test`
      **Skills:** `worker`
- [x] 3.4 Criar `.env.example` com as 9 variáveis e valores fictícios (`TOKEN_ACESSO=<cookie NovoRevan>`, `X_AUTH_BRISANET=<header X-Auth-Brisanet>`, `USER_IDS=[10059,10060]` etc.) e comentário de uma linha por variável; verificar que `validarEnv` aceita o conteúdo do `.env.example` (teste que carrega o arquivo)
      **Skills:** `worker`

## 4. Controle de ritmo (spec `ritmo-requisicoes`)

- [x] 4.1 Criar `src/shared/ritmo/relogio.ts` (interface `Relogio` + implementação real com `Date.now` e `setTimeout`) e `src/shared/ritmo/ritmo.service.ts` com `executar<T>(tarefa)` em fila serial (design D4), lendo `RITMO_MS` do `ENV`; registrar em `src/shared/ritmo/ritmo.module.ts`
      **Skills:** `repository`
- [x] 4.2 Criar `src/shared/ritmo/ritmo.service.spec.ts` com relógio falso cobrindo: primeira tarefa sem espera; duas imediatas com ≥ `RITMO_MS` entre inícios; intervalo já decorrido sem espera extra; `RITMO_MS`=2000; duas solicitadas simultaneamente (`Promise.all`) executadas uma de cada vez, na ordem, nunca sobrepostas; tarefa que rejeita propaga o erro e não trava as seguintes; verificar com `npm test` e cobertura ≥ 80% em `src/shared`
      **Skills:** `repository`

## 5. Ponto de entrada do worker

- [x] 5.1 Criar `src/workers/remanejamento/main.ts` conforme design D1/D5: carregar `.env` (`process.loadEnvFile` quando o arquivo existir), `validarEnv` antes do contexto (falha → `Logger.error` com `formatarErrosEnv` e `process.exitCode = 1`); sucesso → `NestFactory.createApplicationContext(RemanejamentoWorkerModule)`, log "configuração válida: N funcionário(s), destino depto X / setor Y / grupo Z" (sem segredos), `app.close()`, exit 0; e `remanejamento-worker.module.ts` importando `AppConfigModule` e `RitmoModule`
      **Skills:** `worker`
- [x] 5.2 Criar `src/workers/remanejamento/main.spec.ts` (ou teste de processo com `child_process`) verificando: env inválido → exit 1, stderr cita a variável, não contém os valores sentinela dos segredos, nenhum diretório `output/` criado; env válido → exit 0; verificar também manualmente `npm run remanejar` com um `.env` de teste
      **Skills:** `worker`
- [x] 5.3 Criar `README.md` com pré-requisitos (Node ≥ 20.12), instalação, configuração do `.env` a partir do `.env.example`, `npm run remanejar` e a tabela de exit codes vigente (0 e 1 nesta change); verificar seguindo o README do zero num clone limpo
      **Skills:** `worker`

## 6. Integração final

- [x] 6.1 Rodar `npm run lint && npm test -- --coverage && npm run build` sem erros e confirmar que `git status` não lista `.env`, `output/` nem `dist/`; conferir com `git grep -nE "<prefixos-do-segredo-exposto>"` que nenhum segredo está versionado (feito: review/gate-final.md)
      **Skills:** `security-deep-review`

## Workflow follow-up

- Fazer o commit inicial só depois da task 6.1 (nenhum segredo versionado).
- Arquivar a change após o gate de review (`openspec-orchestrate-apply`).
- Próxima change: `remanejar-funcionario` (Fase 2 do Roadmap).
