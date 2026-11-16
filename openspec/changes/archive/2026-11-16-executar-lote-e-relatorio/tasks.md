# Tasks

## 1. Pendências técnicas herdadas

- [x] 1.1 Mover `LIMITE_MENSAGEM` para `src/remanejamento/entities/limites.ts` e atualizar os imports de `sanitizar-erro.ts` e `remanejar-funcionario.use-case.ts` (design D8); verificar com `npm run build && npm test` sem regressão e `grep -rn "repositories/sanitizar-erro" src/remanejamento/use-cases` vazio
      **Skills:** `domain-model`
- [x] 1.2 No `ArquivoSnapshotRepository`, aplicar `chmod 0o700` explícito no diretório após o `mkdir` e expor `caminho(): string | null` no contrato `SnapshotRepository` e na implementação (design D1/D8); verificar com teste: diretório pré-existente com 0o755 fica 0o700 após registrar (pular só em win32), e `caminho()` devolve o nome efetivo inclusive com sufixo `-2`
      **Skills:** `repository`

## 2. Domínio do lote

- [x] 2.1 Criar `src/lote/entities/resultado-lote.entity.ts` (`StatusItem`, `ItemRelatorio`, `Relatorio`, `ResultadoLote`) e os contratos `src/lote/contracts/relatorio.repository.ts` e `sinal-interrupcao.ts` como abstract classes (design D1); verificar com `npm run build`
      **Skills:** `domain-model`
- [x] 2.2 Criar `src/lote/services/montar-relatorio.domain-service.ts` (função pura, formato do design D3, `ambiente` = origin) e `formatar-resumo.ts` (design D4), com specs cobrindo: contagens por status; item de falha com `passo_falha`/`alvo_id`/`status_http`/`erro`; item `NAO_PROCESSADO` e `interrompida: true`; ordem igual a `USER_IDS`; `ambiente` sem caminho; linha de falha `10060 · TROCAR_DEPARTAMENTO · alvo 20 · HTTP 500`; lote sem falhas não lista IDs; verificar com `npm test`
      **Skills:** `domain-service`

## 3. Infraestrutura do lote

- [x] 3.1 Criar `src/lote/repositories/arquivo-relatorio.repository.ts` (design D5: `relatorios/` 0700 com chmod explícito, `.tmp` 0600 + rename, remoção do `.tmp` órfão, nome-base igual ao do snapshot, sufixo em colisão) com spec em diretório temporário cobrindo: nome alinhado ao snapshot (inclusive `-2`); cria diretório; permissões 0600/0700; não sobrescreve relatório existente; falha de escrita relança e não deixa `.tmp`; conteúdo sem valores sentinela de segredos
      **Skills:** `repository`
- [x] 3.2 Criar `src/lote/repositories/sinal-processo.ts` (design D6: 1º SIGINT/SIGTERM liga a flag e loga; 2º SIGINT → `process.exit(130)`; listeners removidos no destroy) com spec usando `process.emit` e `jest.spyOn(process, 'exit')` mockado; verificar que nenhum listener sobra após o destroy
      **Skills:** `worker`

## 4. Caso de uso do lote e ponto de entrada

- [x] 4.1 Criar `src/lote/use-cases/executar-lote.use-case.ts` (design D2) e `src/lote/lote.module.ts`; spec com `@nestjs/testing` e dublês cobrindo: ordem sequencial (o 2º só começa após o 1º resolver); falha isolada (2º de 3 falha, 3º processado); todos falham → lista inteira; linhas de progresso de sucesso e de falha; interrupção no meio (sinal ligado durante o 2º de 5 → 3º–5º `NAO_PROCESSADO`, `interrompida`, exit 2); exit 0 só com tudo `REMANEJADO` e relatório salvo; falha ao salvar relatório → resumo no console, mensagem "relatório não foi salvo", exit 2; nenhum valor sentinela de segredo nos logs
      **Skills:** `use-case`
- [x] 4.2 Atualizar `src/workers/remanejamento/main.ts` e `remanejamento-worker.module.ts` (design D7): após validar, montar `Destino` de `COD_*`, executar o lote e devolver o exit code; exceção fora do lote → exit 1 com log só do `erro.name`; `app.close()` em `finally`; config inválida mantém exit 1 sem criar nada
      **Skills:** `worker`
- [x] 4.3 Reescrever `src/workers/remanejamento/main.spec.ts` (design D7) com servidor `node:http` local em 127.0.0.1 e `cwd` temporário, cobrindo: env inválido → exit 1 sem `output/`; lote de 2 IDs com sucesso → exit 0, snapshot e relatório criados com o mesmo nome-base e permissões 0600; servidor responde 500 no PUT de um ID → exit 2 e relatório com `FALHA/TROCAR_DEPARTAMENTO`; falha ao criar o contexto (ex.: módulo que lança) → exit 1; requisições recebidas pelo servidor com cookie/header sentinela e nenhum sentinela no stdout/stderr; nenhum arquivo criado no repositório; suíte abaixo de 30 s
      **Skills:** `worker`

## 5. Documentação e integração final

- [x] 5.1 Atualizar `README.md` com a seção "Operação" (design D9) e a tabela de exit codes 0/1/2/130; verificar que os comandos e caminhos citados existem (`npm run remanejar`, `output/snapshots/`, `output/relatorios/`, `.env.example`)
      **Skills:** `worker`
- [x] 5.2 Rodar `npm run lint && npm test -- --coverage && npm run build` (testes 2 vezes); cobertura ≥ 80% em `src/lote` e `main.ts` com ramos de erro cobertos; `git status` sem `output/`, `.env` ou `dist/`; `git grep` sem valores de segredo; `OPENSPEC_TELEMETRY=0 npx --yes @fission-ai/openspec@latest validate executar-lote-e-relatorio --strict` válido (feito: review/gate-final.md)
      **Skills:** `security-deep-review`

## Workflow follow-up

- Arquivar a change após o gate de review (`openspec-orchestrate-apply`) e commitar.
- Próximo passo (Fase 4 do Roadmap, ação do operador): validar em homologação com 1 ou 2 IDs de teste, confirmando a premissa de headers mínimos.
- Decisão pendente do usuário (F2): manter ou não o corpo de erro (mascarado e truncado) em log, resultado e relatório.
- Catálogo Backstage: dispensado pelo usuário.
