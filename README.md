# Onboarded

Monta um **Grafo de contexto** de uma empresa (código, PRs, tickets, documentos e a web pública) para gerar material de onboarding. Projeto pessoal: você instala na empresa onde acabou de entrar para se onboardar (ADRs 0017 e 0018).

Marcos prontos:

- **M1**: Fontes, Pesquisador e grafo em Postgres com pgvector, com um servidor MCP para inspecionar tudo.
- **M2**: Pedido → Trilha → Roteiro → Revisores, ainda em texto (Markdown com notas que levam a cada Trecho).
- **M3**: vídeo dos Capítulos com Remotion, narração e reaproveitamento de Cenas.

## Onde está cada coisa

- [`docs/GRILLS.md`](docs/GRILLS.md): o mapa da série de grills (0 a 13) e o que cada um decidiu. Comece por aqui.
- [`docs/grills/`](docs/grills/): as decisões de cada grill, numeradas (as "decisões N" citadas no código).
- [`docs/adr/`](docs/adr/): os ADRs (0001 a 0021).
- [`docs/GLOSSARY.md`](docs/GLOSSARY.md): o vocabulário do domínio e o nome em inglês que o código usa para cada termo (decisão 68).
- [`docs/referencias/`](docs/referencias/): pesquisas de apoio (Unblocked, bancos de grafo, ferramentas de vídeo).
- [`demos/`](demos/): vídeos de referência (Cenas do M3 e os três protótipos de estilo, com o fonte Remotion). Veja [`demos/README.md`](demos/README.md).
- [`CLAUDE.md`](CLAUDE.md): as regras do código para quem (ou o que) for mexer nele.

## Como rodar

Pré-requisitos: Node 22, pnpm 10, Docker e o [Claude Code](https://claude.com/claude-code) logado na sua conta (`claude` no terminal). Para o vídeo (M3), também ffmpeg.

```bash
git clone https://github.com/GuiPimenta-Dev/all-aboard.git
cd all-aboard
corepack enable                         # traz o pnpm na versão do package.json
pnpm install
cp .env.example .env                    # tokens das Fontes que você usar
cp onboarded.example.yaml onboarded.yaml  # Organização e Fontes
docker compose --env-file .env -f deploy/docker-compose.yml up -d postgres redis

pnpm cli scan --research   # varre as Fontes, extrai Conceitos, roda o Pesquisador
pnpm cli stats
pnpm cli search "media plan"
```

Se 5432 ou 6379 já estiverem ocupadas na sua máquina, defina `POSTGRES_PORT`/`REDIS_PORT` no `.env` e ajuste `DATABASE_URL`/`REDIS_URL`. Para `pnpm test`, crie o banco `onboarded_test` e exporte o `.env` antes (`set -a; . ./.env; set +a`), porque o turbo não lê o arquivo.

`pnpm cli scan --no-concepts` faz só a ingestão e os vetores, sem chamar a LLM: bom para conferir as Fontes antes de gastar a assinatura.

Para deixar rodando com a varredura de hora em hora e o Pesquisador semanal:

```bash
pnpm dev:api      # API em http://127.0.0.1:3000 (OpenAPI em /openapi.json) e MCP em /mcp
pnpm dev:worker   # jobs no BullMQ
```

## Aprender (M2)

```bash
pnpm cli welcome --yes                            # Trilha de boas-vindas: empresa → produto → Conceitos do seu Time
pnpm cli ask "como funciona o trafficking de um media plan?"   # monta a Trilha (rascunho)
pnpm cli trail <trailId> --remove <capítuloId>    # ajusta antes de gerar
pnpm cli generate <trailId>                       # gera todos os Capítulos (Roteiro + 4 Revisores)
pnpm cli chapter <capítuloId>                     # lê em Markdown e marca como visto
pnpm cli confused <capítuloId> --trail <trailId> --note "não entendi X"   # vira Pedido e acrescenta Capítulos
pnpm cli outdated                                 # triagem dos Capítulos cujos Trechos mudaram
```

Pela API: `POST /requests`, `GET /trails/:id`, `PATCH /trails/:id`, `POST /trails/:id/generate`, `GET /chapters/:id`, `POST /chapters/:id/feedback`, `POST /trails/welcome`. Pelo MCP: `request_trail`, `list_trails`, `get_trail`, `generate_trail`, `read_chapter`.

Como um Capítulo nasce:

1. **Trilha** (decisão 29): a LLM escolhe os Conceitos do Pedido; o grafo acrescenta os pré-requisitos que você ainda não viu e ordena. Capítulos prontos no mesmo idioma são reaproveitados. O idioma vale para tudo o que o Capítulo mostra: o texto vem da LLM e os rótulos fixos (seções, "faz sentido?", Markdown) existem em português, inglês e espanhol; outro idioma cai no inglês. Assunto sem Fonte: o Pesquisador tenta na hora; se não achar, a Trilha diz "não temos Fonte sobre isto".
2. **Roteiro** (decisão 32): por que importa → o Conceito → como aparece no código e no dia a dia → erros comuns → o que você precisa saber dizer. Toda afirmação cita Trechos; sem prova, sai.
3. **Revisores** (ADR 0011): fidelidade, atualidade e conflitos, didática e sensibilidade. Até 3 reescritas; o que não passar vira lacuna declarada.
4. **Frescor** (ADR 0008): cada citação guarda a foto do Trecho. Se ele muda, a triagem decide se importa; se importa, o Capítulo é refeito em todos os idiomas e, até lá, mostra o aviso "isto mudou".

## Vídeo (M3)

Cada Capítulo pronto vira um vídeo (~5 min) feito de Cenas da Biblioteca (`packages/cenas`: título, definição, slide, fluxo, tabela, linha do tempo, sistema, comparação, checkpoint), renderizadas com Remotion (ADR 0020) e narradas com ElevenLabs.

```bash
pnpm cli brand                 # lê o site da empresa e salva cores/fonte/logo em DATA_DIR/brand.json (+ prévia)
pnpm cli video <capítuloId>    # planeja as Cenas, narra, renderiza e monta o MP4
pnpm cli cost                  # custo por Capítulo: caracteres narrados, LLM e segundos de render
pnpm dev:render                # worker de render (o worker principal enfileira após cada Capítulo)
```

- **Cenas** (ADR 0010): a LLM escolhe o tipo e preenche os dados; o Zod valida. Nada de código na tela (ADR 0021): a Cena `system` mostra quem fala com quem, com ilustrações da Biblioteca fechada `ICONS` pintadas nas cores da marca. Cena inválida vira slide simples, e afirmação do Roteiro que ficou de fora ganha um slide no fim.
- **Reaproveitamento** (decisão 47): cada Cena tem um hash (tipo + dados + narração + voz + tema). Ao refazer um Capítulo, só as Cenas que mudaram são narradas e renderizadas de novo.
- **Voz**: `brand.voices` no `onboarded.yaml` escolhe a voz por idioma. Os vídeos são sempre narrados com ElevenLabs: sem `ELEVENLABS_API_KEY` no `.env`, o vídeo fica desligado (o texto dos Capítulos continua funcionando).
- **Arquivos**: em `DATA_DIR/media`, servidos pela api em `/media` (com Range, para o player). Com `media.storage: s3` vão para S3/MinIO (`--profile s3` no Compose).
- **Chrome e ffmpeg** são necessários para renderizar. Se a Remotion não conseguir baixar o Chrome dela, aponte `CHROME_EXECUTABLE` para um Chrome/Chromium instalado.

`GET /chapters/:id` traz o vídeo (URL, duração e início de cada Cena) e o MCP `read_chapter` acrescenta o link.

## Web app (M4)

```bash
pnpm dev:api   # a API precisa estar no ar
pnpm dev:web   # http://127.0.0.1:5173
```

Fora do desenvolvimento, a própria API serve o web app: `pnpm --filter @onboarded/web build` uma vez, e a página fica em `http://127.0.0.1:3000/` (a imagem do Compose já vem com ele construído).

- **Pedido → Trilha**: escreva o que quer entender e escolha o idioma (fica guardado no navegador); a Trilha mostra cada Capítulo sendo feito (Roteiro, Revisores, Cenas, narração, render). Em rascunho dá para tirar Capítulos antes de gerar; quando fica pronta, o navegador avisa.
- **Capítulo**: o vídeo com a lista de Cenas (clique para pular) e legendas desligadas por padrão, e a página para consultar (ADR 0009): as mesmas Cenas desenhadas pelos componentes do vídeo, o Roteiro com o link de cada Trecho, as lacunas e a busca.
- "Não entendi" vira Pedido e acrescenta Capítulos à Trilha.
- **Checagens** (decisão 39): o vídeo para no fim de cada "faz sentido?". "Ainda não" oferece rever a parte, ver antes o Capítulo pré-requisito da Trilha ou perguntar. Sem quiz.
- **Uso medido** (decisão 42): o player soma, por Cena, quantas visitas chegaram até ela, pausas, voltas, Dúvidas e "ainda não". Nunca guarda quem fez. O Capítulo mostra visitas, quantas chegam ao fim e onde mais gente para; as Dúvidas ficam guardadas no Capítulo.
- **Perguntar** pausa o vídeo e responde curto, só com Trechos citados e o que o Revisor de fidelidade confirmou, sabendo em que parte do Capítulo você está (decisões 38 e 47). Dúvida grande pode virar Pedido. Pelo MCP: `ask_chapter`.

## Inspecionar o grafo pelo MCP

No Claude Code:

```bash
# com a API rodando
claude mcp add --transport http onboarded http://127.0.0.1:3000/mcp
# ou sem API, por stdio (só leitura)
claude mcp add onboarded -- pnpm --silent --dir /caminho/do/onboarded mcp
```

Ferramentas do grafo: `graph_stats`, `list_sources`, `search`, `find_nodes`, `list_nodes`, `get_node` (ligações com o Trecho que prova cada uma), `get_snippet`, `concept_map` (Conceitos em ordem de pré-requisito), `trigger_scan` e `trigger_research`.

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
  worker-render/ fila de render: narra, renderiza e monta os vídeos
packages/
  domain/       entidades e portas, sem dependências (ADR 0015)
  grafo/        Drizzle + Postgres/pgvector (adaptador do GraphRepository)
  fontes/       conectores e casos de uso do M1
  pipeline/     casos de uso: Pedido → Trilha → Roteiro → Revisores, frescor, vídeo
  cenas/        Biblioteca de Cenas (React + Zod), Remotion e ffmpeg
  llm/          adaptador `claude -p`, tarefas tipadas com prompts versionados em prompts/, embeddings
  container/    raiz de composição: liga portas a adaptadores
  shared/       env, onboarded.yaml, logger, remoção de segredos
deploy/         docker-compose.yml e Dockerfile
docs/           grills, ADRs, glossário e referências
demos/          vídeos de referência e protótipos de estilo (fora do workspace)
```

`web/` (decisão 64) entra no M4.

## Testes

```bash
pnpm test        # unidade + ponta a ponta com Postgres real (banco onboarded_test)
pnpm lint && pnpm typecheck
```

Os testes ponta a ponta (`apps/api/test/m1.e2e.test.ts` e `m2.e2e.test.ts`) usam um repositório git local como Fonte e uma LLM falsa, e cobrem do M1 (ingestão, segredos, Conceitos, Pesquisador, remoção) ao M2 (Trilha, reaproveitamento, Revisores, lacunas, boas-vindas, frescor, "ainda confuso"), mais as rotas da API e do MCP. Aponte `DATABASE_URL_TEST` para outro banco se precisar; ele apaga o schema a cada execução.

## Rodar tudo em containers

```bash
claude setup-token   # gera um token longo da sua assinatura; ponha em CLAUDE_CODE_OAUTH_TOKEN no .env
docker compose -f deploy/docker-compose.yml --profile app up -d --build
```
