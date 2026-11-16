---
skill: domain-service
stack: go-gin
status: completo
origem:
  herdado_de: skills/domain-service/references/domain-service-pattern.md
  repo: nao-registrado
  commit: nao-registrado
  nota: >-
    Conteúdo contribuído antes desta convenção — código do backend Go da
    Brisanet (Clean Architecture em `server/`), sem repo/commit registrados na
    contribuição original. Preencher no próximo PR que tocar este binding.
mantenedor: time de arquitetura
---

# Binding go-gin — domain-service

> Instancia o contrato de `../../SKILL.md` em Go com Clean Architecture. Regra que
> valha em qualquer stack pertence ao `SKILL.md`, não a este arquivo.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Serviço de domínio | `server/domain/{module}/service.go` (package `{module}`) |
| Contrato implementado | `server/domain/{module}/interface.go` |

## Passo 1 — Confirmar o contrato e se a regra justifica a camada

Sem regra, o caso de uso chama o repositório direto — este é o formato de "não
criar a camada" nesta stack:

```go
// server/application/costumer/business.go
func ConsultarCPF(ctx *gin.Context, cpf *string) (res *ConsultaCPFRes, err error) {
    repo := repository.NewRepo(nil, nil)
    return repo.ConsultarCPF(cpf) // sem service intermediário
}
```

## Passo 2 — Declarar o serviço com a dependência do contrato como campo

```go
package costumer

// CostumerService implementa ICostumer delegando ao repositório
type CostumerService struct {
    repo ICostumer
}
```

## Passo 3 — Expor o construtor que recebe o contrato e devolve o contrato

```go
// NewCostumerService constrói o serviço injetando a dependência de repositório
func NewCostumerService(repo ICostumer) ICostumer {
    return &CostumerService{
        repo: repo,
    }
}
```

Nome: `New` + `Xxx` + `Service`. O retorno é a interface, não o ponteiro
concreto — é isso que impede quem chama de alcançar o campo interno.

## Passo 4 — Implementar cada método: regra pura primeiro, delegação depois

```go
func (s *CostumerService) BuscarClienteAtivo(id *string) (res *ClienteRes, err error) {
    if id == nil || *id == "" {
        return nil, errors.New("ID inválido")
    }

    dados, err := s.repo.BuscarPorID(id)
    if err != nil {
        return nil, err
    }

    // regra de domínio: cliente inativo não pode ser retornado
    if dados.Ativo != nil && !*dados.Ativo {
        return nil, errors.New("cliente inativo")
    }

    return dados, nil
}
```

Erro de regra pura nasce com `errors.New` — `oops.NewErr`/`oops.Wrap` são da
camada de aplicação, que é quem tem o contexto de requisição.

## Passo 5 — Confirmar que a infraestrutura satisfaz o mesmo contrato

```go
// server/infrastructure/repository/costumer/repository.go
func NewRepo(tx database.Transaction, grpcConn grpc.ClientConnInterface) domain.ICostumer { ... }
```

Serviço e repositório devolvem a mesma interface: o compilador recusa qualquer
assinatura fora do contrato.

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Conferir que o contrato fecha | `go build ./...` |
| Testes da camada | `go test ./server/domain/...` |
| Formatação e checagem estática | `gofmt -l . && go vet ./...` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | `testify/suite` |
| Local do arquivo | `server/domain/{module}/service_test.go` |
| Dublê da dependência | struct de teste que implementa `IXxx` e devolve valores fixos — sem banco, sem HTTP |
| Caminho triste obrigatório | dependência devolvendo erro; e a regra de domínio recusando (ex.: registro inativo) |
