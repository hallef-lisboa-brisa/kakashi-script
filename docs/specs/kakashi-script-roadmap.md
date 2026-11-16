# Roadmap de Desenvolvimento - Kakashi Script

> **Versao:** 1.0.0 | **Data:** Novembro/2026 | **Baseado em:** PRD v1.0.0 + Techspec v1.0.0

---

## Visao Geral

Script NestJS standalone (sem HTTP, sem banco) que remaneja funcionários em lote
pela API admin de gerência. O escopo é pequeno e o caminho crítico é linear:
base do projeto e config → domínio e adapters → worker do lote e relatório →
validação em homologação → catálogo → uso em produção. Cada fase vira uma
change OpenSpec.

### Premissas do Roadmap

- **Equipe estimada:** 1 desenvolvedor (a definir; estimativas consideram 1 pessoa em tempo parcial)
- **Inicio previsto:** a definir
- **Metodologia:** Kanban, uma change OpenSpec por fase
- **Sprints de:** não se aplica (fluxo contínuo); ritmo de referência em semanas

---

## Linha do Tempo

```
Fase 1        Fase 2              Fase 3          Fase 4          Fase 5
[====]        [========]          [=====]         [====]          [==]
Sem 1         Sem 1-2             Sem 2           Sem 3           Sem 3
Fundação      Core remanejamento  Lote+relatório  Homologação     Backstage   ──► uso em produção
```

---

## Fases

### Fase 1: Fundação (Semana 1)

**Objetivo:** Projeto NestJS standalone rodando, com configuração validada e controle de ritmo pronto.

**Change OpenSpec sugerida:** `fundacao-script`

**Modulos/Entregas:**
- [ ] `git init`, `.gitignore` (`.env`, `output/`, `dist/`, `node_modules/`)
- [ ] Projeto NestJS 10+ / TypeScript strict / Node 20, sem `platform-*`; ESLint + Prettier; Jest + `@nestjs/testing`
- [ ] `src/config/`: `ConfigModule` + schema Zod com todas as variáveis da Techspec §6.1 (incl. `X_AUTH_BRISANET`, `RITMO_MS ≥ 1000`)
- [ ] `.env.example` sem valores sensíveis
- [ ] `src/shared/ritmo/RitmoService` + testes com fake timers
- [ ] `src/workers/remanejamento/main.ts` com bootstrap standalone (só valida config e encerra) e script `npm run remanejar`

**Criterio de Conclusao:**
- `npm run remanejar` com `.env` inválido termina com exit 1 e lista as variáveis com problema, sem imprimir valores
- `npm test` e `npm run lint` passam; `RitmoService` testado

**Dependencias:** Nenhuma (ponto de partida)

**Skills:** `worker` (bootstrap e config)

**Riscos:**
- Valor de `X-Auth-Brisanet` copiado do documento de origem para o código ou para o git — **mitigação:** só no `.env` (gitignored); revisar o `doc-tecnica.md` e avaliar a troca do valor exposto

---

### Fase 2: Core do Remanejamento (Semanas 1-2)

**Objetivo:** Remanejar **um** funcionário de ponta a ponta (consulta → snapshot → passos), com falha isolada e rastreada.

**Change OpenSpec sugerida:** `remanejar-funcionario`

**Modulos/Entregas:**
- [ ] Entidades: `Lotacao`, `Destino`, `PassoRemanejamento`, `ResultadoFuncionario`; `FalhaPassoError`
- [ ] Contratos: `GerenciaRepository`, `SnapshotRepository`
- [ ] `PlanejarRemanejamentoDomainService` (PRD 3.1, 3.10, 3.12: ordem, pulo sem grupos ou setores, destino já atribuído)
- [ ] `HttpGerenciaRepository` (`@nestjs/axios`): 6 chamadas da Techspec §6.3, headers de auth, `RitmoService` antes de cada requisição, erro sem vazar headers
- [ ] `ArquivoSnapshotRepository`: arquivo por execução, escrita atômica
- [ ] `RemanejarFuncionarioUseCase`: snapshot antes de alterar; para no primeiro passo com falha; devolve `ResultadoFuncionario`

**Criterio de Conclusao:**
- Testes unitários cobrem os cenários da Techspec §11 (domínio, use case, repository HTTP); cobertura ≥ 80% em `src/remanejamento`
- Teste comprova que nenhum DELETE/PUT/POST ocorre se o snapshot não foi gravado

**Dependencias:** Fase 1 completa (config tipada e `RitmoService`)

**Skills:** `domain-model`, `domain-service`, `repository`, `use-case`

**Riscos:**
- Contrato da API sem documentação formal (capturado do navegador) — **mitigação:** DTO de resposta validado em runtime; falha clara no passo `CONSULTA`
- Diferença de tipo do `id` (string nos DELETE, número nos POST) — **mitigação:** teste de repository que fixa o corpo exato de cada chamada

---

### Fase 3: Execução em Lote e Relatório (Semana 2)

**Objetivo:** Processar `USER_IDS` inteiro com segurança e entregar o relatório final.

**Change OpenSpec sugerida:** `executar-lote-e-relatorio`

**Modulos/Entregas:**
- [ ] `RemanejamentoWorker`: laço sequencial, progresso `[i/N]`, isolamento por funcionário
- [ ] `RelatorioRepository` + `ArquivoRelatorioRepository` (`output/relatorios/relatorio-<ts>.json`, mesmo timestamp do snapshot)
- [ ] Resumo no console (total, sucessos, falhas com o passo de cada uma)
- [ ] Exit codes 0 / 1 / 2 (Techspec §6.6)
- [ ] `README.md`: como configurar o `.env`, executar, ler o snapshot e o relatório e reverter manualmente

**Criterio de Conclusao:**
- Teste do worker: lote misto (sucesso + falha) gera relatório correto e exit 2; lote todo ok gera exit 0
- Nenhum token ou header de autenticação aparece em log, snapshot ou relatório (teste de redação)

**Dependencias:** Fase 2 completa (use case e repositórios)

**Skills:** `worker`

**Riscos:**
- Lote grande demora (≥ 1 s por requisição) e o token de sessão expira no meio — **mitigação:** README orienta lotes menores; as falhas por 401/403 ficam no relatório para reprocessar só os IDs em falha

---

### Fase 4: Validação em Homologação (Semana 3)

**Objetivo:** Confirmar o comportamento contra a API real antes de qualquer uso em produção.

**Modulos/Entregas:**
- [ ] Execução com `DOMINIO_URL` de homologação e 1–2 funcionários de teste
- [ ] Confirmar a premissa de headers mínimos (Techspec §6.2); se a API exigir headers de navegador, incluí-los como constantes não sensíveis
- [ ] Conferir na interface que o funcionário ficou só no departamento, setor e grupo de destino
- [ ] Simular uma falha (ex.: `COD_GRUPO` inexistente) e validar relatório e snapshot
- [ ] Testar o cenário "destino já atribuído" (PRD 3.12)

**Criterio de Conclusao:**
- Evidência (relatório e snapshot de homologação, sem segredos) anexada à change ou ao chamado
- Premissas do PRD confirmadas ou o PRD/Techspec atualizados

**Dependencias:** Fase 3 completa; acesso e token válidos em homologação

**Riscos:**
- Homologação sem massa de funcionários de teste — **mitigação:** pedir IDs de teste à área responsável antes da semana 3

---

### Fase 5: Catalogo Backstage (Semana 3) — DISPENSADA

> **Dispensada pelo usuário em 2026-11-16:** script temporário, de uso por poucos dias; não será catalogado no Backstage.

**Objetivo:** Registrar o sistema no Software Catalog (Location/Component/API/Resource) a partir do estado real do código.

**Modulos/Entregas:**
- [ ] Executar a skill `catalogar-backstage` no repositório
- [ ] `catalog-info.yaml` no git
- [ ] Relações `consumesApis` / `dependsOn` batendo com as APIs reais (API admin de gerência)

**Criterio de Conclusao:**
- Descritores no git, sem segredos, owner e system confirmados (fail closed)

**Dependencias:** implementação concluída neste repositório (Fases 1–4). Executar **antes** do uso em produção.

**Skills:** `catalogar-backstage`

---

### Depois do roadmap: uso em produção

Primeira execução em produção com um lote pequeno e acompanhado, guardando o
snapshot e o relatório no chamado. Se a mudança exigir aprovação formal, use a
skill `rfc-change-request`.

---

## Marcos (Milestones)

| Marco | Fase | Entrega |
|-------|------|---------|
| **Base pronta** | Fase 1 | Projeto roda, config validada, ritmo garantido |
| **Um funcionário remanejado** | Fase 2 | Fluxo completo de um ID com snapshot e falha isolada (em testes) |
| **MVP** | Fase 3 | Lote completo com relatório e exit code |
| **v1.0** | Fase 4 + 5 | Validado em homologação e catalogado; liberado para produção |

---

## Matriz de Dependencias

| Modulo | Depende de |
|--------|-----------|
| `config` | — |
| `shared/ritmo` | `config` (`RITMO_MS`) |
| `remanejamento` (entities, contracts, domain-service) | — |
| `remanejamento/repositories` | `config`, `shared/ritmo`, contracts |
| `remanejamento/use-cases` | domain-service, contracts |
| `workers/remanejamento` | `config`, use case, `RelatorioRepository` |

---

## Priorizacao por Valor

| Prioridade | Modulos | Justificativa |
|------------|---------|---------------|
| **P0 - Critico** | config, ritmo, remanejamento (domínio, HTTP, snapshot, use case) | Sem isso não há remanejamento seguro |
| **P1 - Importante** | worker do lote, relatório, exit code, README | Torna o uso em lote operável e auditável |
| **P2 - Desejavel** | Validação em homologação, catálogo Backstage | Obrigatórios antes de produção, mas não bloqueiam o desenvolvimento |
| **P3 - Futuro** | Dry-run, rollback automático, preservar supervisor | Fora de escopo da v1 (PRD) |

---

## Riscos Globais

| Risco | Probabilidade | Impacto | Mitigacao |
|-------|--------------|---------|-----------|
| Segredo (`X-Auth-Brisanet`) exposto no documento de origem e propagado | Média | Alto | Variável de ambiente; remover o valor do `doc-tecnica.md`; avaliar a troca do valor |
| Funcionário em estado intermediário (removido, sem destino) após falha | Média | Alto | Snapshot antes de alterar; relatório com o passo da falha; reversão manual guiada pelo README |
| Mudança não anunciada na API interna | Baixa | Alto | Validação do DTO no `GET`; erro explícito por passo |
| Token expira durante lote longo | Média | Médio | Lotes menores; reprocessar só os IDs em falha |
| Bloqueio por volume de requisições | Baixa | Médio | Sequencial, ≥ 1 s entre requisições, sem retry automático |

---

## Notas

- Estimativas para 1 desenvolvedor; com a skill `openspec-orchestrate-apply` as Fases 1–3 tendem a caber na faixa inferior.
- Dry-run e rollback automático são as extensões naturais da v2, se o uso recorrente justificar.
- A Fase 4 pode alterar a premissa de headers (Techspec §6.2) sem afetar a arquitetura.
