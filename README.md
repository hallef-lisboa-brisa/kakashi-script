# Kakashi Script

Script temporário (NestJS standalone, sem servidor HTTP) para remanejar funcionários em lote pela API de gerência. Esta versão entrega a fundação: valida a configuração do `.env` e o controle de ritmo das requisições; o remanejamento em si vem nas próximas changes.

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

Os snapshots de lotação ficam em `output/snapshots/` (diretório 0700, arquivos 0600) e não são apagados automaticamente: contêm dados de funcionários, então limpe-os conforme a política de retenção.

## Execução

```bash
npm run remanejar
```

Compila e valida a configuração. Variáveis já definidas no ambiente têm precedência sobre o `.env`.

| Exit code | Significado                                                                     |
| --------- | ------------------------------------------------------------------------------- |
| 0         | Configuração válida                                                             |
| 1         | Configuração inválida (a mensagem lista as variáveis com problema, sem valores) |

## Desenvolvimento

```bash
npm run lint
npm test            # npm run test:cov para cobertura
npm run build
```
