---
skill: handler
stack: go-gin-hexagonal
status: completo
origem:
  herdado_de: skills/brisanet-go-backend-standard/references/HTTP_LAYER.md
  repo: Brisanet/holocron-portal-mudancas
  commit: nao-registrado
  arquivos:
    - server/interfaces/http/web/deployment/handler.go
    - server/interfaces/http/web/deployment/router.go
    - server/interfaces/http/web/system/handler.go
  nota: >-
    Extraído do domínio `deployment` (único domínio completo do repositório no
    momento da extração) por uma skill anterior, sem repo/commit exatos
    registrados na contribuição original. Preencher commit + faixas de linha no
    próximo PR que tocar este binding.
mantenedor: time de arquitetura
---

# Binding go-gin-hexagonal — handler

> Instancia o contrato de `../../SKILL.md` em Go com Gin, chamando a `Application`
> da camada de caso de uso. Regra que valha em qualquer stack pertence ao
> `SKILL.md`, não a este arquivo.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Handler autenticado (frontend) | `server/interfaces/http/web/{module}/handler.go` |
| Handler de integração pública (protegido por token) | `server/interfaces/http/webhook/{module}/handler.go` |
| Roteador do módulo | mesmo diretório, `router.go` |
| Mapeador de erro | `<module-path>/server/oops` → `oops.Handling(err, c)` |
| Registro de rota com middleware | `<module-path>/server/utils` → `utils.AddRoute` |

## Passo 1 — Declarar a operação de transporte e a documentação de API que a acompanha

Anotação godoc lida pelo `swag`:

```go
// @Summary Lista deployments
// @Param sistema_id query string false "ID do sistema"
// @Success 200 {array} core.Deployment
// @Router /web/deployments [get]
func (h *Handler) List(c *gin.Context) { /* ... */ }
```

## Passo 2 — Declarar o tipo de entrada e de onde vem cada campo

```go
type ListRequest struct {
    SistemaID  string `form:"sistema_id"`
    DataInicio string `form:"data_inicio"`
    Limit      int    `form:"limit"`
}

type CreateRequest struct {
    Nome string `json:"nome" binding:"required"`
}
```

| Tag | Origem do campo |
| --- | --------------- |
| `form:"campo"` | query string |
| `json:"campo" binding:"required"` | corpo JSON |
| `binding:"omitempty,url"` | opcional, valida formato de URL |

## Passo 3 — Vincular e validar a entrada, saindo pelo mapeador de erro se falhar

```go
if err := c.ShouldBindQuery(&req); err != nil {
    oops.Handling(oops.NewErr("parametros de busca invalidos"), c)
    return
}
```

A conversão de DTO para filtro/input de domínio é um método próprio no mesmo
arquivo (`toFilter()`), escrito à mão — não há lib de mapeamento automático:

```go
func (r *ListRequest) toFilter() (*core.Filter, error) { /* parse manual */ }
```

## Passo 4 — Delegar ao caso de uso e devolver o resultado com o status adequado

```go
func (h *Handler) Create(c *gin.Context) {
    var req CreateRequest
    if err := c.ShouldBindJSON(&req); err != nil {
        oops.Handling(err, c)
        return
    }

    id, err := h.app.Create(c.Request.Context(), &core.CreateInput{Nome: req.Nome})
    if err != nil {
        oops.Handling(err, c)
        return
    }

    c.JSON(http.StatusCreated, gin.H{"id": id})
}
```

`h.app` é a interface `Application` (não a implementação concreta) — é o que
permite mockar no `handler_test.go`.

## Passo 5 — Registrar a rota no roteador do módulo e conferir que ela sobe na aplicação

```go
func Router(r *gin.RouterGroup, connectionPool database.ConnectionsPool) {
    application := app.NewApplication(connectionPool)
    h := NewHandler(application)

    r.GET("", utils.AddRoute(h.List)...)
    r.POST("", utils.AddRoute(h.Create)...)
}
```

Entidade subordinada reusa a `application` da entidade agregada raiz em vez de
montar a própria (`system` reusa `app "github.com/.../application/deployment"`).
Módulo novo entra no agregador do grupo (`v1.Group("web")` ou
`v1.Group("webhooks")`) dentro de `main.go`.

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Regenerar o Swagger | `cd server && swag init` |
| Testes da camada | `go test ./server/interfaces/...` |
| Formatação e checagem estática | `gofmt -l . && go vet ./...` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | `testify/suite` com `gin.SetMode(gin.TestMode)` + `gin.Engine` isolado |
| Local do arquivo | `server/interfaces/http/web/{module}/handler_test.go` |
| Dublê do caso de uso | mock de `app.Application` (a interface) |
| Disparo da requisição | `httptest.NewRecorder()` / `http.NewRequest` |
| Caminhos tristes obrigatórios | vinculação falhando (campo obrigatório ausente) · caso de uso devolvendo erro de negócio · devolvendo erro de infraestrutura |
