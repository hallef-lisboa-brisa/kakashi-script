# Relatório de Security Deep Review — executar-lote-e-relatorio

## Resumo

- **Change:** executar-lote-e-relatorio
- **Data:** 2026-11-16
- **Branch:** master (diff não commitado contra 65b8eeb)
- **Revisor:** security-deep-review (agente)
- **Status:** APROVADO COM RESSALVAS
- **Motivo do review:** operação de escrita em API admin interna (remanejamento em lote), credenciais de sessão, persistência de relatório com IDs de funcionários em disco

## Superfície de ataque

### Entradas (boundaries)

- Variáveis de ambiente / `.env` (USER_IDS, COD_*, TOKEN_ACESSO, X_AUTH_BRISANET, DOMINIO_URL, RITMO_MS), validadas por schema antes de qualquer I/O.
- Sinais de processo SIGINT/SIGTERM.
- Respostas da API admin (validadas por schema zod; erros convertidos em `ErroGerencia` sanitizado).
- Estado do filesystem em `output/` (pré-existente: modo, symlinks).
- Sem endpoint novo, sem entrada de rede (CLI).

### Dados pessoais / sensíveis tocados (LGPD)

| Campo | Tipo | Operação | Base legal |
| ----- | ---- | -------- | ---------- |
| ID de funcionário (user_id) | pessoal | lê/grava no relatório e snapshot, loga, transmite à API interna | operação interna (F2 aceito pelo usuário) |
| Lotação (departamento/setor/grupo) | pessoal | grava no snapshot (0600), transmite à API | idem |
| Corpo de erro da API (mascarado, ≤500) | potencialmente pessoal | grava no relatório e loga | risco aceito (F2) |
| TOKEN_ACESSO / X_AUTH_BRISANET | credencial | transmite à API; nunca persistido/logado | n/a |

### Endpoints novos

Nenhum.

### Integrações externas

| Destino | Dados enviados | Secret via config? | Valida resposta? |
| ------- | -------------- | ------------------ | ---------------- |
| DOMINIO_URL (API admin) | IDs de funcionário, alvos; cookie + X-Auth-Brisanet | Sim (env/.env, .env no .gitignore) | Sim (zod; limite de corpo 1 MiB) |

## OWASP Top 10 (2021)

| # | Categoria | Status | Observações |
| - | --------- | ------ | ----------- |
| A01 | Broken Access Control | N/A | CLI local; sem autorização própria. Permissões de arquivo 0600/0700 cobertas em A05. |
| A02 | Cryptographic Failures | Atenção | DOMINIO_URL aceita http (risco aceito). Relatório/snapshot em claro, mitigado por 0600. |
| A03 | Injection | OK | Nome de arquivo só de timestamp interno (`gerarTimestamp`) + sufixo numérico; sem path traversal. IDs validados por schema. |
| A04 | Insecure Design | OK | Lote sequencial, ritmo respeitado, falha isolada por funcionário; sem rollback automático (aceito); interrupção só entre funcionários. |
| A05 | Security Misconfiguration | Atenção | Findings 1 e 2 (symlink/chmod, `output/` raiz). |
| A06 | Vulnerable Components | OK | Nenhuma dependência nova neste diff. |
| A07 | Auth Failures | OK | Credenciais só em env; não persistidas. |
| A08 | Software/Data Integrity | OK | Escrita atômica (.tmp + rename), remoção de .tmp em falha. |
| A09 | Logging & Monitoring | OK | Nenhum valor de credencial em log, progresso, resumo, relatório; main.ts loga só `erro.name`; `ambiente` = origin; erros do axios sanitizados na fronteira. Teste do main.spec usa sentinelas. |
| A10 | SSRF | N/A | DOMINIO_URL vem de config do operador, não de input externo. |

## LGPD

- **Aplicável:** Sim (IDs de funcionários e lotação).

| Item | Status | Observações |
| ---- | ------ | ----------- |
| Minimização | OK | Relatório só traz IDs, passo, status HTTP e erro mascarado; sem nome/CPF. |
| Base legal | Atenção | Operação interna; decisão F2 aceita pelo usuário. |
| Logging de PII | Atenção | IDs e erro mascarado no console/relatório (F2 aceito). |
| Retenção / eliminação | Atenção | Sem expurgo automático; README (Operação) documenta permissões e limpeza manual conforme política. Sem prazo definido (ver finding 5). |
| Compartilhamento com terceiros | OK | Apenas a API interna alvo. |
| Direitos do titular | N/A | Ferramenta operacional. |
| Ambientes / dado fictício | OK | Testes usam servidor 127.0.0.1 e IDs/sentinelas fictícios; README orienta homologação primeiro. |

## Secrets e exposição

| Check | Status | Observações |
| ----- | ------ | ----------- |
| Sem secret hardcoded | OK | Apenas sentinelas de teste. |
| Sem `.env`/dump/PII no diff | OK | `.env`, `output/` no .gitignore; `output/` inexistente no repo. |
| Erros não vazam detalhe interno | OK | `erro.name` apenas no main; `sanitizarErro` cobre literal/JSON/URL-encoded. |
| Tokens/sessão com flags corretas | N/A | Sem sessão própria. Troca pendente do valor de X-Auth-Brisanet (aceito, fora do git). |

## Findings

| # | Severidade | Arquivo:Linha | Categoria | Descrição | Sugestão de fix |
| - | ---------- | ------------- | --------- | --------- | --------------- |
| 1 | Baixa | src/workers/remanejamento/main.ts:42-44 (finally + catch) | A09/A04 | Se `app.close()` lançar no `finally`, o catch externo retorna 1 e substitui o exit code 2 (ou 0) já calculado, com mensagem "Falha ao executar o worker" mesmo com dados já alterados e relatório gravado. Probabilidade baixa (onModuleDestroy só remove listeners), mas o operador pode crer que nada rodou. O mesmo vale para qualquer exceção em `executar` após o início do lote. | Guardar `exitCode` em variável; envolver `app.close()` em try/catch próprio (log só `erro.name`) e retornar `Math.max` entre o exit do lote e 1, ou manter o do lote e logar o erro de close. |
| 2 | Baixa | src/lote/repositories/arquivo-relatorio.repository.ts:28-29 e src/remanejamento/repositories/arquivo-snapshot.repository.ts:46-48 | A05 | `chmod`/`writeFile` seguem symlinks: se `output/relatorios`, `output/snapshots` ou o `.tmp` (nome previsível) for symlink, o chmod 0700 altera o alvo e a escrita vai para o destino do link; `existsSync`+`rename` tem TOCTOU. Risco real em CLI local é baixo (exige que outro usuário escreva em `output/`), e rename sobre symlink troca o link, não o alvo. Já `output/` raiz pré-existente não recebe chmod (só os subdiretórios, que ficam 0700). | Opcional: `lstat` e recusar symlink; gravar `.tmp` com flag `wx` (O_EXCL); chmod 0700 também em `output/`. |
| 3 | Baixa | src/lote/repositories/sinal-processo.ts:15-23 | A04 | Segundo SIGTERM é ignorado (só 2º SIGINT força 130): operador que envia SIGTERM repetido não consegue abortar; SIGKILL é a saída. Um 2º SIGINT durante a escrita pode deixar `.tmp` órfão (documentado: sem garantia de relatório). | Tratar 2º SIGTERM como o 2º SIGINT (exit 143) ou documentar no README. |
| 4 | Baixa | src/lote/use-cases/executar-lote.use-case.ts:53-58 | A09 | Falha ao salvar relatório loga só o errno (sem caminho), ok; porém o resumo continua mostrando "(não gravado)" e exit 2, correto. Observação sem ação obrigatória: `process.cwd()` relativo pode expor o caminho absoluto se fora do cwd. | Nenhuma obrigatória. |
| 5 | Baixa | README.md:43 | LGPD | Retenção só diz "conforme a política"; não há prazo sugerido nem comando de limpeza. | Sugerir prazo (ex.: apagar após reconciliação) e exemplo `find output -mtime +N -delete`. |

## Pontos positivos

- Credenciais confinadas: sanitização na fronteira HTTP (AxiosError nunca atravessa), teste de processo com sentinelas verificando ausência em saída.
- Arquivos 0600 e diretórios 0700 com chmod explícito mesmo se pré-existentes; escrita atômica com limpeza do .tmp; nome derivado só de timestamp interno.
- Lote estritamente sequencial; checagem do sinal antes de cada funcionário, sem requisição após o sinal; listeners removidos em onModuleDestroy; 2º SIGINT sai com 130.
- Falha ao salvar relatório gera resumo no console e exit 2; falhas de um funcionário não abortam o lote.
- main.spec: servidor `node:http` escuta só em 127.0.0.1 porta efêmera, cwd e build em diretórios temporários removidos em afterEach/afterAll, com asserção de que nada foi criado no repo.
- Riscos aceitos pelo usuário (apenas citados, não bloqueantes): DOMINIO_URL com http; corpo de erro mascarado/truncado nas saídas (F2); sem rollback automático; valor de X-Auth-Brisanet exposto fora do git (troca pendente).

## Conclusão

Nenhum finding Crítico ou Alto. Os pontos Baixos (1 a 5) são hardening e podem virar dívida aceita ou tarefa leve; o mascaramento de exit code por falha de `app.close()` (finding 1) é Baixo pela baixa probabilidade e porque o relatório e o snapshot já estão gravados, mas vale corrigir por tornar o exit code confiável em uma ferramenta que altera dados. Veredito: APROVADO COM RESSALVAS.

## Re-review (delta do ciclo 1)

Escopo: main.ts (+ main.close.spec.ts), escrita-segura.ts (+ spec), arquivo-snapshot.repository.ts, arquivo-relatorio.repository.ts, sinal-processo.ts, README.md, specs/execucao-lote/spec.md. Riscos aceitos não reabertos (DOMINIO_URL http; erro mascarado/truncado F2; sem rollback; X-Auth-Brisanet fora do git). DBA: N/A (sem banco).

| Achado | Status | Evidência |
| ------ | ------ | --------- |
| S1 (close mascara exit) | Corrigido | main.ts:45-53: falha em `app.close()` após o lote loga só `erro.name` e retorna 2 (nunca 1, nunca 0); exit do lote preservado em main.ts:54. Falha antes/durante o lote continua 1 (main.ts:41-44, 55-57), correto pois o lote não concluiu. |
| S2 (symlink/chmod/.tmp) | Corrigido | escrita-segura.ts:4-12 `mkdir` 0700 + `lstat` recusa symlink/não-diretório + `chmod` 0700, aplicado a `output/` e ao subdiretório (repositórios passam raiz e diretório: snapshot:47-52, relatório:24-29); `.tmp` com `wx` 0600 (linhas 14-16); EEXIST: recusa symlink, remove arquivo comum e regrava uma vez (linhas 33-42); limpeza só se não for symlink (linhas 51-58). `wx` não segue symlink pendente. |
| S3 (2º sinal) | Corrigido | sinal-processo.ts:13-28: 2º SIGINT → 130, 2º SIGTERM → 143; listeners removidos em onModuleDestroy. Observação Baixa: o 2º sinal de tipo diferente do 1º (SIGINT e depois SIGTERM) também força a saída com o código do segundo; aceitável (operador insiste). |
| S5 (retenção) | Corrigido | README.md:44 define 30 dias e `find output -type f -mtime +30 -delete`; spec/README documentam 130/143. |

Novos achados no delta: nenhum Crítico/Alto/Médio. Baixo (hardening, não bloqueante): janela TOCTOU residual entre `lstat` e `chmod` em escrita-segura.ts:5-11 (chmod segue symlink trocado nesse intervalo); exige outro usuário com escrita em `output/`, risco desprezível em CLI local de um operador.

Veredito do delta: APROVADO. Findings S1, S2, S3 e S5 corrigidos; sem regressão de segurança.
