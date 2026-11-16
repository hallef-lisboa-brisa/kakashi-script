# Proposal

## Why

O remanejamento de **um** funcionário já existe (`remanejar-funcionario`), mas
`npm run remanejar` ainda só valida a configuração. Falta o que torna o script
utilizável: processar toda a lista `USER_IDS` em sequência, mostrar o progresso,
consolidar o resultado num relatório e sinalizar pelo exit code se o lote teve
falhas (PRD §4 e §5; Fase 3 do Roadmap). Sem isso, o operador não tem como
rodar o lote nem saber quem precisa de tratamento manual.

## What Changes

- `npm run remanejar` passa a executar o lote. Ele valida a configuração, monta o destino a partir de `COD_DEPARTAMENTO`/`COD_SETOR`/`COD_GRUPO` e remaneja cada ID de `USER_IDS`, um de cada vez e na ordem, com o caso de uso existente.
- Progresso no console por funcionário (`[i/N] user <id> → REMANEJADO | FALHA (<passo>)`). A falha de um funcionário não interrompe os demais.
- Relatório final:
  - **Console:** resumo com total, sucessos e falhas, e a lista de IDs em falha com o passo e o status HTTP;
  - **Arquivo:** `output/relatorios/relatorio-<timestamp>.json`, com o mesmo timestamp do snapshot, gravado de forma atômica e com permissão restrita.
- Exit codes: `0` quando todos foram remanejados, `1` para configuração inválida ou erro de infraestrutura que impeça o lote, `2` quando o lote terminou com ao menos uma falha ou foi interrompido.
- Interrupção pelo operador (Ctrl+C / SIGINT ou SIGTERM): termina o funcionário em andamento, não começa os seguintes, marca-os como `NAO_PROCESSADO` no relatório e encerra com exit `2`.
- README de operação: preparar o `.env`, executar em homologação antes de produção, ler o snapshot e o relatório, reprocessar só os IDs em falha e reverter manualmente.
- Pendências técnicas das changes anteriores:
  - a constante `LIMITE_MENSAGEM` sai da camada de repositório;
  - os diretórios de `output/` têm a permissão 0700 aplicada mesmo quando já existem;
  - os ramos de erro do `main.ts` ganham teste.

Fora desta change: dry-run, rollback automático, retry, paralelismo e destinos
diferentes por funcionário (fora de escopo no PRD), além da validação em
homologação (Fase 4, ação do operador).

## Capabilities

### New Capabilities

- `execucao-lote`: execução sequencial da lista de funcionários, com progresso, isolamento de falhas, interrupção segura pelo operador e exit code do lote.
- `relatorio-execucao`: consolidação do resultado da execução no console e num arquivo JSON por execução, sem credenciais.

### Modified Capabilities

<!-- Nenhuma mudança de requisito. configuracao-execucao, ritmo-requisicoes,
     remanejamento-funcionario e snapshot-lotacao são usados como estão. O
     exit 0 após validar a config passa a ser coberto pelo exit code do lote
     (execucao-lote); o requisito de configuracao-execucao continua verdadeiro. -->

## Impact

- **Código:**
  - novo módulo `src/lote/`, com o caso de uso de execução do lote, o contrato e a implementação do relatório em arquivo e o formatador do resumo;
  - `src/workers/remanejamento/main.ts` e o módulo do worker;
  - mudança pequena em `src/remanejamento/` (constante) e no snapshot (chmod).
- **Comportamento visível:** `npm run remanejar` passa a **alterar dados** na API de gerência apontada por `DOMINIO_URL`. O README orienta a validar primeiro em homologação.
- **Disco:** cria `output/relatorios/` (já no `.gitignore`).
- **Dependências:** nenhuma nova.
- **Catálogo Backstage:** não se aplica, porque o usuário o dispensou (script temporário).
- **Pendente de decisão do usuário (F2):** hoje o corpo de erro da API, mascarado e truncado em 500 caracteres, vai para o log e o resultado, e passa a ir também para o arquivo de relatório. Se o usuário decidir registrar só o status e o código, isso entra como MODIFIED em `remanejamento-funcionario`.
