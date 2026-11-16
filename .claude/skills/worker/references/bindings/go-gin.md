---
skill: worker
stack: go-gin
status: completo
origem:
  herdado_de: skills/worker/references/worker-pattern.md
  repo: nao-registrado
  commit: nao-registrado
  nota: >-
    Conteúdo contribuído antes desta convenção — código do backend Go da
    Brisanet (workers em `cmd/` com agendador Outis), sem repo/commit registrados
    na contribuição original. Preencher no próximo PR que tocar este binding.
mantenedor: time de arquitetura
---

# Binding go-gin — worker

> Instancia o contrato de `../../SKILL.md` em Go com `cmd/` + agendador Outis.
> Regra que valha em qualquer stack pertence ao `SKILL.md`, não a este arquivo.

## Caminhos

| Artefato | Caminho |
| -------- | ------- |
| Unidade de execução | `cmd/{script_name}/` (módulo Go independente) |
| Ponto de entrada | `cmd/{script_name}/main.go` |
| Processamento | `cmd/{script_name}/process.go` |
| Módulo | `cmd/{script_name}/go.mod`, `go.sum` |
| Imagem | `dockerfiles/Dockerfile.scripts` (via `--build-arg SCRIPT_NAME=`) |
| Orquestração | `docker-compose.scripts.yml` |

## Passo 1 — Criar a unidade de execução isolada do servidor

Cada worker é um **módulo Go independente** — é o `go.mod` próprio que garante que
ele não alcance `server/`:

```bash
mkdir -p cmd/nome-do-script && cd cmd/nome-do-script
go mod init <module-path>/cmd/nome-do-script
```

```
module <module-path>/cmd/nome-do-script

go 1.20

require (
    github.com/Masterminds/squirrel v1.5.4
    github.com/jackc/pgx/v5 v5.5.0
    go.uber.org/zap v1.26.0
)
```

## Passo 2 — Carregar a configuração do ambiente, falhando cedo

Mesmo JSON do servidor, apontado por `<APP>_CONFIG` (a convenção do projeto —
ex.: `APP_CONFIG`):

```go
type Config struct {
    Databases []DatabaseConfig `json:"databases"`
}

type DatabaseConfig struct {
    Nick     string `json:"nick"`
    Host     string `json:"host"`
    Port     int    `json:"port"`
    User     string `json:"user"`
    Password string `json:"password"`
    DBName   string `json:"dbname"`
}

configPath := os.Getenv("<APP>_CONFIG")
if configPath == "" {
    panic("<APP>_CONFIG não definido")
}

configData, err := os.ReadFile(configPath)
if err != nil {
    panic(fmt.Sprintf("Erro ao ler config: %v", err))
}

var cfg Config
if err = json.Unmarshal(configData, &cfg); err != nil {
    panic(fmt.Sprintf("Erro ao parsear config: %v", err))
}
```

`panic` aqui é o "falhar cedo": sem config não há execução possível.

## Passo 3 — Inicializar dependências e garantir a liberação

```go
logger, _ := zap.NewProduction()
defer logger.Sync()

dbURL := buildDatabaseURL(cfg, "postgres") // nick do banco na config
pool, err := pgxpool.New(context.Background(), dbURL)
if err != nil {
    logger.Fatal("Erro ao conectar banco", zap.Error(err))
}
defer pool.Close()

logger.Info("Worker iniciado", zap.String("script", "nome-do-script"))
```

```go
func buildDatabaseURL(cfg Config, nick string) string {
    for _, db := range cfg.Databases {
        if db.Nick == nick {
            return fmt.Sprintf("postgres://%s:%s@%s:%d/%s",
                db.User, db.Password, db.Host, db.Port, db.DBName)
        }
    }
    panic("Banco '" + nick + "' não encontrado na config")
}
```

## Passo 4 — Registrar o agendamento e a função de processamento

```go
// agendador Outis
scheduler.Run(time.Minute*5, func() {
    if err := processar(pool, logger); err != nil {
        logger.Error("Erro no processamento", zap.Error(err))
    }
})
```

## Passo 5 — Processar o lote com isolamento por item e contagem final

```go
func processar(db *pgxpool.Pool, logger *zap.Logger) error {
    sql, args, err := sq.StatementBuilder.
        PlaceholderFormat(sq.Dollar).
        Select("id", "campo").
        From("tabela").
        Where(sq.Eq{"processado": false}).
        ToSql()
    if err != nil {
        return fmt.Errorf("erro ao construir query: %w", err)
    }

    rows, err := db.Query(context.Background(), sql, args...)
    if err != nil {
        return fmt.Errorf("erro ao executar query: %w", err)
    }
    defer rows.Close()

    var processados int
    for rows.Next() {
        var id, campo string
        if err = rows.Scan(&id, &campo); err != nil {
            logger.Error("Erro ao escanear linha", zap.Error(err))
            continue
        }

        if err = processarItem(db, id, campo); err != nil {
            logger.Error("Erro ao processar item",
                zap.String("id", id),
                zap.Error(err),
            )
            continue
        }

        processados++
    }

    logger.Info("Processamento concluído", zap.Int("processados", processados))
    return nil
}
```

`continue` após o log é o isolamento por item; `zap.String("id", id)` é o que
permite achar o registro problemático depois.

## Passo 6 — Empacotar e registrar na orquestração

```dockerfile
# dockerfiles/Dockerfile.scripts — já existente, parametrizado por SCRIPT_NAME
FROM golang:1.20-alpine AS builder

ARG SCRIPT_NAME
WORKDIR /app/cmd/${SCRIPT_NAME}

COPY cmd/${SCRIPT_NAME}/go.mod cmd/${SCRIPT_NAME}/go.sum ./
RUN go mod download

COPY cmd/${SCRIPT_NAME}/ ./
RUN go build -o script .

FROM alpine:latest
COPY --from=builder /app/cmd/${SCRIPT_NAME}/script /script
CMD ["/script"]
```

```yaml
# docker-compose.scripts.yml
services:
  nome-do-script:
    build:
      context: .
      dockerfile: dockerfiles/Dockerfile.scripts
      args:
        SCRIPT_NAME: nome-do-script
    environment:
      <APP>_CONFIG: /config/config.json
    volumes:
      - ./config/dev:/config
```

## Comandos

| Para quê | Comando |
| -------- | ------- |
| Build local | `cd cmd/{script_name} && go build -o script .` |
| Testes (com monkey patching) | `go test ./... -gcflags=-l` |
| Imagem | `docker build -f dockerfiles/Dockerfile.scripts --build-arg SCRIPT_NAME={script_name} .` |

## Testes

| Item | Nesta stack |
| ---- | ----------- |
| Framework | `testify` + `bou.ke/monkey` (exige `-gcflags=-l`) |
| Local do arquivo | `cmd/{script_name}/process_test.go` |
| Dublê do banco | `go-sqlmock` ou `monkey.Patch` na função de acesso |
| Caminhos tristes obrigatórios | `Scan` falhando no meio do lote (lote continua, contagem menor) · `processarItem` falhando para um id · query falhando (erro propagado ao agendador) |

```go
package main

import (
    "testing"

    "bou.ke/monkey"
    "github.com/stretchr/testify/assert"
)

func TestProcessarItem(t *testing.T) {
    t.Run("sucesso", func(t *testing.T) {
        // setup + assert
    })

    t.Run("erro ao atualizar", func(t *testing.T) {
        // setup com monkey patch + assert error
    })
}
```
