# Kakashi Script

Script temporário (NestJS standalone, sem servidor HTTP) para remanejar funcionários em lote pela API de gerência. `npm run remanejar` **altera dados** na API de gerência apontada por `DOMINIO_URL`: remaneja cada ID de `USER_IDS`, um de cada vez, e gera um relatório da execução.

## Pré-requisitos

- Node.js >= 20.12 (há `.nvmrc`; `nvm use`)
- npm

## Instalação

```bash
npm install
```

## Configuração

```bash
cp .env.example .env
```

Edite o `.env` com os valores reais. As variáveis estão descritas no `.env.example`. `TOKEN_ACESSO` e `X_AUTH_BRISANET` são segredos: o `.env` é ignorado pelo git e os valores nunca aparecem em log ou mensagem de erro.

Os snapshots de lotação ficam em `output/snapshots/` e os relatórios em `output/relatorios/` (ver Operação).

## Operação

1. Copie o `.env.example` para `.env` e preencha, apontando `DOMINIO_URL` para **homologação** primeiro.
2. Rode com 1 ou 2 IDs de teste em `USER_IDS` e confira o resultado na interface.
3. Rode o lote real: `npm run remanejar`. Compila e processa a lista, mostrando uma linha por funcionário (`[i/N] user <id> → REMANEJADO | FALHA (<passo>)`). A falha de um funcionário não interrompe os demais. Variáveis já definidas no ambiente têm precedência sobre o `.env`.
4. Leia o resumo no console (total, remanejados, falhas, não processados e os IDs em falha com passo e status HTTP) e o relatório em `output/relatorios/relatorio-<timestamp>.json`, que tem o mesmo timestamp do snapshot da execução. O corpo de erro da API aparece mascarado e truncado.
5. Para reprocessar, copie para `USER_IDS` só os IDs em `FALHA` (e `NAO_PROCESSADO`), com um token novo se a sessão expirou.
6. Para reverter manualmente, consulte a lotação anterior em `output/snapshots/snapshot-<timestamp>.json`. Não há rollback automático.
7. Ctrl+C (SIGINT) ou SIGTERM: o funcionário em andamento termina, os seguintes ficam `NAO_PROCESSADO`, o relatório é gravado e o exit code é 2. Um segundo sinal encerra na hora (SIGINT → 130, SIGTERM → 143), sem garantia de relatório.

| Exit code | Significado                                                                                        |
| --------- | -------------------------------------------------------------------------------------------------- |
| 0         | Todos os funcionários remanejados e relatório salvo                                                |
| 1         | Configuração inválida ou erro de infraestrutura que impediu o lote (a mensagem não mostra valores) |
| 2         | Ao menos uma falha, funcionário não processado (interrupção) ou relatório não salvo                |
| 130       | Segundo SIGINT: saída forçada                                                                      |
| 143       | Segundo SIGTERM: saída forçada                                                                     |

`output/` (snapshots e relatórios; diretórios 0700, arquivos 0600) contém dados de funcionários e não é apagado automaticamente: apague snapshots e relatórios após a conferência e, no máximo, em 30 dias (ou conforme a política da área). Exemplo: `find output -type f -mtime +30 -delete`.

## Desenvolvimento

```bash
npm run lint
npm test            # npm run test:cov para cobertura
npm run build
```
