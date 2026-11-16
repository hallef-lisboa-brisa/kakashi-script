# Gate final — executar-lote-e-relatorio

Data: 2026-11-16 · Orquestrador (openspec-orchestrate-apply) · Subagentes: sonnet · effort medium · modo autônomo

## Veredito: APROVADO

| Gate | Resultado | Relatório |
|---|---|---|
| Testes | Jest: 17 suítes, 147 passando / 0 falhando / 0 pulados · 3 rodadas idênticas · `main.spec` com servidor HTTP local em cerca de 10 s · E2E Playwright N/A | — |
| openspec-qa | APROVADO (ciclo 0): 23/23 cenários, mais verificação de ponta a ponta com o `dist/` contra um servidor local. Re-QA do delta: APROVADO (exit 0/2/130/143, SIGINT no meio do lote, `output/` 0755→0700, symlink recusado, nenhum sentinela, repositório intocado) | `qa/report.md` |
| Fidelidade ao protótipo | N/A: sem UI nem protótipo | — |
| quick-code-review | APROVADO: 0 achados, 11/11 tasks, 9/9 decisões de design | `review/report.md` |
| security-deep-review | APPROVED_WITH_NOTES (5 Baixa) → re-review do delta do ciclo 1: APROVADO | `security/report.md` |
| dba-partner | N/A: sem banco de dados | — |
| Ciclos de correção | 1/3 | — |

## Endurecimentos / correções aplicados
- S1: uma falha em `app.close()` depois do lote não troca mais o exit code por 1. O exit fica 2 e o log avisa que o lote já executou e que o relatório deve ser conferido.
- S2: novo helper `src/shared/arquivo/escrita-segura.ts`, usado pelo snapshot e pelo relatório. Ele recusa symlink em `output/` e nos subdiretórios, aplica `chmod 0700` também em `output/` já existente e grava o `.tmp` com `wx` e modo 0600, tratando EEXIST com segurança.
- S3: o segundo SIGTERM força a saída com 143, e o segundo SIGINT continua com 130. Spec e README atualizados.
- S5: o README recomenda retenção de no máximo 30 dias, com o comando `find output -type f -mtime +30 -delete`.
- Pendências herdadas que entraram nesta change:
  - `LIMITE_MENSAGEM` saiu de `repositories/`;
  - `chmod` explícito nos diretórios de saída;
  - ramos de erro do `main.ts` testados;
  - `userId` duplicado continua impossível (config rejeita).

## Riscos aceitos
- F2: o corpo de erro da API, mascarado e truncado em 500 caracteres, vai para o log, o resultado e o relatório (arquivo 0600). Decidido pelo usuário em 2026-11-16.
- `DOMINIO_URL` aceita `http`; o uso principal será `https`. Decidido pelo usuário em 2026-11-16.
- Sem rollback automático (PRD); o snapshot permite reverter manualmente.
- O valor real de `X-Auth-Brisanet` foi exposto fora do git; a troca é pendência do usuário.
- Residual (Baixa): janela TOCTOU entre `lstat` e `chmod` em `escrita-segura.ts:5-11`. Só seria explorável por outro usuário com escrita em `output/`, um risco desprezível numa CLI local. Aceito pelo orquestrador.
- Residual (Baixa): um SIGINT seguido de SIGTERM, ou o inverso, também força a saída, com o código do segundo sinal. O comportamento é conservador, mas não está descrito na spec. Aceito pelo orquestrador.

## Pendências
- Fase 4 do Roadmap (ação do operador): validar em homologação com 1 ou 2 IDs de teste e confirmar a premissa de headers mínimos (Techspec §6.2).
- Base legal LGPD do tratamento ainda não documentada. Depende do controlador/DPO.
- F-05 da fundação: hooks em `.claude/settings.json` com `npx -y @brisanet/harness` sem versão fixa. Depende do usuário ou do time do harness.
- F-04 da fundação: avisos de vulnerabilidade só em devDependencies. Reavaliar ao atualizar `@nestjs/cli` e `jest`.
