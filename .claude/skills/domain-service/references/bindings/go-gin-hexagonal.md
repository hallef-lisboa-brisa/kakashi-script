---
skill: domain-service
stack: go-gin-hexagonal
status: completo
origem:
  herdado_de: skills/brisanet-go-backend-standard/references/ARCHITECTURE_LAYERS.md
  repo: Brisanet/holocron-portal-mudancas
  commit: nao-registrado
  arquivos:
    - server/domain/service/deployment/service.go
  nota: >-
    Extraído do domínio `deployment` (único domínio completo do repositório no
    momento da extração) por uma skill anterior, sem repo/commit exatos
    registrados na contribuição original. Preencher commit + faixas de linha no
    próximo PR que tocar este binding.
mantenedor: time de arquitetura
---

# Binding go-gin-hexagonal — domain-service

> Instancia o contrato de `../../SKILL.md` em Go, na camada `domain/service`.
> Regra que valha em qualquer stack pertence ao `SKILL.md`, não a este arquivo.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Serviço de domínio | `server/domain/service/{module}/service.go` (package `{module}`) |
| Contrato implementado | `server/domain/core/{module}/interface.go` |

## Passo 1 — Confirmar que o contrato do domínio já existe e que a regra a implementar justifica a camada

Nesta stack `domain/service` existe para todo domínio (é quem implementa
`core.Service`), mesmo quando um método específico não tem regra própria e só
delega — o wrapping de erro por si só (Passo 4) já é a contrapartida mínima:

```go
func (s *Service) List(ctx context.Context, filter *core.Filter) ([]core.Deployment, error) {
    items, err := s.repo.List(ctx, filter)
    if err != nil {
        return nil, oops.Err(err)
    }
    return items, nil
}
```

## Passo 2 — Declarar o serviço com a dependência do contrato como campo

```go
type Service struct {
    repo core.Repository
}
```

## Passo 3 — Expor o construtor que recebe o contrato e devolve o contrato

```go
func NewService(repo core.Repository) core.Service {
    return &Service{repo: repo}
}
```

## Passo 4 — Implementar cada método: regra pura primeiro, delegação depois

Regra pura real (mascaramento condicional), aplicada antes do retorno:

```go
func (s *Service) GetDeployment(ctx context.Context, id string) (core.Deployment, error) {
    d, err := s.repo.GetByID(ctx, id)
    if err != nil {
        return core.Deployment{}, oops.Err(err)
    }
    maskConfidential(&d)
    return d, nil
}

func maskConfidential(d *core.Deployment) {
    if d.Confidencial {
        d.Titulo = nil
        d.Descricao = nil
    }
}
```

Método sem regra própria segue o formato do Passo 1 — só `oops.Err(err)` sobre o
retorno do repositório.

## Passo 5 — Confirmar que a implementação de infraestrutura satisfaz o mesmo contrato

```go
func NewRepository(tx database.Transaction) deployment.Repository {
    return &Repository{pg: pg.NewPG(tx)}
}
```

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Conferir que o contrato fecha | `go build ./...` |
| Testes da camada | `go test ./server/domain/service/...` |
| Formatação e checagem estática | `gofmt -l . && go vet ./...` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | `testify/suite` |
| Local do arquivo | `server/domain/service/{module}/service_test.go` |
| Dublê da dependência | mock de `core.Repository` gerado por mockery (`{module}mocks.Repository`) |
| Caminho triste obrigatório | repositório devolvendo erro (propagado com `oops.Err`) |
| Exemplo real | `TestGetDeployment_Confidencial`, `TestListDeployments_Confidencial` — cobrem a regra de mascaramento |
