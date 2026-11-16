---
name: use-case
description: >-
  Criar, revisar ou orientar casos de uso da camada de aplicação — a operação que
  orquestra validação, repositório/serviço de domínio e transformação, e devolve o
  DTO de resposta. Agnóstica de stack: o código concreto vem do binding declarado
  no `./STACK-MAIN.md`. Usar quando o pedido envolver caso de uso, regra de
  aplicação, business/service da camada de aplicação, orquestração de repositório
  + validação, distinção entre erro de negócio e erro de infraestrutura, ou DTO de
  resposta da operação.
---

# Use Case

## Overview

O caso de uso é **a operação de negócio**: valida a entrada, obtém dados pelo
contrato do domínio, aplica a regra de aplicação, monta a resposta. É a única
camada que conhece o fluxo completo de uma operação — e a que decide o que é erro
de negócio e o que é falha de infraestrutura.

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

- **Não produz resposta de transporte.** O caso de uso não decide status, não
  escreve corpo nem cabeçalho, não conhece o formato do protocolo. Ele devolve
  dados e erro; quem traduz é a camada de entrada.
- **Não toca a fonte de dados diretamente.** Banco, fila e API externa são
  alcançados pelo contrato do domínio ou pelo repositório, nunca por cliente
  instanciado aqui.
- **Erro de negócio e erro de infraestrutura são distinguíveis por quem chama.**
  O mapeador de erro da camada de entrada depende dessa distinção para escolher a
  resposta — se os dois chegam iguais, todo problema vira o mesmo status.
- **Nenhum erro é ignorado, e cada um interrompe o fluxo no ponto onde ocorre.**
  Sem "segue e vê no fim".
- **Valor ausente é caminho triste explícito.** Antes de usar o que voltou da
  fonte de dados, checar ausência — "não encontrado" é resultado previsto, não
  acidente.
- **A resposta é um tipo próprio da aplicação**, não o tipo de domínio cru: é o
  que impede um campo interno de aparecer na API por acidente.
- Camada sem teste cobrindo caminho feliz **e cada caminho triste** não está
  pronta — a receita está no binding.

## Workflow

1. Nomear a operação (verbo + recurso) e definir sua assinatura.
2. Declarar o tipo de resposta da aplicação.
3. Implementar o fluxo: validar entrada → obter dependência → chamar
   repositório/serviço com interrupção em erro → checar ausência → transformar →
   devolver.
4. Classificar cada erro do fluxo como de negócio ou de infraestrutura, com
   contexto para o segundo caso.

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
criando `skills/use-case/references/bindings/<id>.md` — a skill `criar-binding`
conduz o processo — e, depois do merge, `npx @brisanet/harness skills-update`.
Stack sem binding fica travada de propósito.

## Checklist de revisão

- [ ] Nenhuma decisão de transporte (status, corpo, cabeçalho) no caso de uso.
- [ ] Acesso a dados só pelo contrato do domínio / repositório.
- [ ] Erro de negócio distinguível de erro de infraestrutura no retorno.
- [ ] Todo erro interrompe o fluxo; nenhum descartado.
- [ ] Ausência checada antes do uso do dado.
- [ ] Resposta em tipo próprio da aplicação.
- [ ] Teste cobrindo o caminho feliz e cada caminho triste.
- [ ] `binding: <id>` declarado na saída.

## References

- `references/bindings/<id>.md` — o binding da stack deste projeto (resolvido no
  Passo 0).
