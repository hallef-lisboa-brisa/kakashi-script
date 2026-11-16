# Gate final — fundacao-script

Data: 2026-11-16 · Orquestrador (openspec-orchestrate-apply) · Subagentes: sonnet · effort medium · modo autônomo

## Veredito: APROVADO COM RESSALVAS (sem bloqueante)

| Gate | Resultado | Relatório |
|---|---|---|
| Testes | Jest: 4 suítes, 51 passando / 0 falhando / 0 pulados · 2 rodadas idênticas · cobertura 94,1% stmts / 73,1% branches · E2E N/A | — |
| openspec-qa | APROVADO (ciclo 0) — 22/22 cenários WHEN/THEN, processo validado com sentinelas de segredo | `qa/report.md` |
| Fidelidade ao protótipo | N/A — sem UI/protótipo | — |
| quick-code-review | APROVADO COM RESSALVAS — 0 críticos, 0 atenção, 2 sugestões | `review/report.md` |
| security-deep-review | APPROVED_WITH_NOTES → re-review do delta do ciclo 1: APROVADO | `security/report.md` |
| dba-partner | N/A — sem banco de dados | — |
| Ciclos de correção | 1/3 | — |

## Endurecimentos / correções aplicados
- F-01: `.gitignore` passa a ignorar `.env.*` (exceto `.env.example`) e `*.log`.
- F-03: `RITMO_MS` limitado a 1000–60000 e `HTTP_TIMEOUT_MS` a 1000–300000. `USER_IDS` e `COD_*` aceitam só safe integers. `USER_IDS` não aceita duplicados e tem no máximo 10000 IDs. Testes de regressão e spec atualizados.
- F-02 (parcial): `DOMINIO_URL` com credenciais embutidas (`user:pass@`) é rejeitado, e a mensagem não ecoa os valores.

## Riscos aceitos
- `DOMINIO_URL` aceita `http`; o uso principal será `https`. Decidido pelo usuário em 2026-11-16.
- O valor real do header `X-Auth-Brisanet` foi exposto fora do git (documento compartilhado); o arquivo local foi limpo na task 1.2. Decidido pelo usuário em 2026-11-16.
- F-04: 27 advisories de severidade baixa ou moderada, só em devDependencies (`npm audit --omit=dev` = 0). Registrado pelo orquestrador; reavaliar ao atualizar `@nestjs/cli` e `jest`.

## Pendências
- Sugestão do review: reexport redundante de `ENV` em `src/config/app-config.module.ts:6`. Depende de nada; tratar na próxima change.
- Sugestão do review: ramos de erro inesperado de `src/workers/remanejamento/main.ts` sem teste (branch 25%). Tratar na change `executar-lote-e-relatorio`, que reescreve o worker.
- F-05: hooks em `.claude/settings.json` executam `npx -y @brisanet/harness` sem versão fixa. Depende do usuário ou do time do harness; o orquestrador não alterou a configuração.
- F-06 (orientação): na change `remanejar-funcionario`, os erros do cliente HTTP devem logar só método, path, status e `erro.name`, com teste sentinela de vazamento de cookie e header.
- Troca do valor de `X-Auth-Brisanet` já exposto. Depende do usuário ou da área de segurança.
- Task 6.2 (catálogo Backstage) removida: catálogo dispensado pelo usuário, porque o script é temporário.
