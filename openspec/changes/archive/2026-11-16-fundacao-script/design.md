# Design

## Context

O repositório tem só documentação (`docs/`, `STACK-MAIN.md`, `openspec/`) e
ainda não é um repositório git. A stack está fixada no `STACK-MAIN.md`:
TypeScript + NestJS, testes Vitest/Jest, sem banco nem infra, com binding
`node-nestjs` para as skills de camada. A arquitetura-alvo está na Techspec
(`docs/specs/kakashi-script-techspec-global.md`, §3 a §6). Esta change entrega só
a fundação descrita na proposal; o comportamento está nas specs
`configuracao-execucao` e `ritmo-requisicoes`.

O `docs/doc-tecnica.md` contém um valor real do header `X-Auth-Brisanet` e
cookies de sessão nos exemplos de `curl`.

## Goals / Non-Goals

**Goals:**
- Projeto que compila, testa e roda com `npm run remanejar` num contexto Nest standalone (sem `@nestjs/platform-*`).
- Config tipada (`Env`), validada uma única vez no bootstrap e injetável nas próximas changes.
- `RitmoService` pronto para envolver cada chamada HTTP das próximas changes.
- Primeiro commit sem nenhum segredo.

**Non-Goals:**
- Cliente HTTP, `@nestjs/axios` e qualquer chamada à API (change `remanejar-funcionario`).
- Escrita em `output/` (snapshot e relatório vêm nas próximas changes).
- CI/CD, Docker, deploy.

## Decisions

### D1. Bootstrap standalone com validação antes do contexto Nest
`main.ts` valida o `process.env` com o schema Zod **antes** de
`NestFactory.createApplicationContext`. Se falhar, loga a mensagem formatada e
define `process.exitCode = 1`, sem criar contexto. Se passar, cria o contexto
com `ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: false, validate })`,
reusando a mesma função `validarEnv`, e o worker desta change só registra
"configuração válida" e fecha o contexto (`app.close()`), com exit 0.
- *Por quê:* o `validate` do `ConfigModule` lança dentro do bootstrap do Nest, com stack e mensagem do framework, que poderiam incluir o objeto de config. Validar antes dá controle total da mensagem (spec "Segredos nunca expostos") e garante que nada roda antes (spec "Validação antes de qualquer requisição").
- *Alternativa:* só o `validate` do `ConfigModule` com `try/catch` no bootstrap. Descartada: menos controle sobre o formato e a redação do erro.

### D2. Zod para schema e conversão
`src/config/env.schema.ts` exporta `envSchema`, `type Env = z.infer<typeof envSchema>`
e `validarEnv(raw): Env`. `USER_IDS` passa por `z.string().transform(JSON.parse)`
com captura de erro, depois `z.array(z.number().int().positive()).nonempty()`.
Códigos usam `z.coerce.number().int().positive()`. `DOMINIO_URL` usa
`z.string().url()` + `refine` de protocolo http/https + `transform` que remove a
barra final. `RITMO_MS` usa `z.coerce.number().int().min(1000).default(1000)`.
- *Formatação do erro:* `formatarErrosEnv(zodError)` produz uma linha por variável: `- <NOME>: <motivo>`. O motivo vem de mensagens próprias definidas no schema, **nunca** de `issue.received` nem do input, para não ecoar valores.
- *Alternativas:* Joi (padrão da doc do Nest; conversão do array e tipagem manuais), class-validator (mais boilerplate para um único objeto). Zod foi o default adotado na Techspec §9.

### D3. Acesso à config tipada nas próximas changes
Um provider `ENV` (token `Symbol('ENV')`) no `AppConfigModule` (global) expõe o
`Env` já validado. As classes recebem `@Inject(ENV) env: Env` e não usam
`ConfigService.get('...')` com strings soltas.
- *Por quê:* tipagem forte e um único ponto de leitura. `ConfigService` continua disponível, mas não é a API recomendada.

### D4. RitmoService como fila serial
`src/shared/ritmo/ritmo.service.ts`:

```ts
executar<T>(tarefa: () => Promise<T>): Promise<T>
```

Mantém uma promise-cadeia (`private fila = Promise.resolve()`). Cada chamada
encadeia: espera `max(0, ultimoInicio + ritmoMs - agora)` → marca
`ultimoInicio = agora` → `await tarefa()` → libera o próximo. Erros da tarefa
propagam para quem chamou, sem quebrar a fila (o elo usa `.catch` interno).
O relógio e o sleep são injetáveis (`Relogio { agora(): number; esperar(ms): Promise<void> }`)
para testar sem tempo real.
- *Por quê:* cobre as duas specs. O intervalo mínimo vale entre **inícios**, e a serialização impede duas requisições em andamento, mesmo que um chamador futuro esqueça o `await` ou use `Promise.all`.
- *Alternativa:* `aguardarVez()` antes de cada chamada (só espaça os inícios). Descartada: não impede a concorrência.

### D5. Ferramentas
Nest CLI 10 (scaffold sem `platform-express`), TypeScript `strict`, Node 20
(`engines` no `package.json` e `.nvmrc` com `20`), Jest + `ts-jest`, ESLint +
Prettier do preset Nest. Scripts: `build`, `remanejar` (`node dist/workers/remanejamento/main.js`, precedido de build via `prebuild`/`preremanejar`), `test`, `test:cov`, `lint`.
O `.env` é lido da raiz pelo `ConfigModule` (`envFilePath: '.env'`); para
validar antes do contexto (D1), `main.ts` chama `dotenv/config` ou
`process.loadEnvFile` (Node ≥ 20.12) antes da validação. Fica com
`process.loadEnvFile` se o arquivo existir, sem dependência extra.

### D6. Primeiro commit sem segredos
`.gitignore` com `.env`, `output/`, `dist/`, `coverage/`, `node_modules/`. Antes
do primeiro commit, o valor de `X-Auth-Brisanet` e os cookies `_dd_s` do
`docs/doc-tecnica.md` são substituídos por placeholders (`<X_AUTH_BRISANET>`,
`<COOKIE_DD_S>`). Um `grep` no conteúdo staged confirma que não sobrou nenhum
valor.

## Risks / Trade-offs

- [Mensagens do Zod ecoando valores recebidos] → mensagens próprias por campo e formatação que só usa `issue.path` e a mensagem definida; teste que injeta segredos conhecidos e verifica que não aparecem no stderr/stdout.
- [Node da máquina do operador abaixo de 20.12, sem `process.loadEnvFile`] → `engines` e `.nvmrc`; fallback para `dotenv` se a verificação de versão falhar, decidido na implementação (não muda as specs).
- [Fila serial pode travar se uma tarefa nunca resolver] → as próximas changes aplicam `HTTP_TIMEOUT_MS` ao cliente HTTP; nesta change o `RitmoService` não impõe timeout.
- [Valor de `X-Auth-Brisanet` já exposto fora do git (documento compartilhado)] → fora do alcance técnico desta change; recomendação de troca registrada no Roadmap.

## Migration Plan

Não se aplica: não há versão anterior. Para reverter, apague os arquivos
gerados; nenhum sistema externo é tocado.
