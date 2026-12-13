# Grill 11: Estrutura de pastas e tooling

Status: fechado (13/12/2026).

## Decisões

64. Monorepo com pnpm workspaces e Turborepo:

```
apps/
  api/            Fastify + servidor MCP
  web/            React + Vite
  worker/         ingestão, Pesquisador, Roteiros, Revisores
  worker-render/  narração, gravação de tela, render
packages/
  domain/         entidades e portas, sem dependências (Grill 11b)
  grafo/          modelo e acesso ao Postgres
  fontes/         conectores (GitHub, Jira, docs)
  pipeline/       Pedido → Trilha → Roteiro → Cenas
  cenas/          Biblioteca de cenas
  shared/         tipos e utilitários
docs/             GLOSSARY.md, adr/, grills/
deploy/           docker-compose.yml
```
65. Testes: Vitest para unidade e integração (Postgres e Redis reais em container), mais avaliações de LLM com Pedidos e Roteiros de referência da Monks, rodadas a cada mudança de prompt (afirmações sem prova, reprovações).
66. TypeScript em modo estrito, ESLint e Prettier.
67. CI no GitHub Actions: lint, tipos e testes do que mudou em cada PR; avaliações de LLM só quando prompts ou o pipeline mudam; imagens Docker publicadas a cada versão marcada.
68. Nomes do código em inglês. O GLOSSARY.md traz o nome em inglês de cada termo (_Código_), e o código usa só esses.
