# Relatório de QA — fundacao-script

## Resumo
- **Change:** fundacao-script
- **Data:** 2026-11-16
- **Nível:** worker (sem UI, sem endpoint HTTP, sem E2E Playwright)
- **Status:** APROVADO

Tasks: todas `[x]` em tasks.md.

## Checklist de Cenários WHEN/THEN
Arquivos: SCH=src/config/env.schema.ts (+ env.schema.spec.ts), MAIN=src/workers/remanejamento/main.ts (+ main.spec.ts), RIT=src/shared/ritmo/ritmo.service.ts (+ ritmo.service.spec.ts), MOD=src/config/app-config.module.ts.
Processo = `node dist/workers/remanejamento/main.js` executado em diretório temporário, `env -i`, sentinelas TOKEN_ACESSO=SENTINELA_TOKEN_123 / X_AUTH_BRISANET=SENTINELA_XAUTH_456.

| ID | Cenário | Status | Arquivos exercitados / Evidência |
|----|---------|--------|----------------------------------|
| CE-01 | Variável obrigatória ausente (COD_SETOR) → exit 1, cita COD_SETOR | PASSOU | SCH, MAIN, main.spec; processo: exit=1, "COD_SETOR é obrigatória" |
| CE-02 | Várias inválidas (sem TOKEN_ACESSO, DOMINIO_URL vazio) listadas juntas | PASSOU | SCH, env.schema.spec; processo: as duas na mesma mensagem |
| CE-03 | Configuração completa → exit 0 | PASSOU | SCH, MAIN, MOD, main.spec; processo: exit=0, log "2 funcionário(s), destino depto 18 / setor 5 / grupo 7" |
| CE-04 | USER_IDS=[10059,10060] mantém ordem | PASSOU | SCH, env.schema.spec |
| CE-05 | USER_IDS=[] → exit 1 | PASSOU | SCH, env.schema.spec |
| CE-06 | USER_IDS `10059,abc` / `[10059,"x"]` → exit 1 | PASSOU | SCH, env.schema.spec; processo (`10059,abc`): exit=1, USER_IDS inválido |
| CE-07 | COD_GRUPO=grupo-a → exit 1 | PASSOU | SCH, env.schema.spec; processo: exit=1, COD_GRUPO inválido |
| CE-08 | COD_DEPARTAMENTO=18 vira número | PASSOU | SCH, env.schema.spec; processo: "depto 18" |
| CE-09 | DOMINIO_URL com barra final normalizada | PASSOU | SCH, env.schema.spec; processo exit 0 com `https://exemplo.interno/` |
| CE-10 | DOMINIO_URL=exemplo.interno → exit 1 | PASSOU | SCH, env.schema.spec; processo: DOMINIO_URL inválido |
| CE-11 | Opcionais ausentes → 1000 / 30000 | PASSOU | SCH, env.schema.spec |
| CE-12 | RITMO_MS=500 → exit 1 "abaixo do mínimo de 1000" | PASSOU | SCH, env.schema.spec; processo: exit=1 |
| CE-13 | Falha com segredos definidos: nenhuma saída contém os valores | PASSOU | SCH(formatarErrosEnv), MAIN, main.spec; processo: 0 ocorrências de SENTINELA em stdout/stderr em todos os cenários |
| CE-14 | X_AUTH_BRISANET vazio: cita só o nome | PASSOU | SCH, env.schema.spec; processo: "X_AUTH_BRISANET não pode ser vazia" |
| CE-15 | Config inválida: sem HTTP e sem `output/` | PASSOU | MAIN, main.spec; processo: diretório temporário sem arquivos criados; `output/` inexistente na raiz (não há cliente HTTP nesta change) |
| CE-16 | .env.example com 9 variáveis, sem valores reais | PASSOU | .env.example (9 variáveis, placeholders); teste que carrega o arquivo em env.schema.spec |
| CE-17 | .env ignorado | PASSOU | `git check-ignore -v .env output/x dist/x coverage/x node_modules/x` → todos ignorados (.gitignore) |
| RR-01 | Requisições em sequência imediata respeitam RITMO_MS | PASSOU | RIT, ritmo.service.spec (relógio falso) |
| RR-02 | Intervalo já decorrido, sem espera extra | PASSOU | RIT, ritmo.service.spec |
| RR-03 | Primeira requisição sem espera | PASSOU | RIT, ritmo.service.spec |
| RR-04 | RITMO_MS=2000 | PASSOU | RIT, ritmo.service.spec |
| RR-05 | Solicitações simultâneas serializadas, em ordem | PASSOU | RIT, ritmo.service.spec (Promise.all; rejeição não trava a fila) |

## Resultados de Testes
- Build (`npm run build`): OK
- Lint (`npm run lint`): OK, sem erros
- Jest (`npm test`) rodada 1: 4 suítes passando / 0 falhando / 0 puladas; 43 testes passando / 0 falhando / 0 pulados
- Jest rodada 2 (consecutiva): idêntico, 43/43, sem intermitência
- Cobertura (`npm test -- --coverage`): total 93,75% stmts / 70,83% branches / 96,15% funcs; `shared/ritmo` 100% (meta >= 80%)
- Testes de integração/e2e: N/A (não há)

## Endpoints Validados (curl)
N/A — worker CLI sem endpoint HTTP.

## E2E via Playwright MCP
N/A — sem UI nem fluxo cliente-servidor.

## Verificação de Segurança
| Aspecto | Status |
|---------|--------|
| SQL/ORM | N/A (sem banco) |
| Guards de auth | N/A (sem endpoint) |
| Validação de input (Zod no boundary, antes do contexto Nest) | OK |
| Segredos via env, não hardcoded; nenhum valor em stdout/stderr | OK |
| prefixos do segredo exposto fora de tasks.md | OK (nenhuma ocorrência; `git grep` vazio) |
| `.env.example` sem valores reais | OK |
| TypeScript strict, sem `any` em código de produção | OK |

## Bugs Encontrados
Nenhum.

## Observações (não são bugs)
- Repositório sem commit inicial (`git status` lista tudo como não rastreado), conforme "Workflow follow-up" de tasks.md; `.env`, `output/`, `dist/`, `coverage/` não aparecem no status.
- Logs do Nest (inclusive o de sucesso) saem em stderr; sem impacto nos cenários.

## Conclusão
Todos os cenários WHEN/THEN passam; build, lint e testes OK em duas rodadas; nenhum segredo vazou. APROVADO.

## Fidelidade ao protótipo e checklist de UX
N/A — sem UI e sem protótipo.
