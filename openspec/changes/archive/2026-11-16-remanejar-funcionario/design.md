# Design

## Context

A fundação já entrega:
- **`Env` validado:** injetável via `@Inject(ENV)`, com o token em `src/config/env.token.ts`.
- **`RitmoService.executar(tarefa)`:** fila serial com `RITMO_MS` entre inícios, em `src/shared/ritmo/`.
- **`RemanejamentoWorkerModule`:** importa `AppConfigModule` e `RitmoModule`, e o `main.ts` só valida a config.

As specs desta change (`remanejamento-funcionario`, `snapshot-lotacao`) definem
o comportamento. A arquitetura-alvo está na Techspec global (§3 a §6.5), e os
caminhos seguem o binding `node-nestjs` das skills de camada:
`src/{module}/entities|contracts|services|use-cases|repositories|dto`.

## Goals / Non-Goals

**Goals:**
- `RemanejarFuncionarioUseCase.executar(userId, destino)` completo e testado, que nunca lança por falha do funcionário.
- Regra de ordem e de pulo (destino já atribuído) numa função pura.
- Único ponto de I/O HTTP (`HttpGerenciaRepository`) e de disco (`ArquivoSnapshotRepository`), ambos atrás de contratos abstratos.
- Garantia testada de que nenhuma credencial vaza em erro, log ou snapshot.

**Non-Goals:**
- Laço sobre `USER_IDS`, relatório, exit code 2 e chamada do caso de uso pelo `main.ts` (change `executar-lote-e-relatorio`).
- Teste contra a API real (Fase 4, homologação).
- Retry, rollback e dry-run (fora de escopo no PRD).

## Decisions

### D1. Estrutura do módulo `remanejamento`

```
src/remanejamento/
├── remanejamento.module.ts
├── entities/      lotacao.entity.ts · destino.entity.ts · passo-remanejamento.enum.ts
│                  passo-planejado.entity.ts · resultado-funcionario.entity.ts
├── contracts/     gerencia.repository.ts · snapshot.repository.ts   (abstract class)
├── errors/        falha-passo.error.ts · erro-gerencia.error.ts
├── services/      planejar-remanejamento.domain-service.ts
├── use-cases/     remanejar-funcionario.use-case.ts
├── dto/           funcionario-gerencia-response.dto.ts            (schema Zod)
└── repositories/  http-gerencia.repository.ts · arquivo-snapshot.repository.ts
                   sanitizar-erro.ts
src/shared/execucao/  execucao.ts (token EXECUCAO + tipo ContextoExecucao) · execucao.module.ts
```

Os contratos são `abstract class`, que servem de token de DI no Nest. O
`RemanejamentoModule` liga cada um à implementação com `{ provide:
GerenciaRepository, useClass: HttpGerenciaRepository }`. O
`RemanejamentoWorkerModule` importa `RemanejamentoModule` e `ExecucaoModule`
para que o DI já resolva o grafo completo, mas o `main.ts` não o chama ainda.

### D2. Tipos de domínio
- `Lotacao { departamentoId: number; setoresIds: number[]; gruposIds: number[] }`.
- `Destino { departamentoId; setorId; grupoId }`, montado pelo chamador a partir de `COD_*`. O caso de uso não lê `Env` para o destino, o que o mantém testável e pronto para destinos por lote no futuro.
- `PassoRemanejamento`: `CONSULTA | SNAPSHOT | REMOVER_GRUPO | REMOVER_SETOR | TROCAR_DEPARTAMENTO | INCLUIR_SETOR | INCLUIR_GRUPO`.
- `PassoPlanejado { passo; alvoId: number }`. O `alvoId` é o grupo, o setor ou o departamento.
- `ResultadoFuncionario { userId; status: 'REMANEJADO' | 'FALHA'; passoFalha: PassoRemanejamento | null; alvoId: number | null; statusHttp: number | null; erro: string | null }`.

### D3. Planejamento puro (`PlanejarRemanejamentoDomainService`)
`planejar(lotacao, destino): PassoPlanejado[]`, sem I/O:
1. `REMOVER_GRUPO` para cada grupo atual ≠ `destino.grupoId`, na ordem da resposta;
2. `REMOVER_SETOR` para cada setor atual ≠ `destino.setorId`, na ordem da resposta;
3. `TROCAR_DEPARTAMENTO` sempre;
4. `INCLUIR_SETOR` só se `destino.setorId` não está nos setores atuais;
5. `INCLUIR_GRUPO` só se `destino.grupoId` não está nos grupos atuais.

IDs duplicados na resposta da API são deduplicados antes de planejar, para não
gerar DELETE repetido.
- *Alternativa descartada:* decidir os pulos dentro do caso de uso, com o I/O misturado. Tirar a regra para cá deixa todos os cenários de ordem testáveis sem mock.

### D4. Caso de uso (`RemanejarFuncionarioUseCase`)
`executar(userId, destino): Promise<ResultadoFuncionario>`:
1. `gerencia.buscarLotacao(userId)` → erro vira `FALHA/CONSULTA`;
2. `snapshot.registrar(userId, lotacao)` → erro vira `FALHA/SNAPSHOT`;
3. `planejar` → para cada passo, chama o método correspondente do contrato. No primeiro erro, devolve `FALHA` com o passo e o alvo;
4. sucesso → `REMANEJADO`.

Erros de I/O chegam como `ErroGerencia` (D5) ou `Error` de disco. O caso de uso
monta o resultado com `statusHttp` e a mensagem já sanitizada e registra
**uma** linha `Logger.error`: `user <id> · <PASSO> alvo <id> · HTTP <status> · <mensagem>`.
Ele nunca relança: qualquer exceção inesperada vira `FALHA` no passo em curso.

### D5. Cliente HTTP (`HttpGerenciaRepository`, `@nestjs/axios`)
- `HttpModule.register({})` no `RemanejamentoModule`. Cada chamada usa `firstValueFrom(httpService.request({...}))` **dentro de** `ritmo.executar(() => …)`.
- Config por requisição: `baseURL: DOMINIO_URL`, `url: '/remoto/gerencia/admin/...'`, `method`, `data`, `timeout: HTTP_TIMEOUT_MS`, `headers: { Accept: '*/*', 'Content-Type': 'application/json; charset=UTF-8', Cookie: 'NovoRevan=' + TOKEN_ACESSO, 'X-Auth-Brisanet': X_AUTH_BRISANET }`, `maxRedirects: 0`.
- O GET valida a resposta com o schema Zod de `dto/funcionario-gerencia-response.dto.ts` (`departamento_id: int`, `setores: {setor_id:int}[]`, `grupos: {grupo_id:int}[]`, com campos extras permitidos). Forma inválida vira `ErroGerencia` com a mensagem "resposta inesperada da API" e sem eco do corpo.
- **Erros:** todo erro do axios é capturado **dentro** do repositório e convertido para `ErroGerencia { metodo, caminho, statusHttp?, mensagem }` (classe própria, sem `cause`). O `AxiosError` **não** é propagado nem logado, porque ele carrega `config.headers` (cookie e header de autenticação). `mensagem` = `sanitizarErro(...)`: `statusText` ou `code` (`ECONNABORTED`, `ECONNREFUSED`…) + corpo da resposta serializado. Os valores de `TOKEN_ACESSO` e `X_AUTH_BRISANET` são trocados por `***` e o texto é truncado em 500 caracteres.
- `maxRedirects: 0`: um redirect (ex.: para a página de login com sessão expirada) é tratado como falha visível, e não seguido com o cookie para outro host.
- *Alternativa descartada:* `fetch` nativo, que exigiria tratar timeout (`AbortSignal.timeout`) e status manualmente. `@nestjs/axios` era o default da Techspec.

### D6. Snapshot em arquivo (`ArquivoSnapshotRepository`)
- O contexto da execução vem do provider `EXECUCAO`: `{ timestamp: string; diretorioSaida: string }`. O timestamp é gerado uma vez ao instanciar (`new Date().toISOString()` sem milissegundos, com `:` → `-`). `diretorioSaida` é `path.resolve('output')`, e os testes sobrescrevem o provider com um diretório temporário.
- O repositório mantém em memória `Record<string, { departamento_id; setores_ids; grupos_ids }>`. Em `registrar`, ele atualiza o objeto, faz `mkdir -p` de `<saida>/snapshots`, escreve `snapshot-<ts>.json.tmp` e o renomeia para `snapshot-<ts>.json`.
- Se a escrita falhar, o objeto em memória volta ao estado anterior e o erro é relançado, e o caso de uso o converte em `FALHA/SNAPSHOT`.
- *Alternativa descartada:* append em JSONL, que é mais barato, mas o PRD e o documento de origem pedem um JSON de objeto e os lotes são pequenos.

### D7. Limpeza pedida pelo gate da fundação
Remover `export { ENV }` de `src/config/app-config.module.ts`. Quem importa `ENV`
passa a importar de `src/config/env.token.ts`.

## Risks / Trade-offs

- [O contrato real da API diverge do capturado no navegador, por exemplo exigindo headers de navegador] → falha explícita por passo, com status e mensagem; ajuste previsto para a Fase 4, sem mudar a arquitetura.
- [Funcionário em estado intermediário depois de uma falha, removido e sem destino] → aceito pelo PRD (sem rollback). O snapshot e o resultado com o passo exato permitem a correção manual.
- [O corpo de erro da API pode conter dados pessoais] → truncado em 500 caracteres e usado só no resultado e no log local; nada é enviado para fora.
- [Snapshot reescrito por inteiro a cada funcionário: O(n²) em bytes] → irrelevante até 10000 IDs, porque cada entrada tem poucas dezenas de bytes.
- [Timestamp com resolução de segundo: duas execuções no mesmo segundo colidem] → improvável para uso manual. Se o arquivo já existir ao iniciar, o repositório acrescenta o sufixo `-2`, `-3`…

## Migration Plan

Sem migração: não há estado anterior. O `npm run remanejar` continua com o
comportamento da fundação até a change `executar-lote-e-relatorio`.
