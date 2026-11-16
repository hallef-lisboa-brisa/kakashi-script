# PRD - Kakashi Script: Realocação em Lote de Funcionários (Departamento, Setor e Grupo)

> **Versao:** 1.0.0
> **Tipo:** PRD Global (Referencia de Regras de Negocio)
> **Ultima atualizacao:** Novembro/2026
> **Fonte:** `docs/doc-tecnica.md`

---

## Visao Geral

O **Kakashi Script** é um script de linha de comando que remaneja funcionários
de departamento, setor e grupo no sistema de gerência (área administrativa,
rotas `/remoto/gerencia/admin/...`). Ele faz em lote, por chamadas HTTP, o que
hoje se faz tela a tela.

A partir de uma lista de IDs de funcionários e dos códigos de destino
(departamento, setor e grupo) informados por variáveis de ambiente, o script
faz o mesmo processo para cada funcionário, um de cada vez:

1. consulta a lotação atual;
2. grava um snapshot dessa lotação em arquivo;
3. remove o funcionário de todos os grupos e setores atuais;
4. troca o departamento;
5. inclui o funcionário no novo setor e no novo grupo.

Erros não interrompem o lote. Ao final, o script emite um relatório com o
resultado de cada funcionário.

O público é a equipe técnica (dev e sustentação de TI) que recebe pedidos de
remanejamento e precisa atendê-los com rapidez e rastreabilidade, sem
sobrecarregar o sistema de destino.

### Problema que Resolve

- **Remanejamento manual e lento** - mover um funcionário exige remover grupo a grupo e setor a setor, trocar o departamento e incluí-lo de novo pela interface. Em lote, isso consome horas.
- **Erro humano** - na operação manual é fácil esquecer um grupo ou setor antigo, e o funcionário fica com acessos ou lotações indevidas.
- **Sem registro do estado anterior** - depois da alteração, não sobra registro de onde o funcionário estava, e corrigir um remanejamento errado vira trabalho de memória.
- **Risco de sobrecarga** - automações ingênuas podem disparar requisições em rajada e ser tratadas como ataque (DDoS) pelo sistema.

### Proposta de Valor

- **Lote em um comando** - uma lista de IDs no `.env` e uma execução.
- **Rastreabilidade** - snapshot da lotação anterior gravado antes de qualquer alteração, um arquivo por execução, com timestamp.
- **Resiliente a falhas parciais** - um funcionário com erro é registrado e o lote segue; o relatório final aponta exatamente quem falhou e em qual passo.
- **Execução respeitosa com o sistema** - processamento sequencial com intervalo mínimo de 1 s entre requisições.

### Publico-Alvo

| Segmento | Perfil | Necessidades |
|----------|--------|--------------|
| **Dev / Sustentação de TI** | Técnico que roda o script pelo terminal, sob demanda, a partir de pedidos de remanejamento | Configurar e executar rápido, ver o progresso no console, saber exatamente o que falhou e ter como reconstruir o estado anterior |

### Hierarquia de Entidades

```
Execução (lote)
 ├── Configuração de destino (departamento, setor, grupo)
 └── Funcionário (user_id) [1..N]
      ├── Departamento  (1)
      ├── Setores       (0..N)
      └── Grupos        (0..N)
```

---

## Objetivos

### Metricas de Sucesso

| Metrica | Definicao | Meta |
|---------|-----------|------|
| **Taxa de sucesso por lote** | Funcionários com todos os passos concluídos ÷ total do lote | ≥ 95% |
| **Cobertura de snapshot** | Funcionários alterados com snapshot gravado antes da primeira alteração | 100% |
| **Falhas rastreáveis** | Falhas registradas no relatório com o funcionário, o passo e a mensagem de erro | 100% |
| **Ritmo de requisições** | Intervalo entre duas requisições HTTP consecutivas | ≥ 1 s, sempre |

### Objetivos de Negocio

- Reduzir o tempo de atendimento de pedidos de remanejamento em lote em relação à operação manual pela interface.
- Eliminar lotações residuais: funcionário remanejado sem grupo ou setor antigo esquecido.
- Garantir que todo remanejamento possa ser auditado e revertido manualmente a partir do snapshot.
- Não gerar alertas nem bloqueios por volume de requisições no sistema de destino.

---

## Historias de Usuario

### Personas Primarias

#### 1. Operador Técnico (DEV / SUSTENTAÇÃO)
> *"Recebi uma lista de funcionários que mudaram de área. Quero remanejar todos de uma vez e saber exatamente o que deu certo e o que não deu."*

- Como **operador**, quero informar a lista de IDs e os códigos de destino no `.env` para remanejar vários funcionários com uma única execução.
- Como **operador**, quero que o script valide a configuração antes de começar para não descobrir no meio do lote que faltou uma variável.
- Como **operador**, quero que a lotação anterior de cada funcionário fique salva num arquivo com timestamp para poder auditar ou desfazer manualmente o remanejamento.
- Como **operador**, quero que o erro de um funcionário não interrompa os demais para não precisar reexecutar o lote inteiro.
- Como **operador**, quero ver no console o progresso e os erros durante a execução e um relatório no fim para saber quem precisa de tratamento manual.
- Como **operador**, quero que o script espere pelo menos 1 s entre requisições para não ser bloqueado nem confundido com um ataque.

### Matriz de Permissoes

Não se aplica: o script tem um único tipo de usuário (o operador). A
autorização é a do sistema de destino, por meio do token e do header de
autenticação informados no `.env`.

---

## Funcionalidades Principais

### 1. Configuração por Variáveis de Ambiente

**O que faz:** lê do `.env` os funcionários a remanejar, o destino e as credenciais de acesso.

**Por que e importante:** separa os dados de cada pedido e os segredos do código, e deixa cada execução reproduzível.

**Regras de Negocio:**

| # | Regra |
|---|-------|
| 1.1 | Variáveis obrigatórias: `USER_IDS`, `COD_DEPARTAMENTO`, `COD_SETOR`, `COD_GRUPO`, `TOKEN_ACESSO`, `X_AUTH_BRISANET`, `DOMINIO_URL`. |
| 1.2 | `USER_IDS` é um array de IDs numéricos de funcionários; lista vazia é erro de configuração. |
| 1.3 | `COD_DEPARTAMENTO`, `COD_SETOR` e `COD_GRUPO` são códigos numéricos únicos (um departamento, um setor e um grupo de destino por execução). |
| 1.4 | `TOKEN_ACESSO` é enviado como cookie `NovoRevan`; `X_AUTH_BRISANET` é enviado no header `X-Auth-Brisanet`. Nenhum dos dois pode estar fixo no código. |
| 1.5 | `DOMINIO_URL` aponta o ambiente de destino (ex.: homologação ou produção) e é a base de todas as URLs. |
| 1.6 | Configuração ausente ou inválida aborta a execução **antes de qualquer requisição**, com mensagem indicando a variável problemática. |
| 1.7 | Valores de `TOKEN_ACESSO` e `X_AUTH_BRISANET` nunca aparecem em log, snapshot ou relatório. |

**Modelo de Configuração (`Config`):**

| Campo | Tipo | Descricao |
|-------|------|-----------|
| `USER_IDS` | number[] | IDs dos funcionários a remanejar |
| `COD_DEPARTAMENTO` | number | Departamento de destino |
| `COD_SETOR` | number | Setor de destino |
| `COD_GRUPO` | number | Grupo de destino |
| `TOKEN_ACESSO` | string (segredo) | Valor do cookie de sessão `NovoRevan` |
| `X_AUTH_BRISANET` | string (segredo) | Valor do header `X-Auth-Brisanet` |
| `DOMINIO_URL` | string (URL) | Domínio base do ambiente |

### 2. Consulta da Lotação Atual e Snapshot

**O que faz:** para cada funcionário, busca o departamento, os setores e os grupos atuais e grava esse estado num arquivo JSON da execução.

**Por que e importante:** é a única forma de saber, depois, de onde o funcionário saiu, para auditar ou desfazer manualmente.

**Regras de Negocio:**

| # | Regra |
|---|-------|
| 2.1 | A lotação é obtida com `GET {DOMINIO_URL}/remoto/gerencia/admin/funcionario/:user_id`. |
| 2.2 | Da resposta são extraídos `departamento_id`, `setores[].setor_id` e `grupos[].grupo_id`. |
| 2.3 | O estado é convertido para `{ departamento_id, setores_ids, grupos_ids }` e gravado no snapshot da execução, chaveado por `user_id`. |
| 2.4 | Cada execução gera **um arquivo próprio** com o timestamp no nome (ex.: `snapshots/snapshot-2026-11-16T14-30-00.json`), criado se não existir. Execuções anteriores nunca são sobrescritas. |
| 2.5 | O snapshot do funcionário é gravado em disco **antes** de qualquer DELETE/PUT/POST desse funcionário. |
| 2.6 | Se a consulta ou a gravação do snapshot falhar, o funcionário **não é alterado**: o erro é registrado e o lote segue para o próximo. |

**Modelo de Snapshot (`SnapshotFuncionario`):**

| Campo | Tipo | Descricao |
|-------|------|-----------|
| `departamento_id` | number | Departamento antes do remanejamento |
| `setores_ids` | number[] | Setores antes do remanejamento |
| `grupos_ids` | number[] | Grupos antes do remanejamento |

### 3. Remanejamento do Funcionário

**O que faz:** remove o funcionário de todos os grupos e setores atuais, troca o departamento e o inclui no novo setor e no novo grupo.

**Por que e importante:** é o objetivo do script. A ordem garante que nenhuma lotação antiga fique para trás.

**Regras de Negocio:**

| # | Regra |
|---|-------|
| 3.1 | Ordem fixa dos passos: (a) remover de cada grupo atual → (b) remover de cada setor atual → (c) trocar departamento → (d) incluir no novo setor → (e) incluir no novo grupo. |
| 3.2 | (a) Remover de grupo: `DELETE {DOMINIO_URL}/remoto/gerencia/admin/grupo/:grupo_id/funcionarios`, corpo `{"funcionarios":[{"id":"<user_id>"}]}`, uma chamada por grupo do snapshot. |
| 3.3 | (b) Remover de setor: `DELETE {DOMINIO_URL}/remoto/gerencia/admin/funcionario/setor/:setor_id`, corpo `{"funcionarios":[{"id":"<user_id>"}]}`, uma chamada por setor do snapshot. |
| 3.4 | (c) Trocar departamento: `PUT {DOMINIO_URL}/remoto/gerencia/admin/funcionario/:user_id/departamento`, corpo `{"base_departamento_id": COD_DEPARTAMENTO}`. |
| 3.5 | (d) Incluir no setor: `POST {DOMINIO_URL}/remoto/gerencia/admin/funcionario/setor/:COD_SETOR`, corpo `{"funcionarios":[{"id": <user_id>, "supervisor": false}]}`. |
| 3.6 | (e) Incluir no grupo: `POST {DOMINIO_URL}/remoto/gerencia/admin/grupo/:COD_GRUPO/funcionarios`, corpo `{"funcionarios":[{"id": <user_id>, "supervisor": false}]}`. |
| 3.7 | O funcionário é sempre incluído no novo setor e no novo grupo com `supervisor: false`. |
| 3.8 | Nas remoções o `id` vai como **string** e nas inclusões como **número**, como nas requisições capturadas da interface. |
| 3.9 | Toda requisição leva o cookie `NovoRevan={TOKEN_ACESSO}` e o header `X-Auth-Brisanet: {X_AUTH_BRISANET}`. |
| 3.10 | Funcionário sem grupos ou sem setores atuais pula o passo de remoção correspondente. |
| 3.11 | **Falha em qualquer passo:** o erro é logado no console com `user_id`, passo e mensagem; os passos restantes **daquele** funcionário não são executados; o funcionário fica como `FALHA` no relatório; o lote segue para o próximo. Não há rollback automático: a correção é manual, a partir do snapshot. |
| 3.12 | **Destino já atribuído:** se o funcionário já pertence a `COD_SETOR`, esse setor não é removido em (b) e o passo (d) é pulado; se já pertence a `COD_GRUPO`, esse grupo não é removido em (a) e o passo (e) é pulado. Assim a lotação e a eventual supervisão no destino são preservadas. Se já está em `COD_DEPARTAMENTO`, o PUT (c) é executado mesmo assim (é idempotente). |

**Fluxo de Status (por funcionário):**

| Status | Descricao | Transicoes |
|--------|-----------|------------|
| `PENDENTE` | Na fila, ainda não processado | `CONSULTADO`, `FALHA` |
| `CONSULTADO` | Lotação obtida e snapshot gravado | `REMANEJADO`, `FALHA` |
| `REMANEJADO` | Todos os passos (a)–(e) concluídos | — (final) |
| `FALHA` | Algum passo falhou; registra o passo e o erro | — (final) |

**Passos (`PassoRemanejamento`):**

| Valor | Descricao |
|-------|-----------|
| `CONSULTA` | GET da lotação atual |
| `SNAPSHOT` | Gravação do snapshot em disco |
| `REMOVER_GRUPO` | DELETE de um grupo atual |
| `REMOVER_SETOR` | DELETE de um setor atual |
| `TROCAR_DEPARTAMENTO` | PUT do novo departamento |
| `INCLUIR_SETOR` | POST no novo setor |
| `INCLUIR_GRUPO` | POST no novo grupo |

### 4. Controle de Ritmo (Anti-sobrecarga)

**O que faz:** garante processamento sequencial e um intervalo mínimo entre requisições.

**Por que e importante:** o sistema de destino não pode ser sobrecarregado nem identificar a execução como ataque (DDoS).

**Regras de Negocio:**

| # | Regra |
|---|-------|
| 4.1 | Os funcionários são processados **um de cada vez**, na ordem de `USER_IDS`. |
| 4.2 | Há um intervalo de **no mínimo 1 segundo** entre quaisquer duas requisições HTTP consecutivas, inclusive entre requisições do mesmo funcionário. |
| 4.3 | Não há requisições em paralelo. |

### 5. Log e Relatório Final

**O que faz:** mostra o progresso e os erros no console durante a execução e, ao final, consolida o resultado do lote.

**Por que e importante:** o operador precisa saber, sem ler o log inteiro, quem foi remanejado e quem precisa de ação manual.

**Regras de Negocio:**

| # | Regra |
|---|-------|
| 5.1 | Todo erro é logado no console **durante** a execução, com `user_id`, passo, status HTTP (quando houver) e mensagem. |
| 5.2 | Ao final, um resumo no console traz o total processado, os sucessos e as falhas, com a lista de IDs em falha e o passo em que cada um parou. |
| 5.3 | O mesmo relatório é gravado em arquivo com o timestamp da execução (o mesmo do snapshot), para anexar ao chamado. |
| 5.4 | Relatório e log nunca contêm valores de `TOKEN_ACESSO` nem de `X_AUTH_BRISANET`. |

**Modelo de Resultado (`ResultadoFuncionario`):**

| Campo | Tipo | Descricao |
|-------|------|-----------|
| `user_id` | number | Funcionário processado |
| `status` | `REMANEJADO` \| `FALHA` | Resultado final |
| `passo_falha` | PassoRemanejamento \| null | Passo em que parou (só em falha) |
| `erro` | string \| null | Mensagem do erro (status HTTP + corpo resumido) |

---

## Integracoes Externas

| Integracao | Proposito | Prioridade |
|------------|-----------|------------|
| **Sistema de gerência — API admin (`/remoto/gerencia/admin`)** | Consulta da lotação e remanejamento de funcionários (grupo, setor, departamento) | P0 |

---

## Restricoes e Premissas

### Restricoes
- Autenticação por **cookie de sessão** (`NovoRevan`) mais o header `X-Auth-Brisanet`. O token expira, então a execução depende de uma sessão válida no momento em que roda.
- A API é a mesma usada pela interface web; não há contrato formal documentado (as requisições foram capturadas do navegador).
- Ritmo máximo de 1 requisição por segundo. Um lote de N funcionários com G grupos e S setores atuais faz `N × (1 + G + S + 3)` requisições, ou seja, pelo menos esse número de segundos.

### Premissas
- O token informado tem permissão administrativa para alterar grupo, setor e departamento.
- Os códigos de destino (`COD_DEPARTAMENTO`, `COD_SETOR`, `COD_GRUPO`) existem no ambiente apontado por `DOMINIO_URL`.
- Os headers de navegador dos curls de exemplo (`User-Agent`, `sec-ch-*`, `Referer`, `Origin`, cookie `_dd_s`) **não** são necessários para a API aceitar a requisição. Isso precisa ser confirmado no primeiro teste em homologação; se forem necessários, entram como constantes não sensíveis.

### Fora de Escopo (v1)
- Modo simulação (dry-run).
- Comando de rollback automático a partir do snapshot (a reversão é manual, consultando o snapshot).
- Processamento paralelo.
- Destinos diferentes por funcionário na mesma execução (um único destino por lote).
- Interface gráfica, API própria ou agendamento.
- Preservar ou atribuir a flag de supervisor no destino.
- Registrar no snapshot a flag de supervisor dos grupos e setores antigos (decisão: manter a estrutura do documento de origem).

### Limitações aceitas
- **Flag de supervisor:** o snapshot guarda só os IDs (estrutura do documento de origem), sem a flag de supervisor dos grupos e setores antigos. Reverter um supervisor exige consultar o sistema ou outro registro. Decisão do usuário em 2026-11-16.

---

## Glossario

| Termo | Definicao |
|-------|-----------|
| **Remanejamento** | Mover um funcionário para um novo departamento, setor e grupo, removendo as lotações anteriores |
| **Lotação** | Conjunto de departamento, setores e grupos a que um funcionário pertence |
| **Snapshot** | Arquivo JSON por execução com a lotação anterior de cada funcionário processado |
| **Lote / Execução** | Uma rodada do script sobre a lista `USER_IDS` |
| **NovoRevan** | Cookie de sessão que autentica as chamadas no sistema de gerência |
| **X-Auth-Brisanet** | Header de autenticação exigido pela API admin |
