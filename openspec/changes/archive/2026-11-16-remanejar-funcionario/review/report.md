# Review de Conformidade — remanejar-funcionario

**Change:** remanejar-funcionario
**Data:** 2026-11-16
**Branch:** master (base: master, mudancas nao commitadas + untracked)
**Veredito:** APROVADO COM RESSALVAS
**Arquivos revisados:** 25 (src: 6 modificados + 20 novos incl. 5 specs/ module spec; README; package.json)  ·  **Linhas:** +~1160 / -6 (src novo ~1153 linhas)

## Resumo

Implementa o remanejamento de um funcionario ponta a ponta (consulta, snapshot atomico, plano puro, cliente HTTP sanitizado, caso de uso que nunca lanca). Build, 102 testes e lint passam; todas as 9 tasks estao completas e as specs WHEN/THEN estao cobertas. Restam apenas sugestoes de baixo impacto.

## Artefatos de Referencia

- Proposal: `openspec/changes/remanejar-funcionario/proposal.md`
- Design: `openspec/changes/remanejar-funcionario/design.md`
- Tasks: `openspec/changes/remanejar-funcionario/tasks.md`
- Specs: `openspec/changes/remanejar-funcionario/specs/`

## Conformidade com Patterns (Skills)

Binding resolvido: `node-nestjs` (STACK-MAIN.md). Checklists lidos de `.claude/skills/<skill>/SKILL.md`; `security-deep-review` (task 5.1) nao lido: skill de outro review, coberto por `security/report.md`.

| Task | Skills anotadas | Conforme | Observacoes |
| ---- | --------------- | -------- | ----------- |
| 1.1, 1.2 | `worker` | Sim | Segredos via env; ExecucaoModule global; sem import de HTTP server |
| 2.1, 2.2 | `domain-model` | Sim | Entidades/erros sem framework; contratos abstract class no dominio, implementados em repositories |
| 2.3 | `domain-service` | Sim | Regra pura, sem I/O, retorno tipado, dedup de IDs |
| 3.1-3.3 | `repository` | Sim | Erro axios nao atravessa a fronteira; resposta validada por Zod; vazio distinto de erro; recursos temporarios limpos |
| 4.1 | `use-case` | Sim (ressalva 💡) | Nunca lanca, erro de infra distinguivel por passo/status; import de constante da camada repositories (ver achado 1) |
| 4.2 | `use-case`, `worker` | Sim | Modulo liga contratos as implementacoes; worker module importa sem mudar `main.ts` |
| 5.1 | `security-deep-review` | N/A | Task de verificacao; achados F1-F5 tratados no `security/report.md` |

## Aderencia ao Design

| Decisao tecnica (design.md) | Implementado | Observacoes |
| --------------------------- | ------------ | ----------- |
| D1 estrutura do modulo e DI por abstract class | Sim | Todos os arquivos existem nos caminhos previstos |
| D2 tipos de dominio | Sim | |
| D3 planejamento puro com dedup | Sim | `planejar-remanejamento.domain-service.ts:10-31` |
| D4 caso de uso, nunca relanca, uma linha de log | Sim | `remanejar-funcionario.use-case.ts:24-85` |
| D5 cliente HTTP (ritmo, timeout, maxRedirects 0, ErroGerencia sem cause, mascara + 500) | Sim | Acrescimos do Fixer: `proxy:false`, limites de corpo, mascara JSON/URL |
| D6 snapshot atomico, rollback em memoria, sufixo `-N` | Sim | Modos 0700/0600 acrescidos (F4) |
| D7 remover reexport `ENV` | Sim | `app-config.module.ts` e spec ajustados |

Decisoes: 7/7.

## Tasks Verificadas

| Task | Status | Observacoes |
| ---- | ------ | ----------- |
| 1.1 a 1.2 | Completa | deps em package.json; execucao.ts/module/spec existem |
| 2.1 a 2.3 | Completa | entidades, erros, contratos, servico + spec |
| 3.1 a 3.3 | Completa | dto, sanitizar, http, snapshot + specs |
| 4.1 a 4.2 | Completa | use case + spec; modulo + spec; worker module atualizado |
| 5.1 | Completa | cobertura `src/remanejamento` 100% linhas; `git status` sem output/.env/dist |

Tasks: 9/9 completas. A validacao `openspec validate --strict` da 5.1 nao foi reexecutada neste review.

## Build, Testes e Lint

| Verificacao | Comando executado | Resultado |
| ----------- | ----------------- | --------- |
| Build / type-check | `npm run build` | OK |
| Testes unitarios | `npm test` | 102 passando / 0 falhando / 0 pulados (usuario nao-root, teste de diretorio somente leitura executado) |
| Testes de integracao | — | N/A (sem convencao no projeto; API real fora de escopo) |
| Lint | `npm run lint` | OK |
| Testes novos nesta change | — | specs em 8 arquivos (dominio, use case, 2 repositorios, sanitizar, execucao, modulo) |

Falhas: nenhuma.

## Problemas Encontrados

| Severidade | Arquivo:Linha | Descricao | Skill violada | Sugestao de fix |
| ---------- | ------------- | --------- | ------------- | --------------- |
| 💡 | `src/remanejamento/use-cases/remanejar-funcionario.use-case.ts:10` | O caso de uso importa `LIMITE_MENSAGEM` de `repositories/sanitizar-erro`, ou seja, aplicacao dependendo de infraestrutura (direcao de dependencia). Impacto pratico minimo (constante). | `use-case` | Mover a constante para `entities/` ou `errors/` (ex.: junto de `ErroGerencia`) e importar de la nos dois lados. |
| 💡 | `src/remanejamento/repositories/arquivo-snapshot.repository.ts:34-38` | Se o mesmo `userId` for registrado duas vezes na mesma execucao, a entrada original e sobrescrita pela lotacao ja alterada, perdendo o estado anterior para auditoria/reversao. | — | Na change do lote, deduplicar `USER_IDS` ou manter a primeira entrada (nao sobrescrever se a chave ja existe). |
| 💡 | `src/remanejamento/use-cases/remanejar-funcionario.use-case.ts:81-83` | Achado F2 de seguranca (pendente de decisao do usuario): corpo de erro da API, ate 500 caracteres e ja mascarado, vai ao Logger e ao resultado; pode conter dado pessoal. Nao bloqueante. | — | Decidir: logar so status/statusText e manter o corpo apenas no relatorio de `output/`. |

## Qualidade de Codigo

| Eixo | Status | Observacao |
| ---- | ------ | ---------- |
| Tipagem explicita no boundary, sem escape de tipo | OK | `unknown` + Zod no boundary; unico cast e `NodeJS.ErrnoException` (use-case:78), aceitavel |
| Erro estruturado, sem erro generico | OK | `ErroGerencia` sem `cause` |
| Ausencia/null tratada antes do acesso | OK | `?.` e `safeParse` |
| Acesso a dados parametrizado | N/A | Sem banco; caminhos montados de numeros validados (Zod int seguro / USER_IDS) |
| Direcao de dependencia preservada | Atencao | Achado 1 (💡) |
| Dependencia injetada por contrato | OK | abstract class como token |
| Nomenclatura conforme convencao | OK | |
| Early return em erro | OK | |

## Nao revisado

- `package-lock.json` — nao revisado: gerado (lockfile)
- Specs (`*.spec.ts`) lidas apenas por cobertura e execucao (resultado de testes), sem leitura linha a linha.
- Eixos degradados: nenhum

## Pontos Positivos

- Regra de ordem/pulo isolada em funcao pura testavel.
- Credenciais protegidas em profundidade (sem `cause`, mascara literal/JSON/URL, `proxy:false`, `maxRedirects:0`).
- Snapshot atomico com rollback em memoria e permissoes restritas.

## Recomendacoes

- Resolver a decisao pendente F2 junto com o relatorio da change `executar-lote-e-relatorio`.
- Tratar `USER_IDS` duplicados nessa change (ver achado 2).

## Conclusao

Nenhuma condicao de REPROVADO (build OK, 0 testes falhando, 0 tasks pendentes, 0 achados 🚨). Existem 3 achados 💡, logo a linha "APROVADO COM RESSALVAS" da tabela do passo 7.
