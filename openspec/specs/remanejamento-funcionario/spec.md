# remanejamento-funcionario Specification

## Purpose
Move um funcionário para o departamento, o setor e o grupo de destino na API
admin de gerência, removendo as lotações anteriores. Toda falha é interrompida,
identificada e devolvida sem expor credenciais.

## Requirements

### Requirement: Consulta da lotação atual
O sistema SHALL obter a lotação atual com `GET {DOMINIO_URL}/remoto/gerencia/admin/funcionario/:user_id` e extrair `departamento_id`, os `setor_id` de `setores` e os `grupo_id` de `grupos`.

#### Scenario: Resposta completa
- **WHEN** a API responde 200 com `departamento_id` 18, `setores` [{setor_id 993}] e `grupos` [{grupo_id 599}, {grupo_id 600}]
- **THEN** a lotação atual é departamento 18, setores [993] e grupos [599, 600]

#### Scenario: Listas vazias
- **WHEN** a API responde 200 com `setores` e `grupos` vazios
- **THEN** a lotação atual tem setores e grupos vazios e o processamento continua

#### Scenario: Resposta com forma inesperada
- **WHEN** a API responde 200 sem `departamento_id`, ou com `setores` que não é lista
- **THEN** o funcionário termina em `FALHA` no passo `CONSULTA` e nenhuma alteração é feita

#### Scenario: Erro na consulta
- **WHEN** a consulta responde status fora de 2xx, excede o timeout ou falha na rede
- **THEN** o funcionário termina em `FALHA` no passo `CONSULTA` e nenhuma alteração é feita

### Requirement: Snapshot antes de alterar
O sistema MUST gravar o snapshot da lotação atual do funcionário antes de executar qualquer requisição de alteração (DELETE, PUT ou POST) desse funcionário.

#### Scenario: Snapshot gravado
- **WHEN** a consulta tem sucesso e o snapshot é gravado
- **THEN** as requisições de alteração do funcionário começam só depois da gravação

#### Scenario: Falha ao gravar o snapshot
- **WHEN** a gravação do snapshot falha
- **THEN** o funcionário termina em `FALHA` no passo `SNAPSHOT` e nenhuma requisição de alteração é feita

### Requirement: Ordem dos passos
O sistema SHALL executar, nesta ordem: remover de cada grupo atual, remover de cada setor atual, trocar o departamento, incluir no setor de destino e incluir no grupo de destino.

#### Scenario: Funcionário com grupos e setores
- **WHEN** a lotação atual tem grupos [599, 600], setores [993] e o destino é departamento 20, setor 5, grupo 7
- **THEN** as requisições de alteração são, em ordem: DELETE grupo 599, DELETE grupo 600, DELETE setor 993, PUT departamento 20, POST setor 5, POST grupo 7

#### Scenario: Funcionário sem grupos nem setores
- **WHEN** a lotação atual não tem grupos nem setores
- **THEN** não há requisição de remoção e as requisições são PUT departamento, POST setor e POST grupo

### Requirement: Destino já atribuído
O sistema SHALL preservar o setor e o grupo de destino que o funcionário já tem: não os remove e não os inclui de novo. A troca de departamento é sempre executada.

#### Scenario: Já está no setor de destino
- **WHEN** a lotação atual tem setores [5, 993] e o setor de destino é 5
- **THEN** só o setor 993 é removido e não há POST de inclusão no setor 5

#### Scenario: Já está no grupo de destino
- **WHEN** a lotação atual tem grupos [7] e o grupo de destino é 7
- **THEN** não há DELETE do grupo 7 nem POST de inclusão no grupo 7

#### Scenario: Já está no departamento de destino
- **WHEN** o departamento atual já é o departamento de destino
- **THEN** o PUT de departamento é executado mesmo assim

### Requirement: Contrato das requisições de alteração
O sistema SHALL usar os métodos, caminhos e corpos da API admin: remoções com `id` em string; inclusões com `id` numérico e `supervisor: false`; departamento com `base_departamento_id`.

#### Scenario: Remover de grupo
- **WHEN** o funcionário 10059 é removido do grupo 599
- **THEN** a requisição é `DELETE /remoto/gerencia/admin/grupo/599/funcionarios` com corpo `{"funcionarios":[{"id":"10059"}]}`

#### Scenario: Remover de setor
- **WHEN** o funcionário 10059 é removido do setor 993
- **THEN** a requisição é `DELETE /remoto/gerencia/admin/funcionario/setor/993` com corpo `{"funcionarios":[{"id":"10059"}]}`

#### Scenario: Trocar departamento
- **WHEN** o departamento de destino do funcionário 10059 é 20
- **THEN** a requisição é `PUT /remoto/gerencia/admin/funcionario/10059/departamento` com corpo `{"base_departamento_id":20}`

#### Scenario: Incluir no setor
- **WHEN** o funcionário 10059 é incluído no setor 5
- **THEN** a requisição é `POST /remoto/gerencia/admin/funcionario/setor/5` com corpo `{"funcionarios":[{"id":10059,"supervisor":false}]}`

#### Scenario: Incluir no grupo
- **WHEN** o funcionário 10059 é incluído no grupo 7
- **THEN** a requisição é `POST /remoto/gerencia/admin/grupo/7/funcionarios` com corpo `{"funcionarios":[{"id":10059,"supervisor":false}]}`

### Requirement: Autenticação e ritmo das requisições
O sistema SHALL enviar toda requisição à API com cookie `NovoRevan={TOKEN_ACESSO}` e header `X-Auth-Brisanet: {X_AUTH_BRISANET}`, pelo controle de ritmo e com o timeout `HTTP_TIMEOUT_MS`.

#### Scenario: Headers de autenticação
- **WHEN** qualquer requisição à API é feita
- **THEN** ela leva o cookie `NovoRevan` com o valor de `TOKEN_ACESSO` e o header `X-Auth-Brisanet` com o valor de `X_AUTH_BRISANET`

#### Scenario: Ritmo respeitado no remanejamento
- **WHEN** um funcionário gera 6 requisições
- **THEN** elas são feitas uma de cada vez, com no mínimo `RITMO_MS` entre o início de cada uma

#### Scenario: Requisição que excede o timeout
- **WHEN** uma requisição não responde dentro de `HTTP_TIMEOUT_MS`
- **THEN** ela é tratada como falha do passo correspondente

### Requirement: Interrupção na primeira falha
O sistema SHALL interromper os passos restantes do funcionário na primeira requisição com falha (status fora de 2xx, timeout ou erro de rede), sem desfazer passos já executados e sem tentar de novo.

#### Scenario: Falha ao trocar departamento
- **WHEN** os DELETE têm sucesso e o PUT de departamento responde 500
- **THEN** não há POST de setor nem de grupo, nenhum DELETE é desfeito e o funcionário termina em `FALHA` no passo `TROCAR_DEPARTAMENTO`

#### Scenario: Sem nova tentativa
- **WHEN** uma requisição de alteração falha
- **THEN** a mesma requisição não é enviada de novo

### Requirement: Resultado do funcionário
O sistema SHALL devolver um resultado por funcionário: `REMANEJADO` quando todos os passos concluem, ou `FALHA` com o passo, o alvo, o status HTTP (quando houver) e uma mensagem resumida de até 500 caracteres.

#### Scenario: Sucesso
- **WHEN** todos os passos do funcionário 10059 concluem
- **THEN** o resultado é `{ user_id: 10059, status: REMANEJADO, passo_falha: null, erro: null }`

#### Scenario: Falha com detalhe
- **WHEN** o DELETE do setor 993 responde 403 com corpo de erro
- **THEN** o resultado é `FALHA`, o passo é `REMOVER_SETOR`, o alvo é 993, o status é 403 e a mensagem resume o corpo da resposta

#### Scenario: Falha não vira exceção
- **WHEN** qualquer passo falha
- **THEN** o remanejamento devolve o resultado `FALHA` em vez de lançar exceção para quem o chamou

### Requirement: Credenciais nunca expostas nas falhas
O sistema MUST NOT incluir os valores de `TOKEN_ACESSO`, `X_AUTH_BRISANET`, do cookie ou dos headers da requisição em resultados, mensagens de erro, logs ou snapshots.

#### Scenario: Erro HTTP com headers na requisição
- **WHEN** uma requisição autenticada falha com status 401
- **THEN** o resultado e o log da falha contêm método, caminho, status e mensagem, mas não os valores de `TOKEN_ACESSO` nem de `X_AUTH_BRISANET`

#### Scenario: Corpo de erro que ecoa a credencial
- **WHEN** o corpo da resposta de erro contém o valor de `TOKEN_ACESSO` ou de `X_AUTH_BRISANET`
- **THEN** esse valor é substituído por `***` na mensagem do resultado
