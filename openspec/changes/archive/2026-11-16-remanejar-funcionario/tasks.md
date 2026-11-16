# Tasks

## 1. Preparação

- [x] 1.1 Instalar `@nestjs/axios` (compatível com Nest 11) e `axios`; remover o reexport `export { ENV }` de `src/config/app-config.module.ts` e ajustar imports para `src/config/env.token.ts` (design D7); verificar com `npm run build && npm test` sem regressão
      **Skills:** `worker`
- [x] 1.2 Criar `src/shared/execucao/execucao.ts` (token `EXECUCAO`, tipo `ContextoExecucao { timestamp; diretorioSaida }`, função `gerarTimestamp(data)` → ISO sem milissegundos com `:`→`-`) e `execucao.module.ts` global (design D6); verificar com `execucao.spec.ts` (formato `2026-11-16T14-30-00` para uma data fixa)
      **Skills:** `worker`

## 2. Domínio

- [x] 2.1 Criar as entidades em `src/remanejamento/entities/` (`Lotacao`, `Destino`, `PassoRemanejamento`, `PassoPlanejado`, `ResultadoFuncionario`) e os erros em `src/remanejamento/errors/` (`ErroGerencia { metodo, caminho, statusHttp?, mensagem }` sem `cause`; `FalhaPassoError` se útil) conforme design D2/D5; verificar com `npm run build`
      **Skills:** `domain-model`
- [x] 2.2 Criar os contratos `src/remanejamento/contracts/gerencia.repository.ts` (abstract class: `buscarLotacao`, `removerDeGrupo`, `removerDeSetor`, `trocarDepartamento`, `incluirEmSetor`, `incluirEmGrupo`) e `snapshot.repository.ts` (abstract class: `registrar(userId, lotacao)`); verificar com `npm run build`
      **Skills:** `domain-model`
- [x] 2.3 Criar `src/remanejamento/services/planejar-remanejamento.domain-service.ts` (função pura, design D3) e `planejar-remanejamento.domain-service.spec.ts` cobrindo: ordem completa grupos→setores→departamento→setor→grupo; sem grupos/setores; já no setor de destino; já no grupo de destino; já no departamento de destino (PUT mantido); IDs duplicados na lotação não geram DELETE repetido; verificar com `npm test`
      **Skills:** `domain-service`

## 3. Repositórios (I/O)

- [x] 3.1 Criar `src/remanejamento/dto/funcionario-gerencia-response.dto.ts` (schema Zod do GET, campos extras permitidos) e `src/remanejamento/repositories/sanitizar-erro.ts` (troca valores de `TOKEN_ACESSO`/`X_AUTH_BRISANET` por `***`, trunca em 500 caracteres); verificar com `sanitizar-erro.spec.ts` (substituição de ambos os segredos, truncamento, entrada não-string)
      **Skills:** `repository`
- [x] 3.2 Criar `src/remanejamento/repositories/http-gerencia.repository.ts` (design D5: `@nestjs/axios`, cada chamada dentro de `RitmoService.executar`, `baseURL`, `timeout`, `maxRedirects: 0`, headers de auth; conversão de todo erro em `ErroGerencia` sanitizado; GET validado pelo schema → lotação de domínio); verificar com `http-gerencia.repository.spec.ts` (HttpService mockado) cobrindo os 6 contratos da spec — método, caminho, corpo exato (id string nas remoções, número nas inclusões, `supervisor:false`, `base_departamento_id`) — headers de auth presentes, uso do `RitmoService`, timeout/`ECONNABORTED`, status 4xx/5xx com `statusHttp`, resposta GET com forma inválida, e teste sentinela: `ErroGerencia.mensagem` e `JSON.stringify(erro)` não contêm os valores de `TOKEN_ACESSO`/`X_AUTH_BRISANET` mesmo quando o corpo de erro os ecoa
      **Skills:** `repository`
- [x] 3.3 Criar `src/remanejamento/repositories/arquivo-snapshot.repository.ts` (design D6: objeto em memória, `mkdir -p`, escrita `.tmp` + `rename`, rollback da memória em falha, sufixo `-2`… se o arquivo da execução já existir ao iniciar); verificar com `arquivo-snapshot.repository.spec.ts` em diretório temporário cobrindo: cria `output/snapshots/` e o arquivo com o nome do timestamp; dois funcionários no mesmo arquivo com chaves `"10059"`/`"10060"`; listas vazias; arquivo sempre JSON válido após cada registro; falha de escrita (diretório sem permissão) relança e preserva o arquivo anterior; execução distinta não sobrescreve arquivo existente; conteúdo só com `departamento_id`/`setores_ids`/`grupos_ids`
      **Skills:** `repository`

## 4. Caso de uso e módulo

- [x] 4.1 Criar `src/remanejamento/use-cases/remanejar-funcionario.use-case.ts` (design D4: consulta → snapshot → plano → passos; para no primeiro erro; nunca lança; uma linha `Logger.error` por falha sem segredos) e `remanejar-funcionario.use-case.spec.ts` com `@nestjs/testing` e dublês `useValue` cobrindo: sucesso completo (`REMANEJADO`, ordem das chamadas); falha na consulta (nenhuma alteração, `FALHA/CONSULTA`); falha no snapshot (nenhuma alteração, `FALHA/SNAPSHOT`); snapshot registrado antes da primeira alteração (ordem de chamadas); PUT com 500 interrompe sem POSTs e sem desfazer DELETEs (`FALHA/TROCAR_DEPARTAMENTO`, `statusHttp` 500); falha no DELETE de setor 993 com 403 (passo, alvo, status, mensagem); nenhuma chamada repetida; exceção inesperada vira `FALHA`; log da falha sem valores sentinela dos segredos
      **Skills:** `use-case`
- [x] 4.2 Criar `src/remanejamento/remanejamento.module.ts` (HttpModule, `RitmoModule`, bindings `GerenciaRepository`→`HttpGerenciaRepository` e `SnapshotRepository`→`ArquivoSnapshotRepository`, exporta o caso de uso) e importar `RemanejamentoModule` e `ExecucaoModule` no `RemanejamentoWorkerModule` sem alterar o comportamento do `main.ts`; verificar com teste de módulo (`Test.createTestingModule` resolve `RemanejarFuncionarioUseCase` com env fictício) e com o `main.spec.ts` existente passando (exit 0/1 inalterados, nenhum `output/` criado na validação)
      **Skills:** `use-case`, `worker`

## 5. Integração final

- [x] 5.1 Rodar `npm run lint && npm test -- --coverage && npm run build` (testes 2 vezes); cobertura ≥ 80% em `src/remanejamento`; `git status` sem `output/`, `.env` ou `dist/`; `git grep` sem valores de segredo; `OPENSPEC_TELEMETRY=0 npx --yes @fission-ai/openspec@latest validate remanejar-funcionario --strict` válido (feito: review/gate-final.md)
      **Skills:** `security-deep-review`

## Workflow follow-up

- Arquivar a change após o gate de review (`openspec-orchestrate-apply`) e commitar.
- Próxima change: `executar-lote-e-relatorio` (Fase 3 do Roadmap). Ela liga o caso de uso ao `main.ts`, implementa o laço, o relatório e o exit code 2, e cobre os ramos de erro do `main.ts` (sugestão do gate da fundação).
- Catálogo Backstage: dispensado pelo usuário (script temporário).
