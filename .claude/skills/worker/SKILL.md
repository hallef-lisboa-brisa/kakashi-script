---
name: worker
description: >-
  Criar, revisar ou orientar workers — processo de background, job agendado,
  script de processamento em lote que roda fora do servidor HTTP. Agnóstica de
  stack: o código concreto vem do binding declarado no `./STACK-MAIN.md`. Usar
  quando o pedido envolver worker, cron/agendamento, processamento em lote,
  consumidor de fila, script que acessa o banco sem expor endpoint, ou o
  empacotamento e o deploy dessa unidade.
---

# Worker

## Overview

O worker é uma **unidade de execução autônoma**: ela acorda por agendamento (ou
por evento), processa um lote e dorme. Não tem requisição para responder, então
não tem quem reporte o erro — o que torna log estruturado e resiliência por item
parte do contrato, não refinamento.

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

- **O worker é autônomo.** Não importa código do servidor HTTP: ele sobe, roda e
  cai sozinho, e um deploy do servidor não deve poder quebrá-lo.
- **Falha de um item não aborta o lote.** Erro por item é logado com o
  identificador do item e o processamento continua. Abortar o lote no primeiro
  erro transforma um registro ruim em parada total.
- **Erro recuperável não derruba o processo.** Encerrar abruptamente só no que
  impede a execução existir (configuração ausente, banco inalcançável na
  inicialização).
- **Log estruturado, com contagem no fim do lote.** Sem ninguém do outro lado da
  requisição, o log é a única evidência de que rodou e do que fez.
- **Configuração e segredo vêm do ambiente**, nunca literais no código.
- **Todo recurso aberto é liberado no encerramento** — conexão, cursor, arquivo.
- **Toda execução é registrada no empacotamento e na orquestração.** Worker que só
  roda na máquina de quem escreveu não está pronto.
- Camada sem teste cobrindo o caminho triste não está pronta — a receita está no
  binding.

## Workflow

1. Criar a unidade de execução isolada do servidor HTTP.
2. Carregar a configuração a partir do ambiente e falhar cedo se ela faltar.
3. Inicializar dependências (log estruturado, conexões) e garantir a liberação
   delas no encerramento.
4. Registrar o agendamento e a função de processamento.
5. Implementar o processamento do lote com isolamento de falha por item e
   contagem final.
6. Empacotar e registrar a execução na orquestração de deploy.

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
criando `skills/worker/references/bindings/<id>.md` — a skill `criar-binding`
conduz o processo — e, depois do merge, `npx @brisanet/harness skills-update`.
Stack sem binding fica travada de propósito.

## Checklist de revisão

- [ ] Nenhum import do código do servidor HTTP.
- [ ] Falha por item logada com identificador, lote continua.
- [ ] Encerramento abrupto só no que impede a execução existir.
- [ ] Log estruturado com contagem no fim do lote.
- [ ] Configuração e segredo vindos do ambiente.
- [ ] Recursos liberados no encerramento.
- [ ] Empacotamento e orquestração atualizados.
- [ ] Teste cobrindo item com falha no meio do lote.
- [ ] `binding: <id>` declarado na saída.

## References

- `references/bindings/<id>.md` — o binding da stack deste projeto (resolvido no
  Passo 0).
