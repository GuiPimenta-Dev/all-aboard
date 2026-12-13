# Onboarded

Monta um **Grafo de contexto** de uma empresa (código, PRs, tickets, documentos e a web pública) para gerar material de onboarding. Projeto pessoal: você instala na empresa onde acabou de entrar para se onboardar (ADRs 0017 e 0018).

Este repositório está no **M1**: Fontes, Pesquisador e grafo em Postgres com pgvector, com um servidor MCP para inspecionar tudo. As decisões estão em [`docs/`](docs/) (`GRILLS.md`, `grills/`, `adr/`, `GLOSSARY.md`).

## Como rodar

Pré-requisitos: Node 22, pnpm 10, Docker e o [Claude Code](https://claude.com/claude-code) logado na sua conta (`claude` no terminal).

```bash
pnpm install
cp .env.example .env                    # tokens das Fontes que você usar
cp onboarded.example.yaml onboarded.yaml  # Organização e Fontes
docker compose -f deploy/docker-compose.yml up -d postgres redis

pnpm cli scan --research   # varre as Fontes, extrai Conceitos, roda o Pesquisador
pnpm cli stats
pnpm cli search "media plan"
```

`pnpm cli scan --no-concepts` faz só a ingestão e os vetores, sem chamar a LLM: bom para conferir as Fontes antes de gastar a assinatura.

Para deixar rodando com a varredura de hora em hora e o Pesquisador semanal:

```bash
pnpm dev:api      # API em http://127.0.0.1:3000 (OpenAPI em /openapi.json) e MCP em /mcp
pnpm dev:worker   # jobs no BullMQ
```

## Inspecionar o grafo pelo MCP

No Claude Code:

```bash
# com a API rodando
claude mcp add --transport http onboarded http://127.0.0.1:3000/mcp
# ou sem API, por stdio (só leitura)
claude mcp add onboarded -- pnpm --silent --dir /caminho/do/onboarded mcp
```

Ferramentas: `graph_stats`, `list_sources`, `search`, `find_nodes`, `list_nodes`, `get_node` (ligações com o Trecho que prova cada uma), `get_snippet`, `concept_map` (Conceitos em ordem de pré-requisito), `trigger_scan` e `trigger_research`.

## O que o M1 faz

1. **Fontes** (`packages/fontes`): GitHub, GitLab e Azure DevOps (clone raso + PRs mergeados; no Azure também os work items do Boards), Jira, Linear e Confluence. Arquivos de segredo são pulados e chaves viram `[removido]` (decisão 80).
2. **Grafo** (`packages/grafo`): nós (Conceito, Time, Módulo, PR, Ticket, Documento, Página pública, Pessoa só por dentro), ligações e **Trechos** com versão estável (arquivo e linhas no commit, revisão do ticket, versão do doc). Toda ligação aponta o Trecho que a prova.
3. **Módulos e Times**: pastas com manifesto viram Módulos; o CODEOWNERS liga Times aos Módulos.
4. **Conceitos** (ADR 0005): a LLM extrai Conceitos de domínio citando o Trecho que os explica ou implementa; sem prova, o Conceito é descartado. Sinônimos são fundidos (decisão 28) e pré-requisitos ligados, sem ciclos (decisão 27).
5. **Pesquisador** (ADR 0006): `claude -p` com WebSearch e WebFetch pesquisa a empresa, o mercado e os termos internos sem explicação. Páginas públicas ficam marcadas, e Fonte interna sempre vence (decisão 19).
6. **Busca híbrida**: pgvector (embeddings locais, ADR 0019) + texto, combinados por Reciprocal Rank Fusion.
7. **Frescor**: varredura agendada; o que sumiu da Fonte é apagado (decisão 83); a extração só roda de novo nos nós cujos Trechos mudaram, e cada tarefa de LLM grava a versão do prompt (decisão 72).

## Estrutura

```
apps/
  api/          Fastify + MCP (HTTP e stdio)
  worker/       jobs BullMQ e a CLI
packages/
  domain/       entidades e portas, sem dependências (ADR 0015)
  grafo/        Drizzle + Postgres/pgvector (adaptador do GraphRepository)
  fontes/       conectores e casos de uso do M1
  llm/          adaptador `claude -p`, tarefas tipadas com prompts versionados em prompts/, embeddings
  container/    raiz de composição: liga portas a adaptadores
  shared/       env, onboarded.yaml, logger, remoção de segredos
deploy/         docker-compose.yml e Dockerfile
docs/           grills, ADRs e glossário
```

`web/`, `worker-render/`, `pipeline/` e `cenas/` (decisão 64) entram no M2 e no M3.

## Testes

```bash
pnpm test        # unidade + ponta a ponta com Postgres real (banco onboarded_test)
pnpm lint && pnpm typecheck
```

O teste ponta a ponta (`apps/api/test/m1.e2e.test.ts`) usa um repositório git local como Fonte e uma LLM falsa, e cobre ingestão, idempotência, segredos, busca, Conceitos, fusão, pré-requisitos, Pesquisador, remoção e as rotas da API e do MCP. Aponte `DATABASE_URL_TEST` para outro banco se precisar; ele apaga o schema a cada execução.

## Rodar tudo em containers

```bash
claude setup-token   # gera um token longo da sua assinatura; ponha em CLAUDE_CODE_OAUTH_TOKEN no .env
docker compose -f deploy/docker-compose.yml --profile app up -d --build
```
