---
skill: repository
stack: go-gin-hexagonal
status: completo
origem:
  herdado_de: skills/brisanet-go-backend-standard/references/ARCHITECTURE_LAYERS.md
  repo: Brisanet/holocron-portal-mudancas
  commit: nao-registrado
  arquivos:
    - server/infrastructure/repository/deployment/repository.go
    - server/infrastructure/postgres/deployment/pg.go
  nota: >-
    Extraído do domínio `deployment` (único domínio completo do repositório no
    momento da extração) por uma skill anterior, sem repo/commit exatos
    registrados na contribuição original. Preencher commit + faixas de linha no
    próximo PR que tocar este binding.
mantenedor: time de arquitetura
---

# Binding go-gin-hexagonal — repository

> Instancia o contrato de `../../SKILL.md` em Go, dividido em adapter fino
> (`infrastructure/repository`) + SQL real via squirrel (`infrastructure/postgres`).
> Regra que valha em qualquer stack pertence ao `SKILL.md`, não a este arquivo.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Adapter fino (implementa o contrato do domínio) | `server/infrastructure/repository/{module}/repository.go` |
| SQL real via squirrel | `server/infrastructure/postgres/{module}/pg.go` |
| Tradução de erro de constraint | `wrapPgConstraintError` dentro do próprio `pg.go` |

## Passo 1 — Confirmar qual contrato do domínio será implementado

O contrato vive em `server/domain/core/{module}/interface.go`; o construtor deste
arquivo devolve exatamente ele (Passo 3), então divergência de assinatura quebra
`go build`.

## Passo 2 — Declarar o repositório com as conexões e clientes de que precisa

O adapter não abre conexão própria — recebe a transação e delega para `pg.PG`:

```go
type Repository struct {
    pg *pg.PG
}

type PG struct {
    tx database.Transaction
}
```

## Passo 3 — Expor o construtor que devolve o contrato do domínio

```go
func NewRepository(tx database.Transaction) core.Repository {
    return &Repository{pg: pg.NewPG(tx)}
}

func NewPG(tx database.Transaction) *PG {
    return &PG{tx: tx}
}
```

## Passo 4 — Implementar cada método: montar a consulta parametrizada, executar, mapear, traduzir erro e caso vazio

O adapter repassa 1:1, sem converter modelo (`core.Deployment` é o mesmo tipo do
início ao fim):

```go
func (r *Repository) Create(ctx context.Context, d *core.Deployment) (string, error) {
    return r.pg.Create(ctx, d)
}
```

`pg.go` monta a query com squirrel, extrai o builder de filtro em método privado
reaproveitado por `List`/`Count`, e traduz erro de constraint e ausência:

```go
func (r *PG) deploymentFilterBuilder(filter *core.Filter) squirrel.SelectBuilder { /* ... */ }

func wrapPgConstraintError(err error) error {
    if err == sql.ErrNoRows {
        return oops.Err(oops.ErrDataNotFound)
    }
    // switch por nome de constraint (ex.: ex_sistema_mudanca_chave_jira_unico_se_ativo)
    // retorna mensagem de negócio amigável
    return oops.Err(err)
}
```

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Testes da camada | `go test ./server/infrastructure/...` |
| Formatação e checagem estática | `gofmt -l . && go vet ./...` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | `testify/suite` |
| Dublê do banco | `github.com/DATA-DOG/go-sqlmock` |
| Local do arquivo | `server/infrastructure/postgres/{module}/pg_test.go` |
| Verificação da query | `regexp.QuoteMeta(...)` sobre a string SQL exata gerada pelo squirrel, `.WithArgs(...)`, `suite.mock.ExpectationsWereMet()` no fim |
| Caminhos tristes obrigatórios | erro na execução · erro de constraint mapeado por `wrapPgConstraintError` · `sql.ErrNoRows` |
