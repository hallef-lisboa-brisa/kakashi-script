---
skill: use-case
stack: go-gin-hexagonal
status: completo
origem:
  herdado_de: skills/brisanet-go-backend-standard/assets/domain-templates.md
  repo: Brisanet/holocron-portal-mudancas
  commit: nao-registrado
  arquivos:
    - server/application/deployment/application.go
  nota: >-
    Extraído do domínio `deployment` (único domínio completo do repositório no
    momento da extração) por uma skill anterior, sem repo/commit exatos
    registrados na contribuição original. Preencher commit + faixas de linha no
    próximo PR que tocar este binding.
mantenedor: time de arquitetura
---

# Binding go-gin-hexagonal — use-case

> Instancia o contrato de `../../SKILL.md` em Go, na camada `application` que
> abre transação e orquestra `domain/service` + `infrastructure/repository`.
> Regra que valha em qualquer stack pertence ao `SKILL.md`, não a este arquivo.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Operação de aplicação (abre transação, chama o serviço) | `server/application/{module}/application.go` |
| DTO de entrada do caso de uso | `server/domain/core/{module}/model.go` (ex.: `RegisterDeploymentInput`) |
| Factories injetáveis (troca por mock em teste) | mesmo arquivo `application.go` |

## Passo 1 — Nomear a operação e definir sua assinatura

```go
type Application interface {
    RegisterDeployment(ctx context.Context, input *core.RegisterDeploymentInput) (string, error)
    GetDeployment(ctx context.Context, id string) (core.Deployment, error)
    ListDeployments(ctx context.Context, filter *core.Filter) ([]core.Deployment, error)
    CountDeployments(ctx context.Context, filter *core.Filter) (int, error)
}
```

## Passo 2 — Declarar o tipo de resposta da aplicação

No exemplo real, a resposta é o próprio tipo de domínio (`core.Deployment`)
quando os campos coincidem com o que a operação expõe — não existe um
`application/{module}/model.go` de resposta próprio para leitura. Um tipo
dedicado só aparece do lado da **entrada** quando ela difere do modelo de
domínio, e mesmo esse fica em `domain/core` (`RegisterDeploymentInput`), não em
um arquivo de modelo da própria `application`.

## Passo 3 — Implementar o fluxo

```go
func (a *applicationImpl) RegisterDeployment(ctx context.Context, input *core.RegisterDeploymentInput) (string, error) {
    tx, err := a.pool.NewTransaction(ctx, false) // false = leitura-escrita
    if err != nil {
        return "", err
    }
    defer tx.Rollback()

    repo := a.repositoryFactory(tx)
    svc := a.serviceFactory(repo)

    id, err := svc.RegisterDeployment(ctx, input)
    if err != nil {
        return "", err
    }

    if err := tx.Commit(); err != nil {
        return "", err
    }
    return id, nil
}

func (a *applicationImpl) GetDeployment(ctx context.Context, id string) (core.Deployment, error) {
    tx, err := a.pool.NewTransaction(ctx, true) // true = somente leitura, sem Commit()
    if err != nil {
        return core.Deployment{}, err
    }
    defer tx.Rollback()

    repo := a.repositoryFactory(tx)
    svc := a.serviceFactory(repo)

    return svc.GetDeployment(ctx, id)
}
```

`ServiceFactory`/`RepositoryFactory` são function types injetados via
`NewApplication`, trocados por mock em `application_test.go` sem tocar banco.

## Passo 4 — Classificar cada erro do fluxo como de negócio ou de infraestrutura

Nesta stack a classificação já vem pronta de quem devolveu o erro: `svc.Xxx` (ver
binding de `domain-service`) e o repositório por trás dele já envolvem com
`oops.Err`/`oops.NewErr` antes de retornar. `application.go` não reclassifica —
só propaga (`return "", err`) ou interrompe em `NewTransaction`/`Commit`, cujo
erro é do driver/pool e chega cru até a borda HTTP decidir.

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Testes da camada | `go test ./server/application/...` |
| Formatação e checagem estática | `gofmt -l . && go vet ./...` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | `testify/suite` |
| Local do arquivo | `server/application/{module}/application_test.go` |
| Dublê da dependência | mock de `database.ConnectionsPool`/`database.Transaction`/`core.Repository`/`core.Service`, sobrescrevendo `serviceFactory`/`repositoryFactory` |
| Caminhos tristes obrigatórios | erro em `NewTransaction` (retorna erro, não chama o serviço) · erro no `service`/`repository` (`Commit()` não é chamado, `Rollback()` via `defer` cobre) |
| Exemplo real | `TestRegisterDeployment_TxError` |
