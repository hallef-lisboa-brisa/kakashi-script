---
name: repository
description: >-
  Criar, revisar ou orientar a camada de repositório / adapter de infraestrutura —
  a única que conhece a fonte de dados (banco, API externa, fila) e implementa o
  contrato do domínio. Agnóstica de stack: o código concreto vem do binding
  declarado no `./STACK-MAIN.md`. Usar quando o pedido envolver repositório, DAO,
  adapter, acesso a banco, consulta parametrizada, cliente HTTP de integração
  externa, mapeamento de resultado para tipo de domínio, ou tradução de erro da
  fonte de dados.
---

# Repository

## Overview

O repositório é **a fronteira com o mundo externo**: ele traduz o contrato do
domínio em consulta ao banco ou chamada de API, e traduz o resultado de volta em
tipo de domínio. É a única camada que sabe *onde* o dado mora.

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

- **Nada da fonte de dados atravessa a fronteira.** Nem tipo (cursor, linha,
  resposta HTTP crua), nem erro nativo: quem chama recebe tipo de domínio e erro
  traduzido. Vazar um desses acopla o sistema inteiro ao driver.
- **Consulta sempre parametrizada.** Concatenar valor de entrada no texto da
  consulta é injeção — não é questão de estilo, e não tem exceção "é interno".
- **"Não encontrado" não é falha de infraestrutura.** Distinga explicitamente o
  resultado vazio do erro; tratar os dois igual força quem chama a inspecionar
  mensagem de erro para saber o que aconteceu.
- **Sem regra de negócio e sem validação de entrada** — isso é do caso de uso. O
  repositório assume que recebeu o que foi pedido.
- **Recurso aberto é fechado no mesmo escopo.** Cursor, transação e resposta
  pendente não sobrevivem ao método que os criou.
- **Nenhum erro ignorado**, inclusive na leitura do resultado.
- **Segredo e endereço de serviço vêm da configuração**, nunca literais no código.
- Camada sem teste cobrindo o caminho triste não está pronta — a receita está no
  binding.

## Workflow

1. Confirmar qual contrato do domínio será implementado.
2. Declarar o repositório com as conexões e clientes de que precisa.
3. Expor o construtor que devolve o contrato do domínio.
4. Implementar cada método: montar a consulta parametrizada → executar → mapear
   para o tipo de domínio → traduzir o erro e o caso vazio.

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
criando `skills/repository/references/bindings/<id>.md` — a skill `criar-binding`
conduz o processo — e, depois do merge, `npx @brisanet/harness skills-update`.
Stack sem binding fica travada de propósito.

## Checklist de revisão

- [ ] Nenhum tipo ou erro da fonte de dados no retorno.
- [ ] Toda consulta parametrizada, sem interpolação de entrada.
- [ ] Resultado vazio distinguível de erro.
- [ ] Nenhuma validação ou regra de negócio.
- [ ] Todo recurso aberto fechado no mesmo escopo.
- [ ] Nenhum erro descartado, inclusive na leitura do resultado.
- [ ] Credencial e endereço vindos de configuração.
- [ ] `binding: <id>` declarado na saída.

## References

- `references/bindings/<id>.md` — o binding da stack deste projeto (resolvido no
  Passo 0).
