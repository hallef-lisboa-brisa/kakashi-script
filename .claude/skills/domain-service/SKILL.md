---
name: domain-service
description: >-
  Criar, revisar ou orientar o serviço de domínio — a camada opcional que compõe
  regra de negócio pura sobre o contrato do domínio, sem I/O e sem framework.
  Agnóstica de stack: o código concreto vem do binding declarado no
  `./STACK-MAIN.md`. Usar quando o pedido envolver serviço de domínio, wrapper de
  domínio sobre repositório, injeção do contrato por construtor, composição de
  várias operações do repositório, ou a decisão de ter (ou não) essa camada.
---

# Domain Service

## Overview

O serviço de domínio implementa o contrato do domínio com **regra pura**: decide,
compõe e transforma, sem fazer I/O. É uma camada **opcional** — existe quando há
regra suficiente para justificá-la, e não existe quando o caso de uso apenas
repassaria a chamada ao repositório.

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

- **Camada opcional, e a decisão é explícita.** Sem regra além de repassar ao
  repositório, não crie a camada: o caso de uso chama o repositório direto. Um
  serviço que só delega é indireção sem informação.
- **Nenhum I/O aqui.** Quem toca banco, fila ou rede é a implementação do
  contrato. O serviço de domínio só orquestra o que recebeu.
- **Sem import de framework HTTP, driver de banco ou construtor de query.**
- **A dependência entra pelo construtor, tipada como contrato** — nunca uma
  conexão concreta, nunca um global, nunca um singleton alcançado por dentro.
- **Não duplicar validação que já está no caso de uso.** Regra em dois lugares
  divergem; escolha a camada e deixe só ela.
- **Retorno é tipado.** Nada de tipo dinâmico ou saco de propriedades genérico:
  quem chama precisa saber o que voltou sem inspecionar em runtime.
- Camada sem teste cobrindo o caminho triste não está pronta — a receita está no
  binding.

## Workflow

1. Confirmar que o contrato do domínio já existe e que a regra a implementar
   justifica a camada.
2. Declarar o serviço com a dependência do contrato como campo.
3. Expor o construtor que recebe o contrato e devolve o contrato.
4. Implementar cada método: regra pura primeiro, delegação depois.
5. Confirmar que a implementação de infraestrutura satisfaz o mesmo contrato.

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
criando `skills/domain-service/references/bindings/<id>.md` — a skill
`criar-binding` conduz o processo — e, depois do merge,
`npx @brisanet/harness skills-update`. Stack sem binding fica travada de propósito.

## Checklist de revisão

- [ ] A camada se justifica: há regra, não só delegação.
- [ ] Nenhum I/O e nenhum import de framework/driver.
- [ ] Dependência injetada como contrato, pelo construtor.
- [ ] Nenhuma validação duplicada do caso de uso.
- [ ] Retorno tipado, sem tipo dinâmico.
- [ ] `binding: <id>` declarado na saída.

## References

- `references/bindings/<id>.md` — o binding da stack deste projeto (resolvido no
  Passo 0).
