# snapshot-lotacao Specification

## Purpose
Guarda, por execução, a lotação anterior de cada funcionário processado,
para que qualquer remanejamento possa ser auditado e revertido manualmente.

## Requirements

### Requirement: Arquivo por execução
O sistema SHALL gravar o snapshot em `output/snapshots/snapshot-<timestamp>.json`, com um timestamp único por execução (ISO 8601 com `:` trocado por `-`), criando os diretórios se não existirem e nunca sobrescrevendo o arquivo de outra execução.

#### Scenario: Primeira gravação da execução
- **WHEN** a execução iniciada em 2026-11-16T14:30:00 grava o primeiro snapshot e `output/snapshots/` não existe
- **THEN** o diretório é criado e o arquivo `output/snapshots/snapshot-2026-11-16T14-30-00.json` passa a existir

#### Scenario: Execuções distintas
- **WHEN** duas execuções com timestamps diferentes gravam snapshots
- **THEN** cada uma grava no seu próprio arquivo e o arquivo da execução anterior permanece intacto

### Requirement: Conteúdo chaveado por funcionário
O snapshot SHALL ser um objeto JSON chaveado pelo `user_id`, com `departamento_id`, `setores_ids` e `grupos_ids` de cada funcionário consultado na execução.

#### Scenario: Dois funcionários na mesma execução
- **WHEN** os funcionários 10059 e 10060 são consultados na mesma execução
- **THEN** o arquivo contém as chaves `"10059"` e `"10060"`, cada uma com `departamento_id`, `setores_ids` e `grupos_ids`

#### Scenario: Funcionário sem setores nem grupos
- **WHEN** o funcionário consultado não tem setores nem grupos
- **THEN** a entrada dele tem `setores_ids: []` e `grupos_ids: []`

### Requirement: Gravação atômica e incremental
O sistema SHALL regravar o arquivo completo a cada funcionário, de forma atômica (arquivo temporário seguido de renomeação), para que o arquivo seja sempre um JSON válido com todos os funcionários já consultados.

#### Scenario: Interrupção entre funcionários
- **WHEN** a execução é interrompida depois de gravar o snapshot do segundo funcionário
- **THEN** o arquivo é um JSON válido e contém os dois primeiros funcionários

#### Scenario: Falha de escrita
- **WHEN** a escrita do arquivo falha (ex.: diretório sem permissão)
- **THEN** a gravação é reportada como falha a quem a pediu e o arquivo anterior, se existir, permanece íntegro

### Requirement: Snapshot sem credenciais
O snapshot MUST conter apenas dados de lotação e MUST NOT conter token, cookie, header de autenticação nem o domínio com credenciais.

#### Scenario: Conteúdo inspecionado
- **WHEN** o arquivo de snapshot é inspecionado depois de uma execução
- **THEN** ele contém só chaves `user_id` com `departamento_id`, `setores_ids` e `grupos_ids`
