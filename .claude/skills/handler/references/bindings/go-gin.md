---
skill: handler
stack: go-gin
status: completo
origem:
  herdado_de: skills/handler/references/handler-pattern.md
  repo: nao-registrado
  commit: nao-registrado
  nota: >-
    Conteúdo contribuído antes desta convenção — código do backend Go da
    Brisanet (Gin em `server/interfaces/http/`), sem repo/commit registrados na
    contribuição original. Preencher no próximo PR que tocar este binding.
mantenedor: time de arquitetura
---

# Binding go-gin — handler

> Instancia o contrato de `../../SKILL.md` em Go com Gin. Regra que valha em
> qualquer stack pertence ao `SKILL.md`, não a este arquivo.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Handlers | `server/interfaces/http/{module}/handler.go` |
| Roteador do módulo | `server/interfaces/http/{module}/router.go` |
| Structs grandes de req/res | `server/interfaces/http/{module}/model.go` (opcional) |
| Mapeador de erro | `<module-path>/server/oops` → `oops.Handling(err, c)` |
| Registro de rota com middleware | `<module-path>/server/utils` → `utils.AddRoute` |

## Passo 1 — Declarar a operação e a documentação de API

Anotação godoc lida pelo `swag`:

```go
// ConsultarCPF godoc
// @Summary     Busca dados do cliente pelo CPF
// @Description Consulta dados cadastrais de um CPF na base do provedor
// @Tags        v1/costumer
// @Param       cpf query string true "CPF do cliente (somente dígitos)"
// @Produce     json
// @Success     200 {object} costumer.ConsultaCPFRes
// @Failure     400 {object} oops.ErrorResponse
// @Failure     500 {object} oops.ErrorResponse
// @Security    BearerAuth
// @Router      /v1/costumer/cpf [get]
func ConsultarCPF(c *gin.Context) {
```

## Passo 2 — Declarar o tipo de entrada e a origem de cada campo

A struct `Req` é declarada **inline dentro da função**:

```go
    type Req struct {
        CPF *string `form:"cpf" binding:"required"`
    }

    var (
        err error
        req Req
    )
```

| Tag | Origem do campo |
| --- | --------------- |
| `form:"campo"` | query string / form data |
| `json:"campo"` | corpo JSON |
| `uri:"campo"` | parâmetro de rota |
| `binding:"required"` | obrigatório |
| `binding:"omitempty"` | opcional |
| `binding:"min=1,max=100"` | faixa numérica |

## Passo 3 — Vincular e validar, saindo pelo mapeador em caso de falha

`ShouldBindQuery` para GET, `ShouldBindJSON` para POST/PUT/PATCH:

```go
    if err = c.ShouldBindQuery(&req); err != nil {
        oops.Handling(err, c)
        return
    }
```

```go
    if err = c.ShouldBindJSON(&req); err != nil {
        oops.Handling(err, c)
        return
    }
```

## Passo 4 — Delegar ao caso de uso e responder

```go
    res, err := costumer.ConsultarCPF(c, req.CPF)
    if err != nil {
        oops.Handling(err, c)
        return
    }

    c.JSON(http.StatusOK, res)
}
```

Criação responde `http.StatusCreated`. O status vem sempre das constantes de
`net/http`.

## Passo 5 — Registrar a rota e conferir que ela sobe

```go
// server/interfaces/http/costumer/router.go
func Router(r *gin.RouterGroup) {
    r.GET("cpf", utils.AddRoute("Consultar CPF", "Consulta dados pelo CPF", ConsultarCPF)...)
    r.GET(":id", utils.AddRoute("Buscar Cliente", "Busca cliente por ID", BuscarCliente)...)
}

func RouterWithID(r *gin.RouterGroup) {
    r.POST("", utils.AddRoute("Criar Contrato", "Cria novo contrato", CriarContrato)...)
    r.PATCH(":id", utils.AddRoute("Atualizar Contrato", "Atualiza contrato", AtualizarContrato)...)
    r.DELETE(":id", utils.AddRoute("Deletar Contrato", "Remove contrato", DeletarContrato)...)
}
```

`utils.AddRoute` é o que aplica os middlewares comuns de auditoria e log.
Módulo novo precisa entrar no `main.go`:

```go
// server/main.go
func setupExternalRouters(r *gin.RouterGroup, connectionPool database.ConnectionsPool) {
    costumer.Router(r.Group("costumer"))
    etiquetapadrao.Router(r.Group("etiqueta-padrao"), connectionPool)
    meumodulo.Router(r.Group("meu-modulo"))
}
```

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Regenerar o Swagger | `cd server && swag init` |
| Testes da camada | `go test ./server/interfaces/...` |
| Formatação e checagem estática | `gofmt -l . && go vet ./...` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | `testify/suite` com `gin.CreateTestContext` |
| Local do arquivo | `server/interfaces/http/{module}/handler_test.go` |
| Dublê do caso de uso | `monkey.Patch` na função de `application/{module}` |
| Caminhos tristes obrigatórios | vinculação falhando (campo obrigatório ausente) · caso de uso devolvendo erro de negócio · devolvendo erro de infra |
