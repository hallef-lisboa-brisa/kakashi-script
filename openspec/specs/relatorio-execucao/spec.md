# relatorio-execucao Specification

## Purpose
Consolida o resultado de cada execução num resumo no console e num arquivo
JSON, para que o operador saiba quem foi remanejado, quem falhou e onde, e
possa anexar a evidência ao chamado.

## Requirements

### Requirement: Resumo no console
O sistema SHALL escrever ao fim de toda execução de lote um resumo com total, `REMANEJADO`, `FALHA` e `NAO_PROCESSADO`, a lista de IDs em falha com passo, alvo e status HTTP, e os caminhos do snapshot e do relatório.

#### Scenario: Lote com falhas
- **WHEN** um lote de 3 funcionários termina com 2 `REMANEJADO` e o 10060 em `FALHA` no passo `TROCAR_DEPARTAMENTO` com status 500
- **THEN** o resumo mostra total 3, remanejados 2, falhas 1, não processados 0, e a linha `10060 · TROCAR_DEPARTAMENTO · alvo 20 · HTTP 500`

#### Scenario: Lote sem falhas
- **WHEN** todos os funcionários são remanejados
- **THEN** o resumo mostra falhas 0 e não lista IDs em falha

### Requirement: Arquivo de relatório por execução
O sistema SHALL gravar o relatório em `output/relatorios/relatorio-<timestamp>.json`, com o mesmo timestamp do snapshot da execução, de forma atômica, criando o diretório se não existir e nunca sobrescrevendo o relatório de outra execução.

#### Scenario: Nome alinhado ao snapshot
- **WHEN** a execução usa o snapshot `snapshot-2026-11-16T14-30-00.json`
- **THEN** o relatório é gravado como `output/relatorios/relatorio-2026-11-16T14-30-00.json`

#### Scenario: Diretório inexistente
- **WHEN** `output/relatorios/` não existe
- **THEN** o diretório é criado e o relatório é gravado

### Requirement: Conteúdo do relatório
O relatório SHALL ser um JSON com `execucao` (`inicio`, `fim`, `ambiente`, `destino`, `total`, `remanejados`, `falhas`, `nao_processados`, `interrompida`, `arquivo_snapshot`) e `resultados`, com um item por ID de `USER_IDS` na ordem da lista.

#### Scenario: Item de falha
- **WHEN** o funcionário 10060 falha no passo `REMOVER_SETOR`, alvo 993, status 403
- **THEN** o item dele em `resultados` tem `user_id` 10060, `status` `FALHA`, `passo_falha` `REMOVER_SETOR`, `alvo_id` 993, `status_http` 403 e `erro` com a mensagem resumida

#### Scenario: Item não processado
- **WHEN** a execução é interrompida antes do funcionário 10061
- **THEN** o item dele tem `status` `NAO_PROCESSADO` e os campos de falha nulos, e `execucao.interrompida` é `true`

#### Scenario: Ambiente identificado
- **WHEN** `DOMINIO_URL` é `https://gerencia.exemplo`
- **THEN** `execucao.ambiente` é `https://gerencia.exemplo` (só origem, sem caminho nem credencial)

### Requirement: Relatório sem credenciais e com acesso restrito
O relatório MUST NOT conter os valores de `TOKEN_ACESSO`, `X_AUTH_BRISANET`, cookie ou headers. O arquivo e o diretório SHALL ser legíveis só pelo usuário que executou o script.

#### Scenario: Conteúdo inspecionado
- **WHEN** o relatório de uma execução com falhas HTTP é inspecionado
- **THEN** ele não contém os valores de `TOKEN_ACESSO` nem de `X_AUTH_BRISANET`

#### Scenario: Permissões
- **WHEN** o relatório é gravado em sistema POSIX
- **THEN** o arquivo tem permissão 0600 e `output/relatorios/` tem 0700

### Requirement: Relatório mesmo com falha de gravação
O sistema SHALL escrever o resumo no console mesmo quando o arquivo de relatório não pode ser gravado. Nesse caso informa que o arquivo não foi salvo e encerra com exit code `2`.

#### Scenario: Disco sem permissão
- **WHEN** a gravação do relatório falha e todos os funcionários foram remanejados
- **THEN** o resumo aparece no console, uma mensagem informa que o relatório não foi salvo e o exit code é 2
