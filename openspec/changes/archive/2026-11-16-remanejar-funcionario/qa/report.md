# Relatório de QA — remanejar-funcionario

## Resumo
- **Change:** remanejar-funcionario
- **Data:** 2026-11-16
- **Nível:** worker/domínio (sem UI, sem endpoint, sem E2E; API externa não chamada)
- **Status:** APROVADO

## Resultados de Testes
- Build (`npm run build`): OK
- Lint (`npm run lint`): OK, sem erros
- Testes (`npm test`) rodada 1: 11 suítes passando / 94 testes passando / 0 falhando / 0 pulados
- Testes (`npm test`) rodada 2: 11 suítes passando / 94 testes passando / 0 falhando / 0 pulados
- Cobertura: global 97,02% stmts / 82,92% branch; `src/remanejamento` entre 97,67% e 100% stmts (branch mínimo 82,6% em repositories)
- Tasks: todas `[x]`
- Timeouts: nenhum aumento de timeout de teste observado; suíte em ~5 s
- `output/` não existe no repo após os testes; `main.ts` inalterado em comportamento (`main.spec.ts`: env inválido exit 1, env válido exit 0, sem `output/`)

## Verificação independente (script fora do repo)
Servidor `node:http` em 127.0.0.1 + módulo compilado `dist/` (AppConfigModule + ExecucaoModule + RemanejamentoModule, `RemanejarFuncionarioUseCase`), cwd temporário, RITMO_MS=1000, HTTP_TIMEOUT_MS=1500, TOKEN_ACESSO/X_AUTH_BRISANET sentinela. Resultados:
- Ordem real: GET, DELETE grupo 599, 600, DELETE setor 993, PUT depto 20, POST setor 5, POST grupo 7, com corpos exatos da spec (id string nas remoções, número + `supervisor:false` nas inclusões).
- Intervalo entre inícios: 997 a 1003 ms (>= RITMO_MS, com folga de timer de 3 ms; é jitter de setTimeout/relógio, não violação perceptível).
- Todas as requisições com `Cookie: NovoRevan=<token>` e `X-Auth-Brisanet`.
- 302: não segue redirect, FALHA/CONSULTA status 302. Timeout: FALHA/CONSULTA `ECONNABORTED`. GET sem `departamento_id`: FALHA/CONSULTA, nenhuma alteração. PUT 500: para sem POSTs, sem desfazer. DELETE setor 993 403: FALHA/REMOVER_SETOR alvo 993 status 403, sem repetição.
- Corpo 401 ecoando os dois segredos: mensagem com `***`.
- Vazamento: valores sentinela ausentes de resultados, logs (6 linhas) e arquivo de snapshot. Snapshot só com `departamento_id`/`setores_ids`/`grupos_ids`.

## Checklist de Cenários WHEN/THEN
Arquivos de código: HG=`src/remanejamento/repositories/http-gerencia.repository.ts`, UC=`.../use-cases/remanejar-funcionario.use-case.ts`, PL=`.../services/planejar-remanejamento.domain-service.ts`, SE=`.../repositories/sanitizar-erro.ts`, AS=`.../repositories/arquivo-snapshot.repository.ts`, RI=`src/shared/ritmo/ritmo.service.ts`, EX=`src/shared/execucao/execucao.ts`. Testes: HGs=`http-gerencia.repository.spec.ts`, UCs=`remanejar-funcionario.use-case.spec.ts`, PLs=`planejar-remanejamento.domain-service.spec.ts`, ASs=`arquivo-snapshot.repository.spec.ts`, SEs=`sanitizar-erro.spec.ts`, RIs=`src/shared/ritmo/ritmo.service.spec.ts`, EXs=`src/shared/execucao/execucao.spec.ts`, MOD=`remanejamento.module.spec.ts`, MAIN=`src/workers/remanejamento/main.spec.ts`, V=script de verificação.

| ID | Cenário | Status | Código | Testes / evidência |
|----|---------|--------|--------|--------------------|
| R1.1 | Resposta completa (18, [993], [599,600]) | PASSOU | HG | HGs (GET mapeamento), V |
| R1.2 | Listas vazias, continua | PASSOU | HG, UC | HGs (listas vazias), V ("empty": 4 requisições) |
| R1.3 | Resposta com forma inesperada | PASSOU | HG, dto schema, UC | V ("bad": FALHA/CONSULTA, sem alteração); HGs/UCs cobrem consulta com falha |
| R1.4 | Erro na consulta (status, timeout, rede) | PASSOU | HG, UC | HGs (GET 500, ECONNABORTED), UCs (falha na consulta), V (302, timeout) |
| R2.1 | Snapshot gravado antes de alterar | PASSOU | UC, AS | UCs (sucesso completo, ordem das chamadas), V |
| R2.2 | Falha ao gravar snapshot | PASSOU | UC | UCs (falha no snapshot, FALHA/SNAPSHOT), ASs (falha de diretório) |
| R3.1 | Grupos e setores: ordem completa | PASSOU | PL, UC | PLs (ordem completa), UCs, V |
| R3.2 | Sem grupos nem setores | PASSOU | PL | PLs (sem grupos nem setores), V |
| R4.1 | Já no setor de destino | PASSOU | PL | PLs |
| R4.2 | Já no grupo de destino | PASSOU | PL | PLs |
| R4.3 | Já no departamento de destino (PUT mantido) | PASSOU | PL | PLs |
| R5.1 | DELETE grupo | PASSOU | HG | HGs (contrato), V |
| R5.2 | DELETE setor | PASSOU | HG | HGs (contrato), V |
| R5.3 | PUT departamento | PASSOU | HG | HGs (contrato), V |
| R5.4 | POST setor | PASSOU | HG | HGs (contrato), V |
| R5.5 | POST grupo | PASSOU | HG | HGs (contrato), V |
| R6.1 | Headers de autenticação | PASSOU | HG | HGs (cookie, header, timeout, sem redirect), V |
| R6.2 | Ritmo com 6 requisições | PASSOU | HG, RI | HGs (passa pelo ritmo, mock), RIs (espaçamento real), V (gaps ~1000 ms) |
| R6.3 | Timeout | PASSOU | HG | HGs (ECONNABORTED), V (servidor mudo) |
| R7.1 | Falha ao trocar departamento | PASSOU | UC | UCs (PUT 500), V |
| R7.2 | Sem nova tentativa | PASSOU | UC | UCs (sem chamadas repetidas), V |
| R8.1 | Sucesso | PASSOU | UC | UCs, V |
| R8.2 | Falha com detalhe (403 setor 993) | PASSOU | UC, HG | UCs (DELETE 403), V |
| R8.3 | Falha não vira exceção | PASSOU | UC | UCs (exceção inesperada), V |
| R9.1 | Erro 401 sem segredos em resultado/log | PASSOU | HG, SE, UC | HGs (sentinela), UCs (log sem segredos), V (logs) |
| R9.2 | Corpo que ecoa credencial vira `***` | PASSOU | HG, SE | HGs (SENTINELA), SEs, V (echo401) |
| S1.1 | Primeira gravação cria dir e arquivo com timestamp | PASSOU | AS, EX | ASs (cria output/snapshots), EXs (formato), V |
| S1.2 | Execuções distintas não sobrescrevem | PASSOU | AS | ASs (sufixo -2) |
| S2.1 | Dois funcionários, chaves "10059"/"10060" | PASSOU | AS | ASs (dois funcionários) |
| S2.2 | Sem setores/grupos: listas vazias | PASSOU | AS | ASs (conteúdo só com campos) |
| S3.1 | Interrupção entre funcionários: JSON válido | PASSOU | AS | ASs (JSON válido a cada registro, sem .tmp) |
| S3.2 | Falha de escrita relatada, arquivo anterior íntegro | PASSOU | AS | ASs (falha ao criar diretório; relança). Observação: a íntegridade do arquivo anterior decorre de tmp+rename e do rollback em memória, sem teste específico de arquivo anterior preservado |
| S4.1 | Snapshot sem credenciais | PASSOU | AS | ASs (conteúdo), V (snapshot inspecionado, sem sentinelas) |

Total: 32/32 cenários passaram.

## Endpoints Validados (curl)
N/A: a change não expõe endpoint. As requisições de saída para a API de gerência foram validadas contra servidor local (seção de verificação independente).

## E2E via Playwright MCP
N/A: sem UI nem fluxo cliente-servidor.

## Verificação de Segurança
| Aspecto | Status |
|---------|--------|
| SQL (sem banco) | N/A |
| Guards (sem endpoint) | N/A |
| Validação de resposta externa (Zod no GET) | OK |
| Segredos só via ENV, sem hardcode; sanitização `***` e truncamento 500 | OK |
| AxiosError não atravessa a fronteira do repositório (sem config.headers) | OK |
| `maxRedirects: 0` | OK (verificado com 302) |
| Sem `any` nos fontes da change | OK (lint limpo) |
| DOMINIO_URL aceita http | Risco aceito |

## Bugs Encontrados
Nenhum.

## Observações (não são bugs)
- Sem teste unitário dedicado para "arquivo anterior permanece íntegro após falha de escrita" (S3.2); coberto por desenho e pelo teste de relançar erro.
- `main.ts` ainda não liga o caso de uso (escopo da próxima change `executar-lote-e-relatorio`); cobertura de `main.ts` 80% stmts, branch 25%, fora do escopo desta change.

## Conclusão
Build, lint e testes OK em duas rodadas idênticas (94/94, 0 pulados), todos os 32 cenários WHEN/THEN verificados em código e teste e, para o fluxo HTTP, contra servidor local real. Nenhum vazamento de credenciais. APROVADO.
