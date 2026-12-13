# Onboarded

- Leia `docs/GLOSSARY.md` antes de nomear qualquer coisa: o código usa só os nomes em inglês de lá (decisão 68). Docs e mensagens ao usuário em português.
- Arquitetura hexagonal leve (ADR 0015): `packages/domain` não importa nada; `grafo`, `fontes` e `llm` só importam `domain` e `shared`; só `packages/container` e os apps ligam portas a adaptadores. O ESLint barra o resto.
- Toda chamada de LLM é uma tarefa tipada em `packages/llm/src/tasks` com prompt em `packages/llm/prompts/*.md`. Mudou o texto do prompt, suba o `version:` da primeira linha.
- Erros esperados são valores (`Result`), não exceções. Todo job pode rodar de novo sem duplicar nada.
- Toda ligação do grafo aponta o Trecho que a prova. Sem prova, não entra.
- Mudou o schema (`packages/grafo/src/schema.ts`)? `pnpm db:generate` e commite a migração.
- Antes de commitar: `pnpm lint && pnpm typecheck && pnpm test`.
