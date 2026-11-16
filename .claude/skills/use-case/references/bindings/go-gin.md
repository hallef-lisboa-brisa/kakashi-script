---
skill: use-case
stack: go-gin
status: completo
origem:
  herdado_de: skills/use-case/references/use-case-pattern.md
  repo: nao-registrado
  commit: nao-registrado
  nota: >-
    Conteúdo contribuído antes desta convenção — código do backend Go da
    Brisanet (Clean Architecture em `server/`), sem repo/commit registrados na
    contribuição original. Preencher no próximo PR que tocar este binding.
mantenedor: time de arquitetura
---

# Binding go-gin — use-case

> Instancia o contrato de `../../SKILL.md` em Go com Gin + Clean Architecture.
> Regra que valha em qualquer stack pertence ao `SKILL.md`, não a este arquivo.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Funções de caso de uso | `server/application/{module}/business.go` |
| DTOs de resposta | `server/application/{module}/model.go` |
| Helper de erro | `<module-path>/server/oops` (`NewErr` negócio, `Wrap` infra) |
| Validadores comuns | `<module-path>/server/utils` |

`<module-path>` é o caminho do módulo no `go.mod` do projeto.

## Passo 1 — Nomear a operação e definir a assinatura

```go
func ConsultarCPF(ctx *gin.Context, cpf *string) (res *ConsultaCPFRes, err error)
```

O `*gin.Context` entra como portador do contexto de requisição e do pool de
conexões (middleware `SetupConnectionsPool`) — **não** para responder.

| Padrão | Exemplos |
| ------ | -------- |
| `VerbRecurso` | `ConsultarCPF`, `BuscarCliente`, `ListarContratos` |
| `CriarXxx` | `CriarContrato`, `CriarEtiqueta` |
| `AtualizarXxx` | `AtualizarStatus`, `AtualizarEndereco` |
| `DeletarXxx` | `DeletarRegistro` |
| `ValidarXxx` | `ValidarAssinatura` |

Acesso ao pool quando necessário:

```go
dbRead := ctx.Value("dbRead").(*pgxpool.Pool)
dbWrite := ctx.Value("dbWrite").(*pgxpool.Pool)
```

## Passo 2 — Declarar o tipo de resposta da aplicação

```go
package costumer

// ConsultaCPFRes é o DTO de resposta do endpoint de consulta de CPF
type ConsultaCPFRes struct {
    CPF        *string `json:"cpf"`
    Nome       *string `json:"nome"`
    Nascimento *string `json:"nascimento"`
}

type ListarClientesRes struct {
    Clientes []ClienteItem `json:"clientes"`
    Total    int           `json:"total"`
}
```

## Passo 3 — Implementar o fluxo

```go
package costumer

import (
    repository "<module-path>/server/infrastructure/repository/costumer"
    "<module-path>/server/oops"
    "<module-path>/server/utils"
    "github.com/gin-gonic/gin"
)

func ConsultarCPF(ctx *gin.Context, cpf *string) (res *ConsultaCPFRes, err error) {
    const msg = "Erro ao consultar CPF"

    var (
        repo         = repository.NewRepo(nil, nil)
        valido       bool
        nomeAjeitado string
    )

    // 1. validação de entrada
    if valido = utils.ValidarCPF(*cpf); !valido {
        return res, oops.NewErr("CPF inválido")
    }

    // 2. repositório
    dados, err := repo.ConsultarCPF(cpf)
    if err != nil {
        return res, oops.Wrap(err, msg)
    }

    // 3. ausência
    if dados == nil || dados.Resposta == nil || dados.Resposta.DadosCadastrais == nil {
        return res, oops.NewErr("CPF não encontrado")
    }

    // 4. transformação
    nomeAjeitado = utils.AjeitarNomeTodoEmCaixaAlta(*dados.Resposta.DadosCadastrais.Nome)

    // 5. resposta
    res = &ConsultaCPFRes{
        CPF:        dados.Resposta.DadosCadastrais.CPF,
        Nome:       &nomeAjeitado,
        Nascimento: dados.Resposta.DadosCadastrais.Nascimento,
    }

    return
}
```

## Passo 4 — Classificar cada erro do fluxo

```go
// negócio/validação — sem contexto adicional
return res, oops.NewErr("CPF inválido")
return res, oops.NewErr("Registro não encontrado")

// infraestrutura — com contexto, declarado uma vez em `const msg`
const msg = "Erro ao consultar CPF"
return res, oops.Wrap(err, msg)
```

`oops.NewErr` marca erro de negócio e `oops.Wrap` marca erro de infra — é dessa
diferença que o `oops.Handling` do handler tira o status HTTP.

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Testes da camada | `go test ./server/application/...` |
| Testes com monkey patching | `go test ./... -gcflags=-l` |
| Formatação e checagem estática | `gofmt -l . && go vet ./...` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | `testify/suite` (+ `bou.ke/monkey` para função externa) |
| Local do arquivo | `server/application/{module}/business_test.go` |
| Dublê do repositório | struct que implementa `domain.IXxx`; `monkey.Patch` quando a dependência é função de pacote |
| Caminhos tristes obrigatórios | entrada inválida · repositório com erro · retorno nulo/não encontrado |
