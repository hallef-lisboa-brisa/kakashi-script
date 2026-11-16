---
name: domain-model
description: >-
  Criar, revisar ou orientar os tipos da camada de domínio — modelo, entidade,
  value object — e o contrato (interface, port, protocol) que a infraestrutura
  implementa. Agnóstica de stack: o código concreto vem do binding declarado no
  `./STACK-MAIN.md`. Usar quando o pedido envolver modelo/entidade de domínio,
  tipagem de campo opcional ou nullable, contrato/porta que o repositório
  implementa, separação entre tipo de domínio e DTO de resposta, ou modelagem dos
  dados que voltam do banco e de APIs externas.
---

# Domain Model

## Overview

A camada de domínio declara **o que** o negócio manipula: os tipos de dados e os
contratos que o resto do sistema implementa. É a camada mais interna — ela não
conhece ninguém, e todas as outras podem conhecê-la.

Esta skill é o contrato da camada. Caminhos, sintaxe e idioma da linguagem vivem
no **binding**.

## Passo 0 — Resolver o binding (antes de qualquer código)

1. Ler `./STACK-MAIN.md` e localizar a seção `## Bindings`. Pegar o binding da
   linha desta skill.
2. Carregar `references/bindings/<binding>.md`. **Não escrever código antes de ter
   lido o binding.**
3. Declarar na saída qual binding foi usado (ex.: `binding: go-gin`) — é o que
   torna a execução auditável.
4. Binding indisponível, em qualquer forma → **Falha fechada** (abaixo).
5. `STACK-MAIN.md` sem a seção `## Bindings` (gerado por `setup` ≤ 1.1.0): listar
   `references/bindings/*.md` e cruzar os ids com a tabela `## Stack`. Exatamente
   um casamento → usar e avisar para rodar `/setup` de novo. Zero ou mais de um →
   perguntar ao usuário. **Nunca decidir lendo o código do projeto** — isso
   transforma o legado em padrão.

## Invariantes

- **O domínio não importa framework nem driver de infraestrutura.** Se o tipo
  precisa de um import de HTTP, de driver de banco, de ORM ou de fila para
  compilar, ele não é do domínio.
- **Opcionalidade é expressa pelo sistema de tipos**, não por valor sentinela.
  Zero, string vazia e `false` são valores legítimos — não significam "ausente".
- **Tipo de dados não carrega regra de negócio.** Validação e decisão vivem no
  serviço de domínio ou no caso de uso.
- **Tipo de domínio não é DTO de resposta.** Campo interno não vaza para a API: a
  resposta tem tipo próprio na camada de aplicação, ainda que hoje os campos
  coincidam.
- **A direção da dependência aponta para o domínio.** O contrato é declarado aqui
  e implementado fora; o domínio nunca importa quem o implementa.
- Camada sem teste cobrindo o caminho triste não está pronta — a receita está no
  binding.

## Workflow

1. Identificar os campos, seus tipos e quais são opcionais.
2. Declarar o tipo de domínio no arquivo de modelos da camada.
3. Declarar ou atualizar o contrato com os métodos que a infraestrutura vai
   implementar.
4. Conferir que o serviço de domínio e o repositório satisfazem esse contrato.
5. Conferir que nenhum campo interno vazou para o tipo de resposta da aplicação.

## Falha fechada

Sem binding para a stack deste projeto — porque nenhum existe, porque o id
declarado no `STACK-MAIN.md` não tem arquivo, ou porque esta camada ainda não foi
mapeada — **informe e pare**. Não é negociável:

- não escrever uma linha de código;
- não adaptar o binding de outra stack (nem "traduzir" de uma linguagem para
  outra);
- não inferir o padrão a partir do código do projeto;
- não seguir com "faço no genérico e você ajusta depois".

Diga qual binding faltou e como desbloquear: abrir PR em `Brisanet/aicoding`
criando `skills/domain-model/references/bindings/<id>.md` — a skill
`criar-binding` conduz o processo — e, depois do merge,
`npx @brisanet/harness skills-update`. Stack sem binding fica travada de propósito.

## Checklist de revisão

- [ ] Nenhum import de framework, driver ou cliente de infraestrutura no arquivo
      de modelo.
- [ ] Campo opcional distinguível de ausente pelo tipo, sem sentinela.
- [ ] Contrato declarado no domínio e implementado fora dele.
- [ ] Nenhum comportamento de negócio pendurado no tipo de dados.
- [ ] Campo interno não exposto no tipo de resposta.
- [ ] `binding: <id>` declarado na saída.

## References

- `references/bindings/<id>.md` — o binding da stack deste projeto (resolvido no
  Passo 0).
