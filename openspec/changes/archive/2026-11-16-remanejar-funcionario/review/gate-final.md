# Gate final — remanejar-funcionario

Data: 2026-11-16 · Orquestrador (openspec-orchestrate-apply) · Subagentes: sonnet · effort medium · modo autônomo

## Veredito: APROVADO COM RESSALVAS (sem bloqueante)

| Gate | Resultado | Relatório |
|---|---|---|
| Testes | Jest: 11 suítes, 102 passando / 0 falhando / 0 pulados · 2 rodadas idênticas · cobertura de linhas 97,5% · teste de diretório somente leitura executado (usuário não root) · E2E N/A | — |
| openspec-qa | APROVADO (ciclo 0): 32/32 cenários WHEN/THEN, mais verificação independente com servidor HTTP local (ordem, corpos, cookie/header, 302 não seguido, timeout, ritmo ≈ 1000 ms, segredos mascarados) | `qa/report.md` |
| Fidelidade ao protótipo | N/A: sem UI nem protótipo | — |
| quick-code-review | APROVADO COM RESSALVAS: 0 críticos, 0 atenção, 3 sugestões | `review/report.md` |
| security-deep-review | APPROVED_WITH_NOTES (5 Baixa) → re-review do delta do ciclo 1: APROVADO COM RESSALVAS (2 Baixa residuais) | `security/report.md` |
| dba-partner | N/A: sem banco de dados | — |
| Ciclos de correção | 1/3 | — |

## Endurecimentos / correções aplicados
- F1: IDs vindos da API (`departamento_id`, `setor_id`, `grupo_id`) precisam ser inteiros positivos e safe. Um ID inválido falha no passo `CONSULTA`, sem nenhuma alteração.
- F3: toda requisição sai com `proxy: false`, `maxRedirects: 0` e `maxContentLength`/`maxBodyLength` de 1 MiB, para que cookie e header não passem por proxy de ambiente.
- F4: `output/snapshots` é criado com modo 0700 e os snapshots com 0600. O `.tmp` órfão é removido quando a escrita falha. O README documenta a retenção.
- F5: a máscara cobre o segredo literal, a forma escapada em JSON e a forma `encodeURIComponent`, sempre antes do truncamento.
- Observação do QA: novo teste comprova que o arquivo anterior fica íntegro e a memória é revertida quando a escrita falha.

## Riscos aceitos
- `DOMINIO_URL` aceita `http`; o uso principal será `https`. Decidido pelo usuário em 2026-11-16.
- Sem rollback automático. Decisão do PRD; o snapshot permite reverter manualmente.
- O valor real de `X-Auth-Brisanet` foi exposto fora do git. A troca é pendência do usuário.
- Residual de segurança (Baixa): a máscara não cobre ecos exóticos do segredo (`\/` escapado, base64). Improvável com token opaco; aceito pelo orquestrador.

## Pendências
- **F2 (decisão do usuário/DPO):** o corpo de erro da API, mascarado e truncado em 500 caracteres, vai ao log e ao resultado (`remanejar-funcionario.use-case.ts:81-83`) e pode conter dado pessoal. A spec atual pede essa mensagem. A alternativa é logar só status e `statusText`/`code`.
- Base legal LGPD do tratamento não documentada. Depende do controlador/DPO.
- Sugestão do review: o caso de uso importa `LIMITE_MENSAGEM` de `repositories/` (dependência invertida). Mover para `entities/` ou `errors/` na próxima change.
- Sugestão do review: `userId` repetido sobrescreveria o snapshot. Na prática não ocorre, porque `USER_IDS` com duplicados é rejeitado pela config desde a `fundacao-script`. Manter a garantia na change do lote.
- Residual de segurança (Baixa): o `mode` 0700 do `mkdir` não altera um `output/` que já existe. Avaliar `chmod` explícito na change do lote.
- Ressalva da fundação ainda aberta: ramos de erro do `main.ts` sem teste. Escopo da change `executar-lote-e-relatorio`.
