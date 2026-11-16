# STACK-MAIN

> Fonte de verdade da stack do projeto. Gerado pela skill de Setup (ADLC).
> Não editar manualmente sem rodar novamente a skill de Setup.

- **Versão:** 1.0.0
- **Versão da skill de Setup:** 1.5.0
- **Versão do catálogo de stacks:** 1.6.0
- **Tipo de projeto:** Greenfield
- **Configurado em:** 2026-11-16
- **Configurado por:** hallef.vieira

## Perfil

> Eixo acima da stack: decide a trilha, os templates de especificação, os
> validadores e o que "build/teste" significa no gate final. Arquivo sem esta
> seção = `software` em modo `construcao`.

- **Perfil:** software
- **Modo:** construcao

## Stack

| Camada    | Tecnologia             | Skill ADLC responsável                                              | Link/origem da skill | Status |
| --------- | ---------------------- | ------------------------------------------------------------------- | -------------------- | ------ |
| Linguagem | TypeScript (Node.js)   | domain-model, domain-service, use-case, repository, handler, worker | catálogo             | ativo  |
| Backend   | NestJS (Node.js)       | domain-model, domain-service, use-case, repository, handler, worker | catálogo             | ativo  |
| Testes    | Vitest / Jest (NestJS) | domain-model, domain-service, use-case, repository, handler, worker | catálogo             | ativo  |

> Frontend, Banco de dados e Infra / Deploy: não se aplicam a este projeto.

## Bindings

> Qual binding cada skill de camada deve carregar neste projeto. As skills de
> camada leem esta tabela antes de escrever qualquer código; sem a linha, elas
> param e pedem o binding.

| Skill          | Binding       | Arquivo                               |
| -------------- | ------------- | ------------------------------------- |
| domain-model   | node-nestjs   | `references/bindings/node-nestjs.md`  |
| domain-service | node-nestjs   | `references/bindings/node-nestjs.md`  |
| use-case       | node-nestjs   | `references/bindings/node-nestjs.md`  |
| repository     | node-nestjs   | `references/bindings/node-nestjs.md`  |
| handler        | node-nestjs   | `references/bindings/node-nestjs.md`  |
| worker         | node-nestjs   | `references/bindings/node-nestjs.md`  |

## Skills configuradas para o projeto

- [ ] domain-model — entidades e value objects do domínio
- [ ] domain-service — regras de negócio do domínio e contratos (interfaces)
- [ ] use-case — orquestração dos casos de uso da aplicação
- [ ] repository — camada de persistência / adapters de dados
- [ ] handler — entrada HTTP (controllers NestJS)
- [ ] worker — processamento assíncrono / jobs

## Pendências

- Nenhuma.
