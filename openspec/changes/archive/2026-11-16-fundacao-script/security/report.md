# Relatório de Security Deep Review — fundacao-script

## Resumo

- **Change:** fundacao-script
- **Data:** 2026-11-16
- **Branch:** repositório git recém-inicializado, sem commits (todo conteúdo não ignorado é novo)
- **Revisor:** Claude (security-deep-review)
- **Status:** APROVADO COM RESSALVAS
- **Motivo do review:** gestão de segredos (cookie de sessão NovoRevan e header X-Auth-Brisanet), validação de entrada do .env, controle de ritmo

## Superfície de ataque

### Entradas (boundaries)

- Variáveis de ambiente / `.env` (carregado via `process.loadEnvFile('.env')` relativo ao cwd): USER_IDS (JSON), COD_DEPARTAMENTO, COD_SETOR, COD_GRUPO, TOKEN_ACESSO, X_AUTH_BRISANET, DOMINIO_URL, RITMO_MS, HTTP_TIMEOUT_MS.
- Sem HTTP, sem argv, sem stdin, sem arquivos de entrada além do `.env`.

### Dados pessoais / sensíveis tocados (LGPD)

| Campo | Tipo | Operação | Base legal |
| ----- | ---- | -------- | ---------- |
| USER_IDS (IDs numéricos de funcionários) | pessoal (identificador indireto) | lê; loga apenas a contagem | execução do processo interno (a formalizar nas changes com HTTP) |
| TOKEN_ACESSO / X_AUTH_BRISANET | credenciais (segredo) | lê; nunca loga | n/a |

### Endpoints novos

Nenhum (CLI/worker, sem servidor).

### Integrações externas

Nenhuma nesta change. As futuras usarão DOMINIO_URL + cookie + header (ver F-02).

## OWASP Top 10 (2021)

| # | Categoria | Status | Observações |
| - | --------- | ------ | ----------- |
| A01 | Broken Access Control | N/A | Sem endpoints. Autorização de fato é a do cookie do operador no sistema de destino. |
| A02 | Cryptographic Failures | Atenção | DOMINIO_URL aceita `http:`; em changes futuras o cookie/header trafegariam em claro (F-02). |
| A03 | Injection | OK | JSON.parse em try/catch, resultado validado por zod (array de inteiros). JSON.parse não causa prototype pollution (`__proto__` vira propriedade própria e o schema rejeita não-array). Sem shell/SQL. |
| A04 | Insecure Design | Atenção | Fila serial com RITMO_MS mínimo 1000 é adequada. Falta teto em RITMO_MS/USER_IDS e dedupe (F-03). |
| A05 | Security Misconfiguration | Atenção | `.gitignore` cobre só `.env` exato (F-01). |
| A06 | Vulnerable Components | OK | `npm audit --omit=dev`: 0 vulnerabilidades. `npm audit` completo: 27 (2 baixas, 25 moderadas), só toolchain dev (glob/minimatch/deepmerge via nest-cli/jest) (F-04). Lockfile presente. |
| A07 | Auth Failures | N/A | Sem autenticação própria. |
| A08 | Software/Data Integrity | Atenção | Hook de SessionStart em `.claude/settings.json` roda `npx -y @brisanet/harness` sem versão fixa (F-05). |
| A09 | Logging & Monitoring | OK | Ver seção Secrets. Logs só trazem nome do erro, nomes de variáveis, mensagens próprias e contagem de IDs. |
| A10 | SSRF | Atenção | Sem fetch nesta change. DOMINIO_URL só valida esquema; sem allowlist nem bloqueio de userinfo (F-02). |

## LGPD

- **Aplicável:** Sim, de forma limitada: USER_IDS são identificadores de funcionários, mas nenhum dado pessoal é persistido, logado (só a contagem) ou transmitido nesta change.

| Item | Status | Observações |
| ---- | ------ | ----------- |
| Minimização | OK | Só IDs e códigos de destino. |
| Base legal | Atenção | Formalizar (execução de processo interno de RH) quando houver chamadas HTTP. |
| Logging de PII | OK | Loga só `USER_IDS.length`. Os IDs individuais não são logados. |
| Retenção / eliminação | OK | Nada persistido. `output/` já está no .gitignore para changes futuras. |
| Compartilhamento com terceiros | OK | Nenhum. |
| Direitos do titular | N/A | |
| Ambientes / dado fictício | OK | `.env.example` usa IDs e URL fictícios. |

## Secrets e exposição

| Check | Status | Observações |
| ----- | ------ | ----------- |
| Sem secret hardcoded | OK | Busca por UUID, JWT e padrões token/cookie/auth em src, config, README e docs: só sentinelas de teste (`sentinela-token-AAAA1111`). |
| Sem `.env`/dump/PII no diff | OK | `.env` não existe no working tree e `git check-ignore` confirma que é ignorado. `.env.example` só tem placeholders (`<cookie NovoRevan>`, `<header X-Auth-Brisanet>`) e `exemplo.interno`. `docs/doc-tecnica.md` usa `<X_AUTH_BRISANET>`, `<COOKIE_DD_S>` e `TOKEN_AQUI`. |
| Erros não vazam detalhe interno | OK | `env.schema.ts:10-19,35-36,64`: mensagens próprias, sem eco de valor. `EnvInvalidoError` (l.83-88) só guarda a mensagem formatada e descarta o ZodError (sem `input` no stack). `formatarErrosEnv` usa só `issue.path[0]` e `issue.message`. `main.ts:16-19,38` loga só mensagem própria ou `erro.name`, sem stack nem `message` de erro arbitrário. `bootstrap` captura tudo, então não há unhandled rejection com dump. `main.ts:30-32` não imprime segredos. |
| Tokens/sessão com flags corretas | N/A | Sem emissão de sessão. |

Ritmo (`ritmo.service.ts`): fila serial real, com intervalo mínimo entre INÍCIOS de 1000 ms, erro isolado por tarefa e sem paralelismo. Isso mitiga DoS no sistema de destino. HTTP_TIMEOUT_MS existe (default 30000).

## Findings

| # | Severidade | Arquivo:Linha | Categoria | Descrição | Sugestão de fix |
| - | ---------- | ------------- | --------- | --------- | --------------- |
| F-01 | Baixa | `.gitignore:1-4` | Secret / A05 | Só `.env` exato é ignorado. `.env.local`, `.env.production`, `*.log` e dumps de debug seriam versionáveis. | Adicionar `.env.*` com `!.env.example`, além de `*.log`. |
| F-02 | Baixa | `src/config/env.schema.ts:52-66` | A02 / A10 | DOMINIO_URL aceita `http:` (cookie e header em claro em produção), aceita userinfo (`user:pass@host`) e não tem allowlist de host. É risco futuro de exfiltração do cookie ou SSRF por .env adulterado. | Exigir `https:` (exceto localhost/127.0.0.1), rejeitar `username`/`password`, e opcionalmente um allowlist de sufixo de host interno. Fazer isso antes da change que implementa o cliente HTTP. |
| F-03 | Baixa | `src/config/env.schema.ts:14-33,38-50` | A04 | Sem teto em USER_IDS, RITMO_MS e HTTP_TIMEOUT_MS, e ids não são `safe integer` nem deduplicados. Um RITMO_MS acima de 2^31-1 faz o `setTimeout` disparar em ~1 ms (TimeoutOverflowWarning) e anula o ritmo; IDs duplicados geram requisições repetidas. O tamanho do .env limita o DoS, então o impacto é de operador. | `.max()` em USER_IDS (ex.: 1000), `.safe()` nos ids, rejeitar duplicados, teto em RITMO_MS e HTTP_TIMEOUT_MS (ex.: 600000). |
| F-04 | Baixa | `package.json:23-40` | A06 | 27 advisories moderate/low, só em dependências de desenvolvimento (cadeia glob/minimatch/deepmerge do nest-cli/jest). Produção tem 0. | Reavaliar após atualização do `@nestjs/cli`/jest. Não usar `npm audit fix --force` às cegas. |
| F-05 | Baixa | `.claude/settings.json:7,17` | A08 | Hooks de SessionStart executam `npx -y @brisanet/harness` sem versão fixa (um dos dois usa `>=0.7.0`). É um vetor de supply chain no ambiente do dev, que também guarda o .env com segredos. | Fixar a versão ou o hash do pacote, ou documentar como infra aceita do harness. Fora do código do script. |
| F-06 | Informativo | (futuro) | A09 | Quando houver cliente HTTP, erros de bibliotecas como axios/fetch podem incluir headers e cookies (`error.config`) em stack e log. | Na change de cliente HTTP: envolver erros, logar só método, path, status e `erro.name`, e adicionar teste sentinela de vazamento (padrão já usado em `env.schema.spec.ts` e `main.spec.ts`). |
| F-07 | Aceito pelo usuário | n/a | Secret | O valor real de X-Auth-Brisanet já foi exposto fora do git (documento compartilhado). A troca do valor é pendência do usuário. Não bloqueante. | Rotacionar o valor e invalidar o antigo. Registrar a data da troca. |

## Pontos positivos

- Mensagens de validação 100% próprias, que nunca ecoam o valor recebido. Há testes com sentinela de token.
- `EnvInvalidoError` descarta o ZodError, então não vaza `input` pelo stack.
- `main.ts` valida antes de criar o contexto Nest e falha com exit code 1 sem efeitos colaterais. Loga apenas `erro.name` em falhas inesperadas.
- IDs de funcionários não são logados individualmente (só a contagem).
- `.env` ignorado, `.env.example` e docs só com placeholders, nenhum segredo ou UUID versionável encontrado.
- Fila serial com intervalo mínimo de 1 s e erro isolado por tarefa. `npm audit --omit=dev` retorna 0.
- `loadEnvFile` não sobrescreve variáveis já presentes no ambiente.

## Conclusão

Nenhum finding Crítico ou Alto. A change não tem chamadas HTTP, e os controles de segredos (sem eco em mensagem, log ou stack, .gitignore, placeholders) estão corretos. Status: APROVADO COM RESSALVAS. F-02 e F-06 devem ser tratados na change que introduzir o cliente HTTP, e F-01 e F-03 são ajustes baratos que podem entrar já. F-04 e F-05 ficam como dívida aceita. F-07 é a pendência do usuário (rotação do X-Auth-Brisanet), registrada como risco aceito.

## Re-review (delta do ciclo 1)

Escopo: `.gitignore`, `src/config/env.schema.ts`, `src/config/env.schema.spec.ts`, `.env.example`, `specs/configuracao-execucao/spec.md`. F-04 e F-05 estão fora do delta e não foram reabertos.

| Achado | Status | Evidência |
| ------ | ------ | --------- |
| F-01 | Corrigido | `.gitignore:1-4` tem `.env`, `.env.*`, `!.env.example` e `*.log`. `git check-ignore` confirmou: `.env`, `.env.local` e `x.log` ignorados, `.env.example` versionável. |
| F-02 (parcial) | Corrigido na parte de credenciais; `http` aceito | `src/config/env.schema.ts:76-86` rejeita `username`/`password` com mensagem própria (sem eco, teste em `env.schema.spec.ts:145`). `http:` continua aceito (`env.schema.ts:69`, teste `:155`) por decisão do usuário: risco aceito, não bloqueante. Allowlist de host segue como recomendação para a change do cliente HTTP. |
| F-03 | Corrigido | `RITMO_MS` 1000-60000 e `HTTP_TIMEOUT_MS` 1000-300000 (`env.schema.ts:22-35,97-98`), ambos abaixo do limite de 2^31-1 do `setTimeout`. `USER_IDS` com safe integers, sem duplicados e no máximo 10000 (`env.schema.ts:37-60`); `COD_*` com `isSafeInteger` (`:20`). Spec e `.env.example` alinhados com o código; testes em `env.schema.spec.ts:106-143`. |

Verificações adicionais do delta: nenhuma mensagem nova ecoa valor recebido (usuário e senha da URL, IDs duplicados); `.env.example` contém só placeholders (`<cookie NovoRevan>`, `<header X-Auth-Brisanet>`, host `exemplo.interno`); nenhum finding novo.

Findings em aberto no delta: nenhum Crítico, Alto ou Médio. Restam Baixos já documentados e aceitos (F-02 http/allowlist, F-04, F-05) e os itens F-06 (futuro) e F-07 (aceito pelo usuário).

**Veredito do delta: APROVADO** (F-01 e F-03 resolvidos; F-02 resolvido nas credenciais, com `http` como risco aceito pelo usuário).
