# Relatório de Security Deep Review — remanejar-funcionario

## Resumo

- **Change:** remanejar-funcionario
- **Data:** 2026-11-16
- **Branch:** não é repositório git neste ambiente de execução; diff contra master (3518441) + arquivos não rastreados
- **Revisor:** security-deep-review (agente)
- **Status:** APROVADO COM RESSALVAS
- **Motivo do review:** credenciais de sessão em cliente HTTP autenticado, operação que altera lotação de funcionários, dados pessoais (LGPD)

## Superfície de ataque

### Entradas (boundaries)

- Variáveis de ambiente validadas por Zod (`src/config/env.schema.ts`): USER_IDS (inteiros positivos seguros), COD_* (inteiros positivos), DOMINIO_URL (http/https, sem credenciais), TOKEN_ACESSO, X_AUTH_BRISANET.
- Resposta do GET `/funcionario/:id` (não confiável), validada por Zod (`dto/funcionario-gerencia-response.dto.ts`).
- Corpos de erro da API (não confiáveis), usados em mensagem/log após sanitização.
- Sem endpoint exposto, sem upload, sem fila.

### Dados pessoais / sensíveis tocados (LGPD)

| Campo | Tipo | Operação | Base legal |
| ----- | ---- | -------- | ---------- |
| userId (ID de funcionário) | pessoal (pseudonimizado) | lê, grava em snapshot, loga, transmite à API admin | execução de contrato de trabalho / gestão administrativa (a confirmar pelo controlador) |
| departamento/setores/grupos | pessoal (lotação) | lê, grava em snapshot, transmite | idem |
| corpo de erro da API (pode conter dados pessoais) | pessoal potencial | loga e guarda em `resultado.erro` (truncado em 500) | idem |
| TOKEN_ACESSO, X_AUTH_BRISANET | segredo | transmite só à API configurada | n/a |

### Endpoints novos

Nenhum (worker de linha de comando).

### Integrações externas

| Destino | Dados enviados | Secret via config? | Valida resposta? |
| ------- | -------------- | ------------------ | ---------------- |
| `DOMINIO_URL` + `/remoto/gerencia/admin/...` (GET/DELETE/PUT/POST) | cookie NovoRevan, header X-Auth-Brisanet, IDs inteiros | Sim (Env validado) | GET: Zod; demais: apenas status 2xx |

## OWASP Top 10 (2021)

| # | Categoria | Status | Observações |
| - | --------- | ------ | ----------- |
| A01 | Broken Access Control | N/A | Sem endpoint; credenciais do próprio operador. |
| A02 | Cryptographic Failures | Atenção | http aceito em DOMINIO_URL (risco aceito pelo usuário). Cookie/header em claro se http. |
| A03 | Injection | OK | IDs vêm de `number` validado (env e Zod int); template de path só interpola números; `JSON` via axios. Ver F1 (negativos/zero). |
| A04 | Insecure Design | OK | Serial via RitmoService em todas as chamadas (`http-gerencia.repository.ts:81`); parada no primeiro erro (`use-case:33-37`); sem retry; sem rollback (aceito, PRD). |
| A05 | Security Misconfiguration | Atenção | F3: axios honra HTTP(S)_PROXY do ambiente; sem limite de tamanho de resposta. |
| A06 | Vulnerable Components | OK | `npm audit --omit=dev`: 0 vulnerabilidades. axios 1.21.1 e @nestjs/axios 4.0.1 (lockfile; ranges com caret). |
| A07 | Auth Failures | OK | Sessão expirada gera 3xx/401 tratado como falha visível; sem armazenamento de credencial. |
| A08 | Software/Data Integrity | OK | Resposta do GET validada por Zod; campos inválidos geram erro sem eco do corpo. Snapshot atômico (.tmp + rename). |
| A09 | Logging & Monitoring | Atenção | Segredos mascarados (OK); corpo de erro pode levar PII ao log (F2/F4). |
| A10 | SSRF | OK | baseURL só de DOMINIO_URL (operador), `url` sempre relativa com `/`, `maxRedirects: 0` (3xx vira erro via validateStatus), cookie não vai a outro host. |

## LGPD

- **Aplicável:** Sim (IDs e lotação de funcionários).

| Item | Status | Observações |
| ---- | ------ | ----------- |
| Minimização | OK | Snapshot guarda só IDs numéricos de departamento/setores/grupos, sem nome/CPF. |
| Base legal | Atenção | Não documentada na change; confirmar com o controlador (gestão administrativa). |
| Logging de PII | Atenção | Corpo de erro da API (até 500 caracteres) vai ao log e ao resultado (F2). |
| Retenção / eliminação | Atenção | `output/` (ignorado pelo git) sem prazo de descarte definido (F4). |
| Compartilhamento com terceiros | OK | Só a API interna configurada. |
| Direitos do titular | N/A | Ferramenta operacional. |
| Ambientes / dado fictício | OK | Testes usam sentinelas; sem dado real no diff. |

## Secrets e exposição

| Check | Status | Observações |
| ----- | ------ | ----------- |
| Sem secret hardcoded | OK | Apenas sentinelas em testes; `.env` e `.env.*` no .gitignore, `.env.example` sem valores. |
| Sem `.env`/dump/PII no diff | OK | `output/` ignorado. |
| Erros não vazam detalhe interno | OK | AxiosError nunca propagado nem logado; `ErroGerencia` sem `cause`; erros não-axios viram só o nome; GET inválido sem eco do corpo; sanitização antes do truncamento (`sanitizar-erro.ts:8-10`). |
| Tokens/sessão com flags corretas | Atenção | Cookie montado à mão; sem relevância de flags (cliente). Ver F1/F3 quanto a endurecimentos. |

## Findings

| # | Severidade | Arquivo:Linha | Categoria | Descrição | Sugestão de fix |
| - | ---------- | ------------- | --------- | --------- | --------------- |
| F1 | Baixa | src/remanejamento/dto/funcionario-gerencia-response.dto.ts:5-7 | A03/A08 | `z.number().int()` aceita 0 e negativos vindos da API, que viram `alvoId` em URLs de DELETE/POST/PUT (sem injection, pois são números, mas chamadas indevidas). | Usar `z.number().int().positive()` (e `.refine(Number.isSafeInteger)`) em departamento_id, setor_id e grupo_id. |
| F2 | Baixa | src/remanejamento/repositories/http-gerencia.repository.ts:110-116; use-case:81-83 | LGPD / A09 | Corpo de erro da API (até 500 caracteres) pode conter dado pessoal e vai ao Logger e ao resultado (futuro relatório). Mitigado pelo truncamento e por ser local; risco já reconhecido no design. | Logar só status e statusText/code no console; manter o corpo apenas no relatório em `output/` com permissão restrita. |
| F3 | Baixa | src/remanejamento/repositories/http-gerencia.repository.ts:83-96 | A05 | Sem `proxy: false` (axios usa HTTP(S)_PROXY do ambiente, repassando cookie/token a esse proxy) e sem `maxContentLength`/`maxBodyLength`. | Definir `proxy: false` (ou proxy explícito) e limites de tamanho de resposta/corpo. |
| F4 | Baixa | src/remanejamento/repositories/arquivo-snapshot.repository.ts:40-43 | LGPD / hardening | Snapshot e diretório criados com permissões padrão do umask (tipicamente 0644/0755); `.tmp` órfão se a escrita falhar após criar o arquivo; sem política de retenção. | `mkdir` com `mode: 0o700`, `writeFile` com `mode: 0o600`, remover o `.tmp` no catch; documentar retenção de `output/`. |
| F5 | Baixa | src/remanejamento/repositories/sanitizar-erro.ts:8 | Secret | Máscara só troca ocorrências literais e sensíveis a caixa; segredo ecoado em forma escapada em JSON (aspas, barra invertida) ou URL-encoded não é mascarado. Improvável para token opaco. | Mascarar também as formas `JSON.stringify(segredo).slice(1,-1)` e `encodeURIComponent(segredo)`. |

Nenhum achado Crítico, Alto ou Médio.

## Riscos aceitos pelo usuário (não bloqueantes)

- DOMINIO_URL aceita http (uso principal https).
- Sem rollback automático (PRD); mitigado pelo snapshot gravado antes de qualquer alteração (`use-case:31`, antes do laço de passos).
- Valor de X-Auth-Brisanet exposto fora do git; troca pendente do usuário (recomenda-se concluir a rotação).

## Pontos positivos

- AxiosError nunca atravessa a fronteira do repositório; `ErroGerencia` sem `cause`; mensagens de env próprias, sem eco de valores.
- Sanitização acontece antes do truncamento; limite de 500 reaplicado no caso de uso.
- `maxRedirects: 0` com validateStatus padrão: redirect vira falha e o cookie não segue para outro host.
- `url` relativa com baseURL fixo; IDs sempre numéricos; Zod no GET sem eco do corpo.
- Snapshot gravado antes de qualquer alteração, escrita atômica (.tmp + rename), rollback em memória em caso de falha; nome do arquivo vem de timestamp gerado internamente (sem path traversal) com sufixo -n para evitar sobrescrita.
- Todas as chamadas HTTP passam por `RitmoService.executar` (fila serial); parada na primeira falha; sem retry.
- `npm audit --omit=dev`: 0 vulnerabilidades; 94 testes passando.

## Conclusão

Sem findings Críticos/Altos/Médios. Os 5 findings Baixos são hardening e podem virar dívida aceita ou ser tratados na change `executar-lote-e-relatorio` (F2 e F4 combinam com a gravação do relatório). Status: APROVADO COM RESSALVAS.

## Re-review (delta do ciclo 1)

Escopo: apenas o delta do Fixer (dto, http-gerencia.repository, sanitizar-erro, arquivo-snapshot.repository, specs e README). Evidência lida no código atual.

| # | Status | Evidência | Observação |
| - | ------ | --------- | ---------- |
| F1 | Corrigido | `funcionario-gerencia-response.dto.ts:3-7` (`int().positive()` + `isSafeInteger`, aplicado a departamento_id, setor_id, grupo_id nas linhas 11-13) | Zero, negativos e inteiros inseguros agora caem em "resposta inesperada" (`http-gerencia.repository.ts:53-55`). |
| F2 | Pendente (decisão do usuário) | `http-gerencia.repository.ts:131-137`, `sanitizar-erro.ts:2` | Corpo de erro sanitizado e truncado em 500 permanece no log/resultado. Não reaberto como bloqueante. |
| F3 | Corrigido | `http-gerencia.repository.ts:107-110` (`maxRedirects: 0`, `proxy: false`, `maxContentLength`/`maxBodyLength` = 1 MiB, linha 32) | Cookie/token não seguem redirect nem passam por proxy do ambiente. |
| F4 | Corrigido | `arquivo-snapshot.repository.ts:217-224` (mkdir 0o700, arquivo 0o600, `rm` do .tmp no catch com rollback do estado em memória); README:24 | Ressalva baixa: `mode` do mkdir recursivo vale só para diretórios criados por ele (pais pré-existentes, ex. `output/`, mantêm o modo atual) e é filtrado pelo umask. Retenção segue manual e documentada. |
| F5 | Corrigido | `sanitizar-erro.ts:2-14` (literal, JSON-escapada, `encodeURIComponent`; ordem por tamanho; máscara antes do `slice(0,500)`) | Formas exóticas (ex. `\/` escapado, base64) não cobertas; improvável para token opaco. |

Novos achados no delta: nenhum Crítico/Alto/Médio. Baixo/informativo: modo do diretório pai (F4) e formas exóticas de eco (F5), ambos aceitáveis como dívida.

Riscos aceitos mantidos: DOMINIO_URL aceita http; sem rollback automático; X-Auth-Brisanet exposto fora do git (rotação pendente do usuário).

**Veredito do delta: APROVADO COM RESSALVAS** (F1, F3, F4, F5 corrigidos; F2 pendente de decisão do usuário; sem Crítico/Alto/Médio).
