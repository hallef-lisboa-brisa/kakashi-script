---
skill: domain-model
stack: go-gin-hexagonal
status: completo
origem:
  herdado_de: skills/brisanet-go-backend-standard/references/ARCHITECTURE_LAYERS.md
  repo: Brisanet/holocron-portal-mudancas
  commit: nao-registrado
  arquivos:
    - server/domain/core/deployment/interface.go
    - server/domain/core/deployment/model.go
  nota: >-
    Extraído do domínio `deployment` (único domínio completo do repositório no
    momento da extração) por uma skill anterior, sem repo/commit exatos
    registrados na contribuição original. Preencher commit + faixas de linha no
    próximo PR que tocar este binding.
mantenedor: time de arquitetura
---

# Binding go-gin-hexagonal — domain-model

> Instancia o contrato de `../../SKILL.md` em Go com domínio separado em
> `domain/core` (contrato) + `domain/service` (implementação). Regra que valha em
> qualquer stack pertence ao `SKILL.md`, não a este arquivo.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Contrato (`Service`/`Repository`) | `server/domain/core/{module}/interface.go` |
| Entidades + DTOs de input/filtro | `server/domain/core/{module}/model.go` |
| DTO de resposta (só quando o domínio não pode ser exposto direto) | `server/application/{module}/model.go` |

## Passo 1 — Identificar os campos, seus tipos e quais são opcionais

Campo garantido pelo domínio é tipo direto; nulidade real de banco vira ponteiro:

```go
type Deployment struct {
    ID          string     `json:"id" db:"id"`
    SistemaID   string     `json:"sistema_id" db:"sistema_id"`
    NomeSistema string     `json:"nome_sistema" db:"nome_amigavel"` // campo de join
    DataRemocao *time.Time `json:"-" db:"data_remocao"`             // soft delete: pode não existir
}
```

## Passo 2 — Declarar o tipo de domínio no arquivo de modelos da camada

`json` e `db` juntos na mesma struct, sem tipo de infraestrutura separado:

```go
package deployment

type Deployment struct {
    ID              string     `json:"id" db:"id"`
    Nome            string     `json:"nome" db:"nome"`
    Confidencial    bool       `json:"confidencial" db:"confidencial"`
    DataCriacao     time.Time  `json:"data_criacao" db:"data_criacao"`
    DataAtualizacao *time.Time `json:"data_atualizacao,omitempty" db:"data_atualizacao"`
    DataRemocao     *time.Time `json:"-" db:"data_remocao"`
}

type RegisterDeploymentInput struct {
    Nome         string
    Confidencial bool
}

type Filter struct {
    Nome   *string
    Limit  int
    Offset int
}
```

## Passo 3 — Declarar ou atualizar o contrato

```go
type Service interface {
    RegisterDeployment(ctx context.Context, input *RegisterDeploymentInput) (string, error)
    GetDeployment(ctx context.Context, id string) (Deployment, error)
    ListDeployments(ctx context.Context, filter *Filter) ([]Deployment, error)
    CountDeployments(ctx context.Context, filter *Filter) (int, error)
}

type Repository interface {
    Create(ctx context.Context, deployment *Deployment) (string, error)
    GetByID(ctx context.Context, id string) (Deployment, error)
    List(ctx context.Context, filter *Filter) ([]Deployment, error)
    Count(ctx context.Context, filter *Filter) (int, error)
    Update(ctx context.Context, deployment *Deployment) error
}
```

## Passo 4 — Conferir que o serviço de domínio e o repositório satisfazem esse contrato

O tipo de retorno do construtor é o contrato, não o ponteiro concreto — divergência
de assinatura quebra `go build`:

```go
// server/domain/service/deployment/service.go
func NewService(repo core.Repository) core.Service { return &Service{repo: repo} }

// server/infrastructure/repository/deployment/repository.go
func NewRepository(tx database.Transaction) deployment.Repository {
    return &Repository{pg: pg.NewPG(tx)}
}
```

## Passo 5 — Conferir que nenhum campo interno vazou para o tipo de resposta da aplicação

No exemplo real, `List`/`Get` devolvem o tipo de domínio direto na resposta HTTP
quando os campos coincidem (`@Success 200 {array} core.Deployment` — ver binding
de `handler`). Quando um campo precisa ficar de fora da resposta em certas
condições (ex.: dado confidencial), a regra mascara o campo dentro de
`domain/service` antes do retorno — não existe um segundo tipo "de resposta" só
para omitir esse campo:

```go
func maskConfidential(d *core.Deployment) {
    if d.Confidencial {
        d.Titulo = nil
        d.Descricao = nil
    }
}
```

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Conferir que o contrato fecha | `go build ./...` |
| Testes da camada | `go test ./server/domain/core/...` |
| Formatação e checagem estática | `gofmt -l . && go vet ./...` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | `testify/suite` |
| Local do arquivo | ao lado do código, `model_test.go` |
| Struct de dados / interface | sem teste próprio — não tem comportamento a exercitar |
| Conformidade com o contrato | verificada pelo compilador (Passo 4), não por teste |

O caminho triste desta camada aparece no teste de quem consome o tipo
(`domain/service`, `interfaces/http`): campo ponteiro `nil` (ex.: `DataRemocao`)
precisa ser exercitado lá.
