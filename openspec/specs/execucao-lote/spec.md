# execucao-lote Specification

## Purpose
Executa o remanejamento de toda a lista de funcionários de uma execução, um de
cada vez. Falhas ficam isoladas, o progresso aparece no console e o exit code
diz ao operador se o lote precisa de ação manual.

## Requirements

### Requirement: Processamento sequencial da lista
O sistema SHALL remanejar cada ID de `USER_IDS` para o destino formado por `COD_DEPARTAMENTO`, `COD_SETOR` e `COD_GRUPO`, um funcionário de cada vez, na ordem da lista, só começando o próximo depois de o anterior terminar.

#### Scenario: Ordem da lista
- **WHEN** `USER_IDS` é `[10059,10060,10061]`
- **THEN** os funcionários são processados na ordem 10059, 10060, 10061, e nenhuma requisição do 10060 começa antes de o 10059 terminar

#### Scenario: Destino de todos os funcionários
- **WHEN** `COD_DEPARTAMENTO` é 20, `COD_SETOR` é 5 e `COD_GRUPO` é 7
- **THEN** todos os funcionários da execução são remanejados para departamento 20, setor 5 e grupo 7

### Requirement: Falha isolada por funcionário
O sistema SHALL continuar com os funcionários seguintes quando um funcionário termina em `FALHA`.

#### Scenario: Falha no meio da lista
- **WHEN** o segundo de três funcionários termina em `FALHA`
- **THEN** o terceiro funcionário é processado normalmente

#### Scenario: Todos falham
- **WHEN** todos os funcionários terminam em `FALHA`
- **THEN** a execução processa a lista inteira e termina com o relatório final

### Requirement: Progresso no console
O sistema SHALL escrever no console uma linha por funcionário concluído, com a posição, o total, o ID e o resultado, e o passo e o status HTTP quando houver falha. Nenhum valor de credencial aparece.

#### Scenario: Linha de sucesso
- **WHEN** o primeiro de 40 funcionários, o 10059, é remanejado
- **THEN** o console mostra uma linha contendo `[1/40]`, `10059` e `REMANEJADO`

#### Scenario: Linha de falha
- **WHEN** o funcionário 10060 falha no passo `REMOVER_SETOR` com status 403
- **THEN** o console mostra uma linha contendo `10060`, `FALHA`, `REMOVER_SETOR` e `403`

### Requirement: Exit code do lote
O sistema SHALL encerrar com exit code `0` se todos os funcionários forem `REMANEJADO`, `2` se ao menos um terminar em `FALHA` ou não for processado, e `1` se a configuração for inválida ou um erro de infraestrutura impedir a execução do lote.

#### Scenario: Lote totalmente bem-sucedido
- **WHEN** todos os funcionários são remanejados
- **THEN** o processo encerra com exit code 0

#### Scenario: Lote com falha parcial
- **WHEN** ao menos um funcionário termina em `FALHA`
- **THEN** o processo encerra com exit code 2

#### Scenario: Configuração inválida
- **WHEN** a configuração é inválida
- **THEN** o processo encerra com exit code 1 sem processar nenhum funcionário

#### Scenario: Erro de infraestrutura antes do lote
- **WHEN** o contexto da aplicação não pode ser criado
- **THEN** o processo encerra com exit code 1 e uma mensagem sem credenciais

### Requirement: Interrupção pelo operador
O sistema SHALL, ao receber SIGINT ou SIGTERM durante o lote, concluir o funcionário em andamento, não iniciar os seguintes, registrá-los como `NAO_PROCESSADO`, emitir o relatório final e encerrar com exit code `2`.

#### Scenario: Ctrl+C no meio do lote
- **WHEN** o operador envia SIGINT enquanto o segundo de cinco funcionários é processado
- **THEN** o segundo funcionário é concluído (`REMANEJADO` ou `FALHA`), do terceiro ao quinto ficam `NAO_PROCESSADO`, o relatório é gravado e o exit code é 2

#### Scenario: Funcionário em andamento não é cortado
- **WHEN** o SIGINT chega entre duas requisições de um mesmo funcionário
- **THEN** as requisições restantes desse funcionário seguem até ele terminar, e nenhuma requisição de outro funcionário é iniciada

#### Scenario: Segundo SIGINT força a saída
- **WHEN** o operador envia um segundo SIGINT antes de o lote terminar
- **THEN** o processo encerra imediatamente com exit code 130, sem garantia de relatório

#### Scenario: Segundo SIGTERM força a saída
- **WHEN** o processo recebe um segundo SIGTERM antes de o lote terminar
- **THEN** o processo encerra imediatamente com exit code 143, sem garantia de relatório
