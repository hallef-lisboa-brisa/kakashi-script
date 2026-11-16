# configuracao-execucao Specification

## Purpose
Garante que cada execução do script parta de uma configuração completa e
válida, lida de variáveis de ambiente, e que os segredos de acesso à API
nunca apareçam em nenhuma saída.

## Requirements

### Requirement: Variáveis obrigatórias
O sistema SHALL exigir as variáveis `USER_IDS`, `COD_DEPARTAMENTO`, `COD_SETOR`, `COD_GRUPO`, `TOKEN_ACESSO`, `X_AUTH_BRISANET` e `DOMINIO_URL` antes de iniciar qualquer processamento.

#### Scenario: Variável obrigatória ausente
- **WHEN** a execução é iniciada sem `COD_SETOR` definido
- **THEN** o sistema encerra com exit code 1
- **AND** a mensagem de erro cita `COD_SETOR` como ausente

#### Scenario: Várias variáveis inválidas
- **WHEN** a execução é iniciada sem `TOKEN_ACESSO` e com `DOMINIO_URL` vazio
- **THEN** o sistema lista as duas variáveis na mesma mensagem de erro, em vez de parar na primeira

#### Scenario: Configuração completa e válida
- **WHEN** todas as variáveis obrigatórias estão presentes e válidas
- **THEN** o sistema conclui a validação e encerra com exit code 0

### Requirement: Lista de funcionários
O sistema SHALL aceitar `USER_IDS` como um array JSON não vazio de inteiros positivos seguros, sem duplicados e com no máximo 10000 IDs, e rejeitar qualquer outro formato.

#### Scenario: Lista válida
- **WHEN** `USER_IDS` é `[10059,10060]`
- **THEN** a configuração resultante contém os IDs 10059 e 10060, nessa ordem

#### Scenario: Lista vazia
- **WHEN** `USER_IDS` é `[]`
- **THEN** o sistema encerra com exit code 1 indicando `USER_IDS` inválido

#### Scenario: Formato não JSON ou com valor não inteiro
- **WHEN** `USER_IDS` é `10059,abc` ou `[10059,"x"]`
- **THEN** o sistema encerra com exit code 1 indicando `USER_IDS` inválido

#### Scenario: IDs duplicados
- **WHEN** `USER_IDS` é `[10059,10059]`
- **THEN** o sistema encerra com exit code 1 indicando `USER_IDS` com IDs duplicados, sem ecoar valores

#### Scenario: Limite de IDs excedido
- **WHEN** `USER_IDS` contém 10001 IDs
- **THEN** o sistema encerra com exit code 1 indicando que `USER_IDS` excede o limite de 10000 IDs

### Requirement: Códigos de destino numéricos
O sistema SHALL aceitar `COD_DEPARTAMENTO`, `COD_SETOR` e `COD_GRUPO` apenas como inteiros positivos seguros (até `Number.MAX_SAFE_INTEGER`).

#### Scenario: Código não numérico
- **WHEN** `COD_GRUPO` é `grupo-a`
- **THEN** o sistema encerra com exit code 1 indicando `COD_GRUPO` inválido

#### Scenario: Código válido
- **WHEN** `COD_DEPARTAMENTO` é `18`
- **THEN** a configuração resultante contém o departamento de destino 18 como número

### Requirement: Domínio do ambiente
O sistema SHALL aceitar `DOMINIO_URL` apenas como URL `http` ou `https` sem credenciais embutidas (usuário ou senha) e SHALL remover a barra final, se houver.

#### Scenario: URL com barra final
- **WHEN** `DOMINIO_URL` é `https://exemplo.interno/`
- **THEN** a configuração resultante usa `https://exemplo.interno`

#### Scenario: Valor que não é URL
- **WHEN** `DOMINIO_URL` é `exemplo.interno`
- **THEN** o sistema encerra com exit code 1 indicando `DOMINIO_URL` inválido

#### Scenario: URL com credenciais embutidas
- **WHEN** `DOMINIO_URL` é `https://usuario:senha@exemplo.interno`
- **THEN** o sistema encerra com exit code 1 indicando que `DOMINIO_URL` não pode conter credenciais
- **AND** a mensagem não contém o usuário nem a senha

### Requirement: Parâmetros opcionais de execução
O sistema SHALL usar `RITMO_MS` com default 1000, faixa de 1000 a 60000, e `HTTP_TIMEOUT_MS` com default 30000, faixa de 1000 a 300000, ambos inteiros.

#### Scenario: Opcionais ausentes
- **WHEN** `RITMO_MS` e `HTTP_TIMEOUT_MS` não estão definidos
- **THEN** a configuração resultante usa ritmo de 1000 ms e timeout de 30000 ms

#### Scenario: Ritmo abaixo do mínimo
- **WHEN** `RITMO_MS` é `500`
- **THEN** o sistema encerra com exit code 1 indicando `RITMO_MS` abaixo do mínimo de 1000

#### Scenario: Ritmo acima do máximo
- **WHEN** `RITMO_MS` é `60001`
- **THEN** o sistema encerra com exit code 1 indicando `RITMO_MS` acima do máximo de 60000

#### Scenario: Timeout fora da faixa
- **WHEN** `HTTP_TIMEOUT_MS` é `300001` ou `999`
- **THEN** o sistema encerra com exit code 1 indicando `HTTP_TIMEOUT_MS` fora da faixa de 1000 a 300000

### Requirement: Segredos nunca expostos
O sistema MUST NOT escrever os valores de `TOKEN_ACESSO` nem de `X_AUTH_BRISANET` em log, console ou mensagem de erro, inclusive quando a validação falha.

#### Scenario: Falha de validação com segredos presentes
- **WHEN** a validação falha por `COD_SETOR` ausente e `TOKEN_ACESSO`/`X_AUTH_BRISANET` estão definidos
- **THEN** nenhuma saída do processo contém os valores de `TOKEN_ACESSO` ou de `X_AUTH_BRISANET`

#### Scenario: Segredo inválido
- **WHEN** `X_AUTH_BRISANET` está definido mas vazio
- **THEN** a mensagem de erro cita apenas o nome `X_AUTH_BRISANET` e o motivo, sem qualquer valor

### Requirement: Validação antes de qualquer requisição
O sistema SHALL concluir a validação da configuração antes de executar qualquer requisição HTTP ou escrita em disco.

#### Scenario: Configuração inválida não gera efeitos
- **WHEN** a configuração é inválida
- **THEN** nenhuma requisição HTTP é feita e nenhum arquivo é criado em `output/`

### Requirement: Arquivo de exemplo de configuração
O repositório SHALL conter um `.env.example` com todas as variáveis suportadas e valores fictícios, e o `.env` real SHALL ficar fora do controle de versão.

#### Scenario: Exemplo completo e sem segredos
- **WHEN** o `.env.example` é inspecionado
- **THEN** ele lista as 9 variáveis suportadas e nenhum valor real de token ou header de autenticação

#### Scenario: .env ignorado
- **WHEN** um arquivo `.env` existe na raiz do repositório
- **THEN** `git status` não o lista como arquivo a ser versionado
