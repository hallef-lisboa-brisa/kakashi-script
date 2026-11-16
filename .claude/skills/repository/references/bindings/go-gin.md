---
skill: repository
stack: go-gin
status: completo
origem:
  herdado_de: skills/repository/references/repository-pattern.md
  repo: nao-registrado
  commit: nao-registrado
  nota: >-
    Conteúdo contribuído antes desta convenção — código do backend Go da
    Brisanet (pgx + squirrel em `server/infrastructure/`), sem repo/commit
    registrados na contribuição original. Preencher no próximo PR que tocar este
    binding.
mantenedor: time de arquitetura
---

# Binding go-gin — repository

> Instancia o contrato de `../../SKILL.md` em Go com pgx + squirrel. Regra que
> valha em qualquer stack pertence ao `SKILL.md`, não a este arquivo.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Repositório de banco | `server/infrastructure/repository/{module}/repository.go` |
| Chamadas HTTP por integração | `server/infrastructure/http/{service}/api/*.go` |
| Structs da API externa | `server/infrastructure/http/{service}/model.go` |
| Helpers esperados | `<module-path>/server/oops`, `.../server/database` (tipo `Transaction`), `.../server/utils/httpkit` |

## Passo 1 — Confirmar o contrato do domínio a implementar

O contrato vive em `server/domain/{module}/interface.go`; o construtor deste
arquivo devolve exatamente ele (Passo 3), então o compilador acusa divergência.

## Passo 2 — Declarar o repositório com suas conexões e clientes

```go
type EtiquetaRepo struct {
    dbRead  *pgxpool.Pool
    dbWrite *pgxpool.Pool
    Tx      database.Transaction
}

// integração externa
type CostumerRepo struct {
    Tx         database.Transaction
    HttpClient httpkit.HTTPClient
}
```

`dbRead` para `SELECT`; `dbWrite` (ou `Tx`) para `INSERT`/`UPDATE`/`DELETE`.

## Passo 3 — Expor o construtor que devolve o contrato do domínio

```go
func NewRepo(dbRead, dbWrite *pgxpool.Pool) domain.IEtiqueta {
    return &EtiquetaRepo{dbRead: dbRead, dbWrite: dbWrite}
}

func NewRepo(tx database.Transaction, grpcConn grpc.ClientConnInterface) domain.ICostumer {
    return &CostumerRepo{
        Tx:         tx,
        HttpClient: httpkit.NewHTTPClient(config.GetConfig().Integracoes.Asssertiva.BaseURL),
    }
}
```

O endereço do serviço externo sai de `config.GetConfig()`.

## Passo 4 — Implementar cada método

Banco — squirrel monta a consulta, `PlaceholderFormat(sq.Dollar)` é obrigatório
com pgx:

```go
func (r *EtiquetaRepo) BuscarPorID(id *string) (res *domain.Etiqueta, err error) {
    const msg = "Erro ao buscar etiqueta"

    sql, args, err := sq.StatementBuilder.
        PlaceholderFormat(sq.Dollar).
        Select("id", "nome", "descricao", "ativo").
        From("etiqueta_padrao").
        Where(sq.Eq{"id": id}).
        ToSql()
    if err != nil {
        return nil, oops.Wrap(err, msg)
    }

    row := r.dbRead.QueryRow(context.Background(), sql, args...)

    res = &domain.Etiqueta{}
    if err = row.Scan(&res.ID, &res.Nome, &res.Descricao, &res.Ativo); err != nil {
        if err.Error() == "no rows in result set" {
            return nil, nil // não encontrado, sem erro
        }
        return nil, oops.Wrap(err, msg)
    }

    return res, nil
}
```

Múltiplas linhas — `defer rows.Close()` no mesmo escopo, filtro opcional pelo
builder:

```go
builder := sq.StatementBuilder.PlaceholderFormat(sq.Dollar).
    Select("id", "nome", "descricao", "ativo").From("etiqueta_padrao")

if filtro != nil && filtro.Nome != nil {
    builder = builder.Where(sq.ILike{"nome": "%" + *filtro.Nome + "%"})
}

sql, args, err := builder.ToSql()
if err != nil {
    return nil, oops.Wrap(err, msg)
}

rows, err := r.dbRead.Query(context.Background(), sql, args...)
if err != nil {
    return nil, oops.Wrap(err, msg)
}
defer rows.Close()

for rows.Next() {
    var item domain.Etiqueta
    if err = rows.Scan(&item.ID, &item.Nome, &item.Descricao, &item.Ativo); err != nil {
        return nil, oops.Wrap(err, msg)
    }
    res = append(res, item)
}
```

Integração externa — delega para `infrastructure/http/{service}/api`:

```go
func (r *CostumerRepo) ConsultarCPF(cpf *string) (res *domain.ConsultaCPFRes, err error) {
    if err = r.validateHttpClient(); err != nil {
        return res, err
    }
    return api.ConsultarCPF(r.HttpClient, cpf)
}

func (r *CostumerRepo) validateHttpClient() (err error) {
    if r.HttpClient == nil {
        return errors.New("HTTP Client was not initialized")
    }
    return
}
```

Referência rápida do squirrel:

```go
sq.Select("t.id", "s.descricao").From("tabela t").
    Join("subtabela s ON s.tabela_id = t.id").
    Where(sq.And{sq.Eq{"t.ativo": true}, sq.NotEq{"t.id": nil}}).ToSql()

sq.Insert("tabela").Columns("nome", "descricao").Values(nome, descricao).
    Suffix("RETURNING id").ToSql()

sq.Update("tabela").Set("nome", novoNome).Set("updated_at", "NOW()").
    Where(sq.Eq{"id": id}).ToSql()

sq.Delete("tabela").Where(sq.Eq{"id": id}).ToSql()
```

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Testes da camada | `go test ./server/infrastructure/...` |
| Testes com monkey patching | `go test ./... -gcflags=-l` |
| Formatação e checagem estática | `gofmt -l . && go vet ./...` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | `testify/suite` |
| Dublê do banco | `go-sqlmock` — casa o SQL gerado pelo squirrel e devolve linhas fixas |
| Dublê do HTTP | mock de `httpkit.HTTPClient` |
| Local do arquivo | `server/infrastructure/repository/{module}/repository_test.go` |
| Caminhos tristes obrigatórios | erro na montagem da consulta · erro na execução · `no rows in result set` · erro no `Scan` |
