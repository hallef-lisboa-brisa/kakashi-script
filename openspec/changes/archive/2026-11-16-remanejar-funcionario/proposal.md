# Proposal

## Why

A fundação (change `fundacao-script`) entregou configuração validada e controle
de ritmo, mas o script ainda não remaneja ninguém. Esta change entrega o núcleo
do produto: remanejar **um** funcionário de ponta a ponta. Ela consulta a
lotação atual, grava o snapshot antes de qualquer alteração, remove o
funcionário dos grupos e setores atuais, troca o departamento e o inclui no
setor e no grupo de destino. Uma falha fica isolada e rastreável
(PRD §2 e §3; Fase 2 do Roadmap).

## What Changes

- Consultar a lotação atual do funcionário na API admin de gerência (`GET /funcionario/:id`) e validar a forma da resposta.
- Gravar o snapshot `{ departamento_id, setores_ids, grupos_ids }` do funcionário em `output/snapshots/snapshot-<timestamp>.json`, um arquivo por execução e chaveado por `user_id`. A gravação é atômica e acontece **antes** de qualquer alteração.
- Planejar e executar os passos em ordem fixa: remover de cada grupo atual → remover de cada setor atual → trocar o departamento → incluir no setor de destino → incluir no grupo de destino. O setor e o grupo de destino em que o funcionário já está não são removidos nem reincluídos.
- Enviar toda requisição com cookie `NovoRevan=<TOKEN_ACESSO>` e header `X-Auth-Brisanet: <X_AUTH_BRISANET>`, pelo controle de ritmo (≥ 1 s entre requisições, nunca concorrentes) e com timeout `HTTP_TIMEOUT_MS`.
- Na primeira falha, parar os passos restantes **daquele** funcionário e devolver um resultado `FALHA` com o passo, o alvo, o status HTTP e uma mensagem resumida. Sem rollback automático e sem retry.
- Nunca expor cookie, header de autenticação nem token em erro, log ou snapshot.
- Remover o reexport redundante de `ENV` em `src/config/app-config.module.ts` (sugestão do gate da fundação).

Fora desta change: o laço sobre `USER_IDS`, o relatório final, os exit codes de
lote parcial e o README de operação (change `executar-lote-e-relatorio`). O
`npm run remanejar` continua só validando a configuração até lá.

## Capabilities

### New Capabilities

- `remanejamento-funcionario`: remanejamento de um funcionário na API de gerência. Cobre a consulta da lotação, a ordem e o pulo de passos, o contrato de cada chamada, a interrupção na primeira falha, o resultado por funcionário e a proteção das credenciais nas falhas.
- `snapshot-lotacao`: registro da lotação anterior de cada funcionário processado, num arquivo por execução, gravado antes de qualquer alteração, para auditoria e reversão manual.

### Modified Capabilities

<!-- Nenhuma: configuracao-execucao e ritmo-requisicoes são usados sem mudança de requisito. -->

## Impact

- **Código novo:** módulo `src/remanejamento/` (entities, contracts, errors, services, use-cases, dto, repositories) e provider de contexto da execução (timestamp).
- **Dependências:** `@nestjs/axios` e `axios`.
- **Sistemas externos:** API admin do sistema de gerência (`/remoto/gerencia/admin`): 1 GET, 2 DELETE, 1 PUT e 2 POST. Até a change `executar-lote-e-relatorio` ela só é exercitada por testes com HTTP mockado; o primeiro contato real acontece na Fase 4 (homologação).
- **Disco:** cria `output/snapshots/` (já no `.gitignore`).
- **Catálogo Backstage:** não se aplica (dispensado pelo usuário em 2026-11-16, porque o script é temporário).
