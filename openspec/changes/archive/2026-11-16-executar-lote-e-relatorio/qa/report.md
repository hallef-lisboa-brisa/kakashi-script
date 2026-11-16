# Relatório de QA — executar-lote-e-relatorio

## Resumo
- **Change:** executar-lote-e-relatorio
- **Data:** 2026-11-16
- **Nível:** worker/CLI (build + testes + verificação WHEN/THEN + execução ponta a ponta fora do repo). Sem UI, sem Playwright, sem RBAC.
- **Status:** APROVADO
- Tasks: todas `[x]` em tasks.md.

## Checklist de Cenários WHEN/THEN
Legenda de arquivos: UC = src/lote/use-cases/executar-lote.use-case(.spec).ts · MR = src/lote/services/montar-relatorio.domain-service(.spec).ts · FR = src/lote/services/formatar-resumo.ts · AR = src/lote/repositories/arquivo-relatorio.repository(.spec).ts · SP = src/lote/repositories/sinal-processo(.spec).ts · MAIN = src/workers/remanejamento/main(.spec).ts · ENV = src/config/env.schema.ts · RF = src/remanejamento/use-cases/remanejar-funcionario.use-case.ts · E2E = execução real (build + mock HTTP).

### execucao-lote
| ID | Cenário | Status | Arquivos exercitados / evidência |
|----|---------|--------|-----------|
| EL-01 | Ordem da lista | PASSOU | UC (spec "um de cada vez"), RF; E2E: req.log mostra 10001 completo antes de 10002, 1 req/s |
| EL-02 | Destino de todos | PASSOU | UC, MAIN (bootstrap monta Destino de COD_*); E2E: relatório destino 20/5/7, POSTs em setor/5 e grupo/7 |
| EL-03 | Falha no meio da lista | PASSOU | UC ("falha isolada"), MAIN (500 no PUT); E2E: 2º FALHA, 3º REMANEJADO |
| EL-04 | Todos falham | PASSOU | UC ("todos falham") |
| EL-05 | Linha de sucesso | PASSOU | UC (linhaProgresso), MAIN; E2E: `[1/2] user 10001 → REMANEJADO` |
| EL-06 | Linha de falha | PASSOU | UC, RF; E2E: `[2/3] user 20002 → FALHA (TROCAR_DEPARTAMENTO alvo 20 · HTTP 500)` (passo/status presentes) |
| EL-07 | Lote bem-sucedido exit 0 | PASSOU | UC, MAIN; E2E exit 0 |
| EL-08 | Falha parcial exit 2 | PASSOU | UC, MAIN; E2E exit 2 |
| EL-09 | Config inválida exit 1 | PASSOU | MAIN (sem output/), ENV |
| EL-10 | Erro de infra antes do lote exit 1 | PASSOU | MAIN (módulo que lança), main.ts |
| EL-11 | Ctrl+C no meio do lote | PASSOU | UC (3º–5º NAO_PROCESSADO), SP; E2E: SIGINT durante o 2º de 4, 2º concluído, 3º/4º NAO_PROCESSADO, relatório 0600 gravado, exit 2 |
| EL-12 | Funcionário em andamento não cortado | PASSOU | UC (flag checada só entre funcionários), SP; E2E: SIGINT a 8 s, as 6 requisições do 2º concluíram (12 no total) |
| EL-13 | Segundo sinal força saída | PASSOU | SP (process.exit(130) mockado); E2E: 2º SIGINT -> exit 130, sem relatório |

### relatorio-execucao
| ID | Cenário | Status | Arquivos / evidência |
|----|---------|--------|-----------|
| RE-01 | Resumo com falhas | PASSOU | FR (spec), UC; E2E: `Resumo: total 3 · remanejados 2 · falhas 1 · não processados 0` + `20002 · TROCAR_DEPARTAMENTO · alvo 20 · HTTP 500` |
| RE-02 | Resumo sem falhas | PASSOU | FR (spec), E2E (sem bloco "Em falha") |
| RE-03 | Nome alinhado ao snapshot | PASSOU | AR (spec, inclusive -2), snapshot.repository; E2E: snapshot-...14-50-37 / relatorio-...14-50-37 |
| RE-04 | Diretório inexistente | PASSOU | AR (spec); E2E (output/relatorios criado) |
| RE-05 | Item de falha | PASSOU | MR (spec); E2E: user_id, FALHA, passo_falha, alvo_id 20, status_http 500, erro mascarado |
| RE-06 | Item não processado | PASSOU | MR (spec); E2E: campos nulos, interrompida true |
| RE-07 | Ambiente identificado | PASSOU | MR (spec "só origem"); E2E: `http://127.0.0.1:<porta>` apesar de DOMINIO_URL com /qualquer |
| RE-08 | Conteúdo inspecionado sem segredos | PASSOU | AR (spec), UC (sentinela nos logs), MAIN; E2E: grep SENT_ em stdout, relatório e snapshot vazio |
| RE-09 | Permissões 0600/0700 | PASSOU | AR (spec), arquivo-snapshot.repository.spec; E2E: arquivos 600, output/, snapshots/, relatorios/ 700 |
| RE-10 | Falha de gravação | PASSOU | UC ("falha ao salvar o relatório": resumo, mensagem, exit 2), AR |

## Resultados de Testes
- Build (`npm run build`): OK
- Lint (`npm run lint`): OK, sem avisos
- Jest rodada 1 (`npm test -- --coverage`): 15 suítes passando, 135 testes passando, 0 falhando, 0 pulados
- Jest rodada 2: idêntico (15/15, 135/135, 0 falhando, 0 pulados)
- Cobertura: src/lote 100% linhas (ramos 82,6% só em executar-lote.use-case.ts, linhas 59, 81-85); main.ts 89% linhas / 50% ramos (linhas 51-53 = bloco `require.main === module`, inalcançável via import). Global 98,7%.
- Timeouts do main.spec (15–25 s para testes medidos em ~3–5 s): razoável. Cada um tem medição documentada, margem de 3–5x, usa RITMO real de 1 s (mínimo do schema) e a suíte inteira roda em ~15 s, abaixo do limite de 30 s da task 4.3. Não é bug.

## Validação ponta a ponta (fora do repo)
Servidor node:http em 127.0.0.1 porta efêmera, cwd temporário, env na linha de comando, RITMO_MS=1000, sentinelas SENT_TOKEN_abc / SENT_XAUTH_xyz. GET devolve depto 99, setor 11, grupo 12 (diferentes do destino 20/5/7); ID 20002 recebe 500 no PUT.
| Verificação | Resultado |
|---|---|
| Ordem sequencial e 6 chamadas por funcionário (GET, DELETE grupo, DELETE setor, PUT, POST setor, POST grupo) | OK |
| Progresso `[i/N]` | OK |
| Resumo | OK |
| Snapshot e relatório com mesmo nome-base; permissões 0600 (arquivos) / 0700 (diretórios) | OK |
| Conteúdo do relatório conforme spec; sem sentinelas em stdout, relatório e snapshot | OK |
| Exit 0 (2 IDs ok) | OK |
| Exit 2 (3 IDs, 2º com 500 no PUT; 3º processado) | OK |
| SIGINT durante o 2º de 4: 2º concluído, 3º/4º NAO_PROCESSADO, relatório gravado, exit 2 | OK |
| Segundo SIGINT: exit 130 | OK |
| Repositório: `git status --short` idêntico antes/depois; sem output/ nem .env no repo (dist/ gerado pelo build, ignorado pelo .gitignore) | OK |

Observação: o servidor recebeu cookie `NovoRevan=<sentinela>` e header `X-Auth-Brisanet` corretos (esperado); a resposta 500 com o sentinela no corpo saiu mascarada (`***`) no log e no relatório. Corpo de erro mascarado/truncado é risco aceito (F2).

## Endpoints (curl)
N/A: a change não expõe endpoints HTTP; os 6 endpoints consumidos foram simulados no E2E acima.

## E2E via Playwright MCP
N/A: worker/CLI, sem UI.

## Verificação de Segurança
| Aspecto | Status |
|---------|--------|
| SQL/raw | N/A (sem banco) |
| Guards/auth de endpoints | N/A (sem endpoints) |
| Validação de entrada (zod no env) | OK |
| Segredos via env, sem hardcode; sem vazamento em logs/relatório/snapshot | OK |
| TypeScript strict, lint limpo | OK |
| Arquivos 0600 / diretórios 0700 | OK |

## Bugs Encontrados
Nenhum. (Sem qa/bugs.md.)

## Conclusão
Build, lint e testes passam nas 2 rodadas sem pulados; todos os 23 cenários WHEN/THEN estão cobertos por teste e/ou confirmados na execução real. APROVADO.

## Fidelidade ao protótipo e checklist de UX
N/A: sem UI e sem protótipo.

## Re-QA (delta do ciclo 1)

Ponta a ponta com `dist/workers/remanejamento/main.js`, cwd temporário fora do repo, servidor `node:http` em 127.0.0.1 (porta efêmera) simulando a API (GET com departamento/setor/grupo diferentes do destino; PUT de um ID responde 500), RITMO_MS=1000, segredos sentinela. Build: OK.

| Verificação | Resultado |
| ----------- | --------- |
| Exit 0 (todos ok, 2 funcionários) | PASS (exit 0; 12 requisições, escritas realizadas) |
| Exit 2 (um PUT com 500) | PASS (exit 2; relatório gravado) |
| SIGINT no 2º de 4 | PASS (exit 2; 2 concluídos, 2 NAO_PROCESSADO; relatório gravado) |
| 2º SIGINT | PASS (exit 130) |
| SIGTERM seguido de 2º SIGTERM | PASS (exit 143) |
| `output/` pré-criado 0755 | PASS (vira 0700; relatorios 0700; arquivos 0600; exit 0) |
| `output/relatorios` como symlink | PASS (exit 2; relatório não salvo; resumo no console; alvo do symlink vazio e com modo 0755 preservado) |
| Sentinelas em stdout/stderr/arquivos | PASS (nenhuma ocorrência nos cenários exit 0, exit 2, SIGINT e symlink; a API eco do cookie/auth no corpo do 500 foi mascarada) |
| `git status` antes/depois | PASS (idêntico; nada criado no repo além de dist/coverage gitignored) |

Veredito do re-QA: APROVADO.
