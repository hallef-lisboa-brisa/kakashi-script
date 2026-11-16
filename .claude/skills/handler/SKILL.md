---
name: handler
description: >-
  Criar, revisar ou orientar a camada de entrada HTTP — handler, controller, rota,
  endpoint: vincula a requisição, delega ao caso de uso e traduz o resultado em
  resposta. Agnóstica de stack: o código concreto vem do binding declarado no
  `./STACK-MAIN.md`. Usar quando o pedido envolver handler/controller, registro de
  rota, vinculação de parâmetro de rota/query/corpo, validação de entrada da API,
  status code, mapeamento de erro para resposta HTTP, ou documentação de endpoint
  (Swagger/OpenAPI).
---

# Handler

## Overview

O handler é **a fronteira de transporte**: transforma uma requisição em chamada de
caso de uso e o resultado em resposta. Ele é fino de propósito — tudo que decide
alguma coisa sobre o negócio está em outra camada.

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

- **Zero regra de negócio.** Validar formato de entrada é transporte; decidir se o
  dado *pode* aquilo é caso de uso.
- **Zero acesso a dados.** O handler não fala com banco, fila nem API externa —
  ele chama o caso de uso.
- **Todo erro sai por um único mapeador erro→resposta.** Nunca montar status e
  corpo de erro à mão em cada handler: dois mapeamentos concorrentes viram duas
  APIs.
- **Falha na vinculação/validação interrompe o fluxo.** Nunca prosseguir com
  entrada inválida "para ver o que acontece".
- **Status é constante nomeada**, não número literal.
- **A documentação da API é gerada a partir do código.** Operação sem anotação não
  entra — cliente que não vê o endpoint não o usa.
- **A rota é registrada pelo mecanismo padrão do projeto**, o que garante os
  middlewares comuns (auditoria, log, autenticação). Rota pendurada fora dele
  passa por baixo desses controles.
- Camada sem teste cobrindo o caminho triste não está pronta — a receita está no
  binding.

## Workflow

1. Declarar a operação de transporte e a documentação de API que a acompanha.
2. Declarar o tipo de entrada e de onde vem cada campo (rota, query, corpo).
3. Vincular e validar a entrada, saindo pelo mapeador de erro se falhar.
4. Delegar ao caso de uso e devolver o resultado com o status adequado.
5. Registrar a rota no roteador do módulo e conferir que ela sobe na aplicação.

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
criando `skills/handler/references/bindings/<id>.md` — a skill `criar-binding`
conduz o processo — e, depois do merge, `npx @brisanet/harness skills-update`.
Stack sem binding fica travada de propósito.

## Checklist de revisão

- [ ] Nenhuma regra de negócio e nenhum acesso a dados no handler.
- [ ] Todo erro sai pelo mapeador único, com interrupção do fluxo.
- [ ] Entrada inválida nunca segue adiante.
- [ ] Status por constante nomeada.
- [ ] Operação documentada e presente na doc gerada.
- [ ] Rota registrada pelo mecanismo padrão, com os middlewares comuns aplicados.
- [ ] Teste cobrindo entrada inválida e erro do caso de uso.
- [ ] `binding: <id>` declarado na saída.

## References

- `references/bindings/<id>.md` — o binding da stack deste projeto (resolvido no
  Passo 0).
