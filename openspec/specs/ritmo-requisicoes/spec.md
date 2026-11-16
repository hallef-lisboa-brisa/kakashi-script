# ritmo-requisicoes Specification

## Purpose
Impede que o script sobrecarregue a API de gerência ou seja identificado como
ataque, garantindo um intervalo mínimo entre requisições consecutivas e nenhuma
requisição em paralelo.

## Requirements

### Requirement: Intervalo mínimo entre requisições
O sistema SHALL garantir que entre o início de duas requisições HTTP consecutivas à API externa decorram no mínimo `RITMO_MS` milissegundos (default e mínimo de 1000 ms).

#### Scenario: Requisições em sequência imediata
- **WHEN** duas requisições são solicitadas uma logo após a outra, com `RITMO_MS` de 1000
- **THEN** a segunda só começa depois de decorridos pelo menos 1000 ms desde o início da primeira

#### Scenario: Intervalo já decorrido
- **WHEN** a próxima requisição é solicitada 1500 ms depois da anterior, com `RITMO_MS` de 1000
- **THEN** ela começa sem espera adicional

#### Scenario: Primeira requisição da execução
- **WHEN** a primeira requisição da execução é solicitada
- **THEN** ela começa sem espera

#### Scenario: Ritmo configurado acima do mínimo
- **WHEN** `RITMO_MS` é 2000 e duas requisições são solicitadas em sequência
- **THEN** a segunda só começa depois de decorridos pelo menos 2000 ms desde o início da primeira

### Requirement: Sem requisições concorrentes
O sistema MUST NOT ter mais de uma requisição à API externa em andamento ao mesmo tempo durante uma execução.

#### Scenario: Solicitações simultâneas
- **WHEN** duas requisições são solicitadas ao mesmo tempo
- **THEN** elas são liberadas uma de cada vez, na ordem de solicitação, respeitando o intervalo mínimo entre elas
