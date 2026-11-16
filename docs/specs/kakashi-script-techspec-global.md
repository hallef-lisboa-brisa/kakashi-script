# Especificacao Tecnica Global - Kakashi Script

> **Versao:** 1.0.0 | **Data:** Novembro/2026 | **Tipo:** Techspec Global (Arquitetura)
> **PRD:** `docs/specs/kakashi-script-prd-global.md` · **Stack:** `STACK-MAIN.md` (perfil `software`, bindings `node-nestjs`)

---

## 1. Resumo Executivo

O **Kakashi Script** é um **worker de execução única** (CLI) que remaneja
funcionários em lote no sistema de gerência, por meio da API admin HTTP. Ele é
construído sobre:

- **Repositório único** (sem monorepo), um pacote npm.
- **Clean Architecture** nas camadas das skills ADLC (domain-model, domain-service, use-case, repository, worker), com o binding `node-nestjs`.
- **NestJS 10+ em modo standalone** (`NestFactory.createApplicationContext`): DI do Nest, **sem servidor HTTP**.
- **TypeScript (Node.js 20 LTS)**.
- **Sem banco de dados**: o estado persistido são arquivos JSON locais (snapshot e relatório) por execução.
- **Cliente HTTP** `@nestjs/axios`, com controle de ritmo de no mínimo 1 s entre requisições.

Executa-se com `npm run remanejar`, que lê o `.env`, processa `USER_IDS`
sequencialmente e termina com um relatório e um exit code que diz o resultado.

> **Decisões por default.** Cliente HTTP (`@nestjs/axios`), validação de
> configuração (`@nestjs/config` + Zod) e framework de testes (Jest) foram
> adotados pelo default recomendado, sem resposta explícita do usuário. Revise
> na seção 9 se quiser outra opção.

---

## 2. Visao Arquitetural

```
                ┌───────────────────────────────────────────────┐
  .env ───────► │ config/  (ConfigModule + schema Zod)          │──► falha cedo (exit 1)
                └───────────────────────┬───────────────────────┘
                                        │ Config tipada
┌───────────────────────────────────────▼───────────────────────────────────────┐
│ workers/remanejamento/   main.ts → RemanejamentoWorker                         │
│   • laço sequencial sobre USER_IDS  • isola falha por funcionário              │
│   • consolida ResultadoFuncionario[] → relatório + exit code                   │
└───────────────────────────────────────┬───────────────────────────────────────┘
                                        │ executar(userId)
┌───────────────────────────────────────▼───────────────────────────────────────┐
│ remanejamento/use-cases/  RemanejarFuncionarioUseCase                          │
│   consultar → snapshot → planejar → executar passos → ResultadoFuncionario     │
└───────────┬──────────────────────────┬────────────────────────────┬───────────┘
            │                          │                            │
┌───────────▼────────────┐ ┌───────────▼──────────────┐ ┌───────────▼───────────┐
│ domain-service          │ │ contracts (abstract)     │ │ entities              │
│ PlanejarRemanejamento   │ │ GerenciaRepository       │ │ Lotacao, Destino,     │
│ (regra pura 3.1/3.10/   │ │ SnapshotRepository       │ │ PassoRemanejamento,   │
│  3.12, sem I/O)         │ │ RelatorioRepository      │ │ ResultadoFuncionario  │
└─────────────────────────┘ └───────────┬──────────────┘ └───────────────────────┘
                                        │ implementam
┌───────────────────────────────────────▼───────────────────────────────────────┐
│ remanejamento/repositories/                                                    │
│   HttpGerenciaRepository ──► RitmoService (≥1 s) ──► @nestjs/axios ──► API     │
│   ArquivoSnapshotRepository / ArquivoRelatorioRepository ──► output/*.json     │
└────────────────────────────────────────────────────────────────────────────────┘
```

Fluxo de dependência: `worker → use-case → (domain-service, contracts) ←
repositories`. O domínio e o caso de uso só conhecem as classes abstratas; o
`RemanejamentoModule` liga cada contrato à implementação (`{ provide:
GerenciaRepository, useClass: HttpGerenciaRepository }`).

---

## 3. Estrutura de Diretorios

```
kakashi-script/
├── .env.example                      # todas as variáveis, sem valores sensíveis
├── .gitignore                        # .env, output/, dist/, node_modules/
├── package.json                      # script "remanejar"
├── tsconfig.json / tsconfig.build.json
├── nest-cli.json
├── jest.config.ts
├── docs/
│   ├── doc-tecnica.md                # documento de origem
│   └── specs/                        # PRD, Techspec, Roadmap
├── output/                           # gerado em runtime (gitignored)
│   ├── snapshots/snapshot-<timestamp>.json
│   └── relatorios/relatorio-<timestamp>.json
└── src/
    ├── config/
    │   ├── env.schema.ts             # schema Zod + tipo Env
    │   └── config.module.ts          # ConfigModule.forRoot({ validate })
    ├── shared/
    │   └── ritmo/
    │       ├── ritmo.service.ts      # garante ≥ RITMO_MS entre requisições
    │       └── ritmo.service.spec.ts
    ├── remanejamento/
    │   ├── remanejamento.module.ts
    │   ├── entities/
    │   │   ├── lotacao.entity.ts
    │   │   ├── destino.entity.ts
    │   │   ├── passo-remanejamento.enum.ts
    │   │   └── resultado-funcionario.entity.ts
    │   ├── contracts/
    │   │   ├── gerencia.repository.ts
    │   │   ├── snapshot.repository.ts
    │   │   └── relatorio.repository.ts
    │   ├── errors/
    │   │   └── falha-passo.error.ts
    │   ├── services/
    │   │   ├── planejar-remanejamento.domain-service.ts
    │   │   └── planejar-remanejamento.domain-service.spec.ts
    │   ├── use-cases/
    │   │   ├── remanejar-funcionario.use-case.ts
    │   │   └── remanejar-funcionario.use-case.spec.ts
    │   ├── dto/
    │   │   └── funcionario-gerencia-response.dto.ts   # forma da resposta do GET
    │   └── repositories/
    │       ├── http-gerencia.repository.ts
    │       ├── http-gerencia.repository.spec.ts
    │       ├── arquivo-snapshot.repository.ts
    │       └── arquivo-relatorio.repository.ts
    └── workers/
        └── remanejamento/
            ├── main.ts               # bootstrap standalone + exit code
            ├── remanejamento-worker.module.ts
            ├── remanejamento.worker.ts
            └── remanejamento.worker.spec.ts
```

---

## 4. Padroes Arquiteturais

### 4.1 Clean Architecture (skills de camada, binding `node-nestjs`)

| Camada | Localizacao | Responsabilidade |
|--------|-------------|------------------|
| **Domain model** | `src/remanejamento/entities/`, `contracts/` | Tipos de domínio (`Lotacao`, `Destino`, `ResultadoFuncionario`, `PassoRemanejamento`) e contratos abstratos dos repositórios |
| **Domain service** | `src/remanejamento/services/` | `PlanejarRemanejamentoDomainService`: dada a `Lotacao` e o `Destino`, devolve a lista ordenada de passos. Função pura (regras 3.1, 3.10 e 3.12 do PRD) |
| **Use case** | `src/remanejamento/use-cases/` | `RemanejarFuncionarioUseCase`: consulta → grava snapshot → planeja → executa os passos; converte qualquer falha em `ResultadoFuncionario` com `FALHA` e o passo |
| **Repository** | `src/remanejamento/repositories/` | Único ponto de I/O: HTTP da API de gerência (com ritmo) e arquivos JSON de snapshot e relatório |
| **Worker** | `src/workers/remanejamento/` | Bootstrap standalone, laço sequencial sobre `USER_IDS`, isolamento por funcionário, relatório final, exit code |
| ~~Handler~~ | — | **Não se aplica**: não há entrada HTTP |

### 4.2 Padroes de Dominio

| Padrao | Descricao |
|--------|-----------|
| **Contrato como classe abstrata** | `GerenciaRepository`, `SnapshotRepository` e `RelatorioRepository` são `abstract class`, que servem de token de DI no Nest; o caso de uso nunca importa axios nem `fs` |
| **Plano de passos** | O domain-service devolve `PassoPlanejado[]` (`{ passo, alvoId }`); o caso de uso só os executa em ordem. Assim a regra de ordem e de pulo fica testável sem I/O |
| **Erro com passo** | Cada falha de I/O é embrulhada em `FalhaPassoError(passo, alvoId, status?, mensagem)`; o caso de uso captura e monta o `ResultadoFuncionario` |
| **Sem exceções vazando do item** | O use case **nunca** lança para o worker por falha de um funcionário: sempre devolve um resultado. Exceção só em falha de infraestrutura global (ex.: não consegue criar `output/`) |

### 4.3 Convencoes de Arquivos

| Tipo | Padrão | Exemplo |
|------|--------|---------|
| Entidade | `{nome}.entity.ts` | `lotacao.entity.ts` |
| Contrato | `{nome}.repository.ts` em `contracts/` | `gerencia.repository.ts` |
| Implementação | `{tecnologia}-{nome}.repository.ts` | `http-gerencia.repository.ts` |
| Domain service | `{acao}-{modulo}.domain-service.ts` | `planejar-remanejamento.domain-service.ts` |
| Use case | `{acao}-{modulo}.use-case.ts` | `remanejar-funcionario.use-case.ts` |
| Teste | `{arquivo}.spec.ts`, ao lado do arquivo | `ritmo.service.spec.ts` |

---

## 5. Stack Tecnologica

| Camada | Tecnologia |
|--------|------------|
| **Runtime** | Node.js 20 LTS |
| **Linguagem** | TypeScript 5 (`strict: true`) |
| **Framework** | NestJS 10+ standalone (`@nestjs/core`, `@nestjs/common`), sem `@nestjs/platform-*` |
| **Configuração** | `@nestjs/config` + `zod` (validação e conversão do `.env`) |
| **Cliente HTTP** | `@nestjs/axios` + `axios` + `rxjs` (`firstValueFrom`) |
| **Persistência** | Arquivos JSON locais (`node:fs/promises`), sem banco |
| **Logging** | `Logger` do `@nestjs/common` (console) |
| **Testes** | Jest + `ts-jest` + `@nestjs/testing` (dublês via `useValue`) |
| **Qualidade** | ESLint + Prettier (preset do Nest CLI) |
| **Gerenciador de pacotes** | npm (`package-lock.json` versionado) |
| **Infra / Deploy** | Nenhuma: execução local pelo operador (STACK-MAIN sem Infra) |

---

## 6. Topicos Especificos do Projeto

### 6.1 Configuração (`.env`)

| Variável | Tipo após validação | Regra Zod | Exemplo |
|----------|--------------------|-----------|---------|
| `USER_IDS` | `number[]` | string JSON → array não vazio de inteiros positivos | `[10059,10060]` |
| `COD_DEPARTAMENTO` | `number` | `z.coerce.number().int().positive()` | `18` |
| `COD_SETOR` | `number` | idem | `993` |
| `COD_GRUPO` | `number` | idem | `599` |
| `TOKEN_ACESSO` | `string` | não vazia | `<valor do cookie NovoRevan>` |
| `X_AUTH_BRISANET` | `string` | não vazia | `<valor do header X-Auth-Brisanet>` |
| `DOMINIO_URL` | `string` | URL `http(s)`, sem barra final (normalizada) | `https://<host-do-ambiente>` |
| `RITMO_MS` | `number` | opcional, default `1000`, **mínimo 1000** | `1000` |
| `HTTP_TIMEOUT_MS` | `number` | opcional, default `30000` | `30000` |

- Validação no `ConfigModule.forRoot({ validate })`. Erro → `Logger.error` com
  a lista de variáveis inválidas (só nomes e motivos, **nunca valores**) e
  `process.exitCode = 1`, antes de qualquer requisição (PRD 1.6).
- `.env.example` versionado; `.env` no `.gitignore`.

### 6.2 Autenticação nas requisições

Toda requisição sai do `HttpGerenciaRepository` com apenas:

```
Accept: */*
Content-Type: application/json; charset=UTF-8   (quando há corpo)
Cookie: NovoRevan=${TOKEN_ACESSO}
X-Auth-Brisanet: ${X_AUTH_BRISANET}
```

Os headers de navegador dos curls de origem (`User-Agent`, `sec-ch-*`,
`Sec-Fetch-*`, `Referer`, `Origin`, cookie `_dd_s`) **não** são enviados. Se o
teste em homologação mostrar que a API exige algum deles, ele entra como
constante não sensível em `http-gerencia.repository.ts` (premissa do PRD).

### 6.3 Mapa de endpoints (API admin de gerência)

Base: `${DOMINIO_URL}/remoto/gerencia/admin`

| Passo | Método e caminho | Corpo |
|-------|------------------|-------|
| `CONSULTA` | `GET /funcionario/:userId` | — |
| `REMOVER_GRUPO` | `DELETE /grupo/:grupoId/funcionarios` | `{"funcionarios":[{"id":"<userId>"}]}` (id **string**) |
| `REMOVER_SETOR` | `DELETE /funcionario/setor/:setorId` | `{"funcionarios":[{"id":"<userId>"}]}` (id **string**) |
| `TROCAR_DEPARTAMENTO` | `PUT /funcionario/:userId/departamento` | `{"base_departamento_id": COD_DEPARTAMENTO}` |
| `INCLUIR_SETOR` | `POST /funcionario/setor/:COD_SETOR` | `{"funcionarios":[{"id": userId, "supervisor": false}]}` (id **número**) |
| `INCLUIR_GRUPO` | `POST /grupo/:COD_GRUPO/funcionarios` | `{"funcionarios":[{"id": userId, "supervisor": false}]}` (id **número**) |

Resposta do `GET` (campos usados; `FuncionarioGerenciaResponseDto`):
`departamento_id: number`, `setores: { setor_id: number; setor_nome: string; base_funcionario_setor_supervisor: boolean }[]`,
`grupos: { grupo_id: number; grupo_nome: string; supervisor: boolean }[]`.
Resposta sem esses campos, ou com tipo inesperado, é falha no passo `CONSULTA`.

Qualquer status fora de 2xx, timeout ou erro de rede é `FalhaPassoError`.
**Sem retry na v1**: um retry automático dobraria a carga e o operador decide
o reprocessamento a partir do relatório.

### 6.4 Controle de ritmo (PRD §4)

- `RitmoService` (singleton) guarda o instante da última requisição. Antes de
  **cada** chamada HTTP, `aguardarVez()` espera `max(0, RITMO_MS - decorrido)`.
- O worker processa um funcionário por vez com `for … of` + `await`, sem
  `Promise.all`. Juntos, os dois garantem no máximo uma requisição em voo e o
  intervalo mínimo de 1 s entre requisições (PRD 4.1–4.3).
- `RITMO_MS < 1000` é rejeitado pela validação de config.

### 6.5 Snapshot e relatório (PRD §2 e §5)

- O timestamp da execução é gerado uma única vez no bootstrap (ISO com `:`
  trocado por `-`, ex.: `2026-11-16T14-30-00`) e compartilhado pelos dois
  arquivos.
- **Snapshot** `output/snapshots/snapshot-<ts>.json`: objeto `{ [userId]: { departamento_id, setores_ids, grupos_ids } }`. A cada funcionário consultado, o repositório atualiza o objeto em memória e **regrava o arquivo inteiro** (temp + `rename`, escrita atômica) **antes** de o caso de uso executar o primeiro passo de alteração (PRD 2.5). Se a gravação falhar, o resultado é `FALHA` em `SNAPSHOT` e nada é alterado.
- **Relatório** `output/relatorios/relatorio-<ts>.json`: `{ execucao: { inicio, fim, dominio, destino, total, sucessos, falhas }, resultados: ResultadoFuncionario[] }`. Também sai resumido no console ao final.
- Diretórios criados com `mkdir({ recursive: true })`.

### 6.6 Log e exit code

| Situação | Log | Exit code |
|----------|-----|-----------|
| Config inválida | `error`: variáveis inválidas | `1` |
| Erro inesperado de infraestrutura (ex.: não cria `output/`) | `error` com stack | `1` |
| Lote concluído, todos `REMANEJADO` | `log`: resumo | `0` |
| Lote concluído com ao menos um `FALHA` | `error` por falha durante a execução, mais o resumo | `2` |

- Progresso: `log` por funcionário (`[3/40] user 10059 → REMANEJADO`).
- Falha: `error` com `userId`, `passo`, `alvoId`, status HTTP e corpo resumido (até 500 caracteres).
- **Redação:** o `HttpGerenciaRepository` nunca loga headers nem a config inteira; a mensagem de erro do axios é reconstruída sem `config.headers`.

---

## 7. Modulos do Sistema

| Modulo | Descricao | Entidades Principais |
|--------|-----------|---------------------|
| **config** | Carrega e valida o `.env`; expõe a config tipada | `Env` |
| **shared/ritmo** | Intervalo mínimo entre requisições | `RitmoService` |
| **remanejamento** | Domínio, caso de uso e adapters do remanejamento | `Lotacao`, `Destino`, `PassoRemanejamento`, `ResultadoFuncionario` |
| **workers/remanejamento** | Ponto de entrada, laço do lote, relatório, exit code | `RemanejamentoWorker` |

---

## 8. Integracoes Externas

| Integracao | Proposito | Prioridade |
|------------|-----------|------------|
| **API admin do sistema de gerência** (`/remoto/gerencia/admin`) | Consultar lotação e remanejar (grupo, setor, departamento) | P0 |

---

## 9. Decisoes Arquiteturais

| Decisao | Justificativa |
|---------|---------------|
| NestJS standalone (sem HTTP) | Stack declarada no `STACK-MAIN.md`; o binding `worker`/`node-nestjs` prevê `createApplicationContext`, que dá DI e testabilidade sem subir servidor |
| Sem skill `handler` | O script não expõe endpoint |
| `@nestjs/axios` *(default)* | Injetável e mockável por `useValue`; erro padronizado com status e corpo |
| `@nestjs/config` + Zod *(default)* | Converte `USER_IDS` para `number[]`, tipa a config e falha cedo com mensagem por variável |
| Jest *(default)* | Padrão do Nest CLI; funciona com decorators sem configuração extra |
| `X_AUTH_BRISANET` em variável de ambiente | O valor aparecia fixo no documento de origem; é tratado como segredo (PRD 1.4) |
| Plano de passos no domain-service | A ordem e os pulos (3.1/3.10/3.12) ficam em função pura, testada sem I/O |
| Sequencial + `RitmoService` ≥ 1 s | Requisito do usuário: não sobrecarregar a API nem parecer DDoS |
| Sem retry automático | Evita carga extra; o relatório indica quem reprocessar |
| Um snapshot por execução, escrita atômica | Não sobrescreve histórico (PRD 2.4); arquivo íntegro mesmo com interrupção |
| Exit code 2 para lote parcial | Permite distinguir em script/CI um lote com falhas de um erro de configuração |

---

## 10. Convencoes de Naming

### Codigo

| Elemento | Convencao | Exemplo |
|----------|-----------|---------|
| Classes | PascalCase + sufixo da camada | `RemanejarFuncionarioUseCase`, `HttpGerenciaRepository` |
| Enums | PascalCase; valores UPPER_SNAKE | `PassoRemanejamento.REMOVER_GRUPO` |
| Métodos | camelCase, verbo em português | `buscarLotacao`, `removerDeGrupo` |
| Propriedades de domínio | camelCase | `setoresIds` |
| DTOs da API externa | snake_case, espelhando o JSON | `departamento_id`, `grupo_id` |
| Variáveis de ambiente | UPPER_SNAKE | `COD_DEPARTAMENTO` |
| Arquivos | kebab-case + sufixo | `planejar-remanejamento.domain-service.ts` |

### Banco de Dados

Não se aplica (sem banco). O snapshot usa as chaves do documento de origem:
`departamento_id`, `setores_ids`, `grupos_ids`.

---

## 11. Testes

| Tipo | Ferramenta | Localizacao | Escopo |
|------|------------|-------------|--------|
| Unitário — domínio | Jest | `services/*.spec.ts` | Ordem dos passos; pular remoção sem grupos ou setores; não remover nem reincluir o destino já atribuído |
| Unitário — use case | Jest + `@nestjs/testing` | `use-cases/*.spec.ts` | Snapshot antes de qualquer alteração; parar no primeiro passo com falha; mapear `FalhaPassoError` para `ResultadoFuncionario` |
| Unitário — repository HTTP | Jest (HttpService mockado) | `repositories/*.spec.ts` | Método, URL, corpo (id string vs número), headers de auth, mapeamento de erro sem vazar headers |
| Unitário — ritmo | Jest fake timers | `shared/ritmo/*.spec.ts` | Intervalo ≥ `RITMO_MS` entre chamadas consecutivas |
| Unitário — config | Jest | `config/*.spec.ts` | Variável ausente ou inválida; `USER_IDS` malformado; `RITMO_MS < 1000` |
| Unitário — worker | Jest | `workers/**/*.spec.ts` | Laço sequencial, isolamento por item, contagem, exit code 0/2 |
| Validação manual | Execução real | Homologação (`DOMINIO_URL` de homolog) | Lote de 1–2 funcionários de teste antes do primeiro uso em produção |

Meta: cobertura ≥ 80% em `src/remanejamento` e `src/shared`.

---

## 12. Techspecs de Features

O projeto tem um único módulo de negócio, e os detalhes de cada entrega vão
para as changes OpenSpec (`openspec/changes/<change>/`), uma por fase do Roadmap.

---

## 13. Referencias

- **PRD Global**: `docs/specs/kakashi-script-prd-global.md`
- **Roadmap**: `docs/specs/kakashi-script-roadmap.md`
- **Documento de origem**: `docs/doc-tecnica.md`
- **Stack e bindings**: `STACK-MAIN.md`; `.claude/skills/{domain-model,domain-service,use-case,repository,worker}/references/bindings/node-nestjs.md`
- **NestJS standalone**: https://docs.nestjs.com/standalone-applications
