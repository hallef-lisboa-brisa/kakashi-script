---
skill: domain-model
stack: go-gin
status: completo
origem:
  herdado_de: skills/domain-model/references/domain-model-pattern.md
  repo: nao-registrado
  commit: nao-registrado
  nota: >-
    Conteúdo contribuído antes desta convenção — código do backend Go da
    Brisanet (Clean Architecture em `server/`), sem repo/commit registrados na
    contribuição original. Preencher no próximo PR que tocar este binding.
mantenedor: time de arquitetura
---

# Binding go-gin — domain-model

> Instancia o contrato de `../../SKILL.md` em Go com Clean Architecture. Regra que
> valha em qualquer stack pertence ao `SKILL.md`, não a este arquivo.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Structs de domínio | `server/domain/{module}/model.go` |
| Contrato (interface) | `server/domain/{module}/interface.go` |
| Serviço de domínio | `server/domain/{module}/service.go` |
| DTO de resposta | `server/application/{module}/model.go` |

Base `server/` é a convenção deste binding; projetos que usam `internal/` ou
`pkg/` ajustam o prefixo.

## Passo 1 — Identificar os campos, seus tipos e quais são opcionais

Opcionalidade em Go se expressa com ponteiro; valor garantido pelo domínio é
tipo direto.

```go
type Cliente struct {
    ID       *string `json:"id"`        // do banco: pode voltar nulo
    Nome     *string `json:"nome"`      // opcional
    Telefone *string `json:"telefone"`  // opcional
}

type Requisicao struct {
    CPF string // garantido pelo domínio, validado antes de chegar aqui
}
```

## Passo 2 — Declarar o tipo de domínio no arquivo de modelos da camada

```go
package costumer

// Resposta é o payload bruto vindo da API externa
type Resposta struct {
    DadosCadastrais *DadosCadastrais `json:"dadosCadastrais"`
}

type DadosCadastrais struct {
    CPF        *string `json:"cpf"`
    Nome       *string `json:"nome"`
    Nascimento *string `json:"nascimento"`
}
```

| Elemento | Convenção | Exemplo |
| -------- | --------- | ------- |
| Package | minúsculo, sem separador, singular | `costumer`, `etiquetapadrao` |
| Struct | PascalCase | `DadosCadastrais` |
| Interface | `I` + PascalCase | `ICostumer`, `IEtiqueta` |
| Campo opcional | ponteiro | `*string`, `*int64`, `*bool` |
| Tag JSON | só quando o tipo é serializado direto | `json:"campo_snake"` |

## Passo 3 — Declarar ou atualizar o contrato

```go
package costumer

// ICostumer define o contrato que o repositório deve implementar
type ICostumer interface {
    ConsultarCPF(cpf *string) (res *ConsultaCPFRes, err error)
    BuscarPorID(id *string) (res *DadosCadastrais, err error)
}
```

## Passo 4 — Conferir que serviço de domínio e repositório satisfazem o contrato

Em Go a conformidade é verificada em tempo de compilação pelo **tipo de retorno
do construtor**: tanto o serviço quanto o repositório devolvem a interface de
domínio, então uma assinatura fora do contrato quebra o build.

```go
// server/domain/costumer/service.go
func NewCostumerService(repo ICostumer) ICostumer { ... }

// server/infrastructure/repository/costumer/repository.go
func NewRepo(tx database.Transaction, grpcConn grpc.ClientConnInterface) domain.ICostumer { ... }
```

## Passo 5 — Conferir que nenhum campo interno vazou para o tipo de resposta

```go
// server/domain/costumer/model.go — entidade do domínio
type CostumerData struct {
    ID         *string
    CPF        *string
    Nome       *string
    Nascimento *string
    Ativo      *bool
}

// server/application/costumer/model.go — DTO de resposta HTTP
type ConsultaCPFRes struct {
    CPF        *string `json:"cpf"`
    Nome       *string `json:"nome"`
    Nascimento *string `json:"nascimento"`
    // "Ativo" é interno: fica fora da resposta
}
```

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
| Local do arquivo | ao lado do código, `model_test.go` |
| Struct de dados | sem teste próprio — não tem comportamento a exercitar |
| Conformidade com o contrato | verificada pelo compilador (Passo 4), não por teste |

O caminho triste desta camada aparece no teste de quem consome o tipo: campo
ponteiro `nil` precisa ser exercitado lá.
