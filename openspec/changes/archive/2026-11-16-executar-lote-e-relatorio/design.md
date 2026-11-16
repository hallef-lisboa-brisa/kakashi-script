# Design

## Context

Estado atual (commits `3518441` e `65b8eeb`):
- **Bootstrap:** `main.ts` valida o env antes de subir o Nest (`bootstrap(): Promise<number>`), cria o contexto do `RemanejamentoWorkerModule`, loga "configuração válida" e fecha. Ele importa `NestFactory` e o módulo dinamicamente, depois da validação.
- **Caso de uso:** `RemanejarFuncionarioUseCase.executar(userId, destino)` nunca lança e devolve `ResultadoFuncionario { userId, status, passoFalha, alvoId, statusHttp, erro }`.
- **Contexto da execução:** `EXECUCAO` fornece `{ timestamp, diretorioSaida }`, e o `ArquivoSnapshotRepository` grava `<saida>/snapshots/snapshot-<ts>.json`, com sufixo `-2` em colisão.
- **Ritmo:** o `RitmoService` serializa as requisições.

As specs `execucao-lote` e `relatorio-execucao` definem o comportamento novo.
Os caminhos seguem o binding `node-nestjs`.

## Goals / Non-Goals

**Goals:**
- `main.ts` fino: valida, cria o contexto, chama o caso de uso do lote e traduz o resultado em exit code.
- A orquestração do lote fica num caso de uso testável sem processo nem sinal real, com a interrupção injetada como abstração.
- O relatório fica atrás de um contrato, como o snapshot.

**Non-Goals:**
- Dry-run, retry, paralelismo, destinos por funcionário, rollback.
- Mudar a mensagem de erro do resultado (F2, pendente do usuário).

## Decisions

### D1. Módulo `src/lote/`

```
src/lote/
├── lote.module.ts
├── entities/      resultado-lote.entity.ts (ResumoLote, ItemRelatorio, StatusItem = REMANEJADO|FALHA|NAO_PROCESSADO)
├── contracts/     relatorio.repository.ts      (abstract: salvar(relatorio): Promise<string>  → caminho)
│                  sinal-interrupcao.ts         (abstract: get solicitada(): boolean)
├── services/      montar-relatorio.domain-service.ts   (puro: resultados + meta → Relatorio)
│                  formatar-resumo.ts                   (puro: Relatorio → linhas de console)
├── use-cases/     executar-lote.use-case.ts
└── repositories/  arquivo-relatorio.repository.ts
                   sinal-processo.ts            (implementa SinalInterrupcao com process.on SIGINT/SIGTERM)
```

O `RemanejamentoWorkerModule` passa a importar o `LoteModule`. O
`SnapshotRepository` precisa expor `caminhoArquivo` (o sufixo `-2` pode mudar o
nome), para que o relatório use o mesmo nome-base. O contrato ganha o getter
`caminho(): string | null`.

### D2. `ExecutarLoteUseCase.executar(userIds, destino): Promise<ResultadoLote>`
- Laço `for…of` com `await`, sem `Promise.all`. Antes de cada funcionário verifica `sinal.solicitada`; se estiver ativo, marca o funcionário e todos os seguintes como `NAO_PROCESSADO` e sai do laço.
- Depois de cada funcionário: `Logger.log` com a linha de progresso (spec `execucao-lote`), a partir do `ResultadoFuncionario`. O caso de uso por funcionário já logou o detalhe da falha; a linha de progresso só resume.
- No fim, monta o relatório (D3), tenta `relatorio.salvar` e escreve o resumo (D4). Devolve `{ relatorio, caminhoRelatorio | null, exitCode }`.
- `exitCode` = `0` se todos `REMANEJADO` **e** o relatório foi salvo; senão `2`.
- O caso de uso **não** chama `process.exit` nem registra handlers de sinal: a abstração `SinalInterrupcao` é injetada e o teste usa um dublê que liga a flag no meio do laço.

### D3. Relatório (`MontarRelatorioDomainService`)
O formato é o da spec `relatorio-execucao`. As chaves são em snake_case, para
alinhar com o snapshot e com o documento de origem:

```json
{ "execucao": { "inicio": "...Z", "fim": "...Z", "ambiente": "<origin>", "destino": {"departamento_id":20,"setor_id":5,"grupo_id":7},
                "total": 3, "remanejados": 2, "falhas": 1, "nao_processados": 0, "interrompida": false,
                "arquivo_snapshot": "output/snapshots/snapshot-<ts>.json" },
  "resultados": [ { "user_id": 10059, "status": "REMANEJADO", "passo_falha": null, "alvo_id": null, "status_http": null, "erro": null } ] }
```

`ambiente` = `new URL(DOMINIO_URL).origin`. O `arquivo_snapshot` usa caminho
relativo ao cwd. A função é pura: recebe `inicio`/`fim` como parâmetros e não
lê relógio.

### D4. Resumo de console (`formatarResumo`)
Função pura que devolve `string[]`, e o caso de uso escreve cada linha com
`Logger.log` (ou `Logger.warn` quando há falhas). As linhas trazem os totais, um
item por falha (`<id> · <PASSO> · alvo <id> · HTTP <status|->`) e os caminhos.
Quando o relatório não foi salvo: `Logger.error('relatório não foi salvo: <código errno>')`.

### D5. `ArquivoRelatorioRepository`
Mesmo padrão do snapshot: `mkdir(<saida>/relatorios, { recursive, mode: 0o700 })`
e depois `chmod 0o700` explícito (o diretório pode já existir), escrita `.tmp`
com `mode 0o600`, `rename`, remoção do `.tmp` órfão em falha. Nome
`relatorio-<base>.json`, em que `<base>` é o nome-base efetivo do snapshot
(inclui o `-2`). Sem snapshot, usa `EXECUCAO.timestamp` com o mesmo esquema de
sufixo.

### D6. Interrupção (`SinalProcesso`)
`onModuleInit` registra `process.once('SIGINT'|'SIGTERM', …)`. O primeiro sinal
liga `solicitada = true` e loga "interrupção solicitada: terminando o
funcionário atual". O segundo SIGINT chama `process.exit(130)`.
`onModuleDestroy` remove os listeners. A classe é a única que toca `process`
nesta change, além do `main.ts`.
- *Alternativa descartada:* `AbortController` atravessando o caso de uso de funcionário até o axios. Cortaria a requisição no meio e deixaria o funcionário num estado intermediário que o resultado não descreveria. A spec pede que o funcionário em curso seja concluído.

### D7. `main.ts`
Depois de validar, cria o contexto, obtém o `ExecutarLoteUseCase`, monta o
`Destino` a partir de `COD_*` e executa. O exit code vem do resultado. Exceção
ao criar o contexto ou fora do lote vira exit `1` com log só do `erro.name`. O
`app.close()` fica num `finally`. Com config inválida, o comportamento atual é
mantido (exit 1, nada criado).
- Os testes de processo existentes (`main.spec.ts`) que usam env válido passariam a chamar a API. Eles passam a apontar `DOMINIO_URL` para um servidor `node:http` local, iniciado no próprio teste, que responde aos 6 endpoints, e usam `cwd` temporário (o `output/` vai para lá). Isso cobre o exit 0, o exit 2 (servidor responde 500 num passo) e os ramos de erro do `main.ts`, que eram uma sugestão pendente do gate da fundação.

### D8. Pendências técnicas incorporadas
- `LIMITE_MENSAGEM` vai para `src/remanejamento/entities/limites.ts`, importado pelo repositório e pelo caso de uso (sugestão do gate da change anterior).
- `ArquivoSnapshotRepository`: `chmod 0o700` explícito no diretório depois do `mkdir` (residual de segurança).
- README: seção "Operação" (D9).

### D9. README de operação
1. Copiar o `.env.example` e preencher, apontando `DOMINIO_URL` para **homologação** primeiro.
2. Rodar com 1 ou 2 IDs de teste e conferir na interface.
3. Rodar o lote real.
4. Ler o resumo e o relatório.
5. Reprocessar só os IDs em `FALHA` copiando-os para `USER_IDS`.
6. Reverter manualmente consultando o snapshot.
7. Tabela de exit codes 0/1/2/130.
8. Retenção e permissões de `output/`.

## Risks / Trade-offs

- [Lote longo com sessão expirando: falhas 401/403 em sequência] → o lote segue (PRD). O resumo agrupa as falhas e o README orienta a reprocessar só os IDs em falha com um token novo.
- [SIGKILL ou queda de energia no meio de um funcionário] → sem relatório, e o funcionário pode ficar em estado intermediário. O snapshot já está gravado antes da primeira alteração, o que permite a correção manual.
- [O `main.spec` com servidor HTTP local deixa a suíte mais lenta, porque o ritmo é ≥ 1 s] → os testes de processo usam `RITMO_MS=1000` (mínimo) e lotes de 1–2 IDs, num total estimado abaixo de 15 s.
- [O corpo de erro passa a ser persistido no relatório (F2)] → mascarado e truncado. O arquivo tem modo 0600 e a decisão está pendente com o usuário.

## Migration Plan

`npm run remanejar` deixa de ser só validação e passa a alterar dados. Não há
migração de estado. O commit e o README deixam explícito que a primeira
execução real deve ser em homologação (Fase 4 do Roadmap).
