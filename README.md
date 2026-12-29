# Onboarded

Onboarded builds a **context graph** of a company — code, pull requests, tickets, documents and the public web — and turns it into onboarding material: a Script, a narrated animated video, a web page and a button to ask.

It started as a personal tool. At every company I joined I lost weeks working out what the business actually does, because onboarding either did not exist or was a folder of stale documents. So you install Onboarded at the company you have just joined, point it at the sources that company already has, and let it onboard you (ADRs 0017 and 0018).

Two rules shape everything else: every link in the graph points at the Snippet that proves it, and nothing company-specific lives in this repository — each company keeps its own configuration, secrets and data in a separate private installation.

Milestones done:

- **M1**: Sources, Researcher and the graph in Postgres with pgvector, plus an MCP server to inspect all of it.
- **M2**: Request → Trail → Script → Reviewers, still as text (Markdown with notes linking to each Snippet).
- **M3**: Chapter videos with Remotion, narration and Scene reuse.

> The docs under `docs/` are written in Portuguese; the code uses the English name of every domain term, as listed in the glossary.

## Where things are

- [`docs/GRILLS.md`](docs/GRILLS.md): the map of the grill series (0 to 13) and what each one decided. Start here.
- [`docs/grills/`](docs/grills/): the decisions of each grill, numbered (the "decisão N" cited across the code).
- [`docs/adr/`](docs/adr/): the ADRs (0001 to 0021).
- [`docs/GLOSSARY.md`](docs/GLOSSARY.md): the domain vocabulary and the English name the code uses for each term (decision 68).
- [`docs/referencias/`](docs/referencias/): supporting research (Unblocked, graph databases, video tooling).
- [`demos/`](demos/): reference videos (M3 Scenes and the three style prototypes, with their Remotion source). See [`demos/README.md`](demos/README.md).
- [`CLAUDE.md`](CLAUDE.md): the rules of this codebase, for whoever (or whatever) touches it.

## Running it

Requirements: Node 22, pnpm 10, Docker and [Claude Code](https://claude.com/claude-code) signed in to your account (`claude` in the terminal). For video (M3), ffmpeg as well.

```bash
git clone https://github.com/GuiPimenta-Dev/all-aboard.git
cd all-aboard
corepack enable                           # brings pnpm at the version in package.json
pnpm install
cp .env.example .env                      # tokens for the Sources you use
cp onboarded.example.yaml onboarded.yaml  # Organization and Sources
docker compose --env-file .env -f deploy/docker-compose.yml up -d postgres redis

pnpm cli scan --research   # scans the Sources, extracts Concepts, runs the Researcher
pnpm cli stats
pnpm cli search "media plan"
```

If 5432 or 6379 are taken on your machine, set `POSTGRES_PORT`/`REDIS_PORT` in `.env` and adjust `DATABASE_URL`/`REDIS_URL`. For `pnpm test`, create the `onboarded_test` database and export `.env` first (`set -a; . ./.env; set +a`), because turbo does not read the file.

`pnpm cli scan --no-concepts` does ingestion and vectors only, without calling the LLM: useful to check your Sources before spending your subscription.

To leave it running with an hourly scan and a weekly Researcher:

```bash
pnpm dev:api      # API at http://127.0.0.1:3000 (OpenAPI at /openapi.json) and MCP at /mcp
pnpm dev:worker   # BullMQ jobs
```

## Learning (M2)

```bash
pnpm cli welcome --yes                            # Welcome Trail: company → product → your Team's Concepts
pnpm cli ask "how does trafficking a media plan work?"   # builds the Trail (draft)
pnpm cli trail <trailId> --remove <chapterId>     # adjust before generating
pnpm cli generate <trailId>                       # generates every Chapter (Script + 4 Reviewers)
pnpm cli chapter <chapterId>                      # read it in Markdown and mark it as seen
pnpm cli confused <chapterId> --trail <trailId> --note "didn't get X"   # becomes a Request and adds Chapters
pnpm cli outdated                                 # triage of Chapters whose Snippets changed
```

Over the API: `POST /requests`, `GET /trails/:id`, `PATCH /trails/:id`, `POST /trails/:id/generate`, `GET /chapters/:id`, `POST /chapters/:id/feedback`, `POST /trails/welcome`. Over MCP: `request_trail`, `list_trails`, `get_trail`, `generate_trail`, `read_chapter`.

How a Chapter is born:

1. **Trail** (decision 29): the LLM picks the Concepts of the Request; the graph adds the prerequisites you have not seen yet and orders them. Chapters already generated in the same language are reused. The language covers everything the Chapter shows: the prose comes from the LLM, and the fixed labels (sections, "does this make sense?", Markdown) exist in Portuguese, English and Spanish; any other language falls back to English. A subject with no Source: the Researcher tries on the spot, and if it finds nothing the Trail says "we have no Source about this".
2. **Script** (decision 32): why it matters → the Concept → how it shows up in the code and day to day → common mistakes → what you need to be able to say. Every claim cites Snippets; without proof, it goes.
3. **Reviewers** (ADR 0011): fidelity, freshness and conflicts, teaching, and sensitivity. Up to 3 rewrites; whatever does not pass becomes a declared gap.
4. **Freshness** (ADR 0008): each citation stores a snapshot of its Snippet. If the Snippet changes, triage decides whether it matters; if it does, the Chapter is regenerated in every language and, until then, carries a "this changed" notice.

## Video (M3)

Every finished Chapter becomes a video (~5 min) made of Scenes from the Scene Library (`packages/cenas`: title, definition, slide, flow, table, timeline, system, comparison, checkpoint), rendered with Remotion (ADR 0020) and narrated with ElevenLabs.

```bash
pnpm cli brand                 # reads the company site and saves colors/font/logo to DATA_DIR/brand.json (+ preview)
pnpm cli video <chapterId>     # plans the Scenes, narrates, renders and assembles the MP4
pnpm cli cost                  # cost per Chapter: narrated characters, LLM and render seconds
pnpm dev:render                # render worker (the main worker enqueues after each Chapter)
```

- **Scenes** (ADR 0010): the LLM picks the type and fills in the data; Zod validates it. No code on screen (ADR 0021): the `system` Scene shows who talks to whom, drawn with the closed `ICONS` library painted in the brand colors. An invalid Scene falls back to a plain slide, and a Script claim that was left out gets a slide at the end.
- **Reuse** (decision 47): each Scene has a hash (type + data + narration + voice + theme). When a Chapter is regenerated, only the Scenes that changed are narrated and rendered again.
- **Voice**: `brand.voices` in `onboarded.yaml` picks the voice per language. Videos are always narrated with ElevenLabs: without `ELEVENLABS_API_KEY` in `.env`, video is off (Chapter text keeps working).
- **Files**: under `DATA_DIR/media`, served by the API at `/media` (with Range, for the player). With `media.storage: s3` they go to S3/MinIO (`--profile s3` in Compose).
- **Chrome and ffmpeg** are required to render. If Remotion cannot download its own Chrome, point `CHROME_EXECUTABLE` at an installed Chrome/Chromium.

`GET /chapters/:id` returns the video (URL, duration and the start of each Scene), and the MCP `read_chapter` adds the link.

## Web app (M4)

```bash
pnpm dev:api   # the API has to be up
pnpm dev:web   # http://127.0.0.1:5173
```

Outside development the API serves the web app itself: run `pnpm --filter @onboarded/web build` once and the page is at `http://127.0.0.1:3000/` (the Compose image already ships it built).

- **Request → Trail**: write what you want to understand and pick the language (kept in the browser); the Trail shows each Chapter being made (Script, Reviewers, Scenes, narration, render). While it is a draft you can drop Chapters before generating; when it is ready, the browser tells you.
- **Chapter**: the video with its list of Scenes (click to skip) and captions off by default, plus the page to consult later (ADR 0009): the same Scenes drawn by the video's own components, the Script with a link to each Snippet, the gaps and search.
- "I didn't get it" becomes a Request and adds Chapters to the Trail.
- **Checkpoints** (decision 39): the video stops at the end of every "does this make sense?". "Not yet" offers to replay that part, to watch the prerequisite Chapter of the Trail first, or to ask.
- **Measured use** (decision 42): the player counts, per Scene, how many visits reached it, pauses, rewinds, Questions and "not yet". It never stores who did it. The Chapter shows visits, how many reach the end and where most people stop; Questions are kept on the Chapter.
- **Ask** pauses the video and answers briefly, using only cited Snippets and what the fidelity Reviewer confirmed, knowing which part of the Chapter you are in (decisions 38 and 47). A big question can become a Request. Over MCP: `ask_chapter`.

## Inspecting the graph over MCP

In Claude Code:

```bash
# with the API running
claude mcp add --transport http onboarded http://127.0.0.1:3000/mcp
# or without the API, over stdio (read only)
claude mcp add onboarded -- pnpm --silent --dir /path/to/onboarded mcp
```

Graph tools: `graph_stats`, `list_sources`, `search`, `find_nodes`, `list_nodes`, `get_node` (links with the Snippet that proves each one), `get_snippet`, `concept_map` (Concepts in prerequisite order), `trigger_scan` and `trigger_research`.

## What M1 does

1. **Sources** (`packages/fontes`): GitHub, GitLab and Azure DevOps (shallow clone + merged PRs; on Azure, Boards work items too), Jira, Linear and Confluence. Secret files are skipped and keys become `[removido]` (decision 80).
2. **Graph** (`packages/grafo`): nodes (Concept, Team, Module, PR, Ticket, Document, Public page, Person only indirectly), links, and **Snippets** with a stable version (file and lines at a commit, ticket revision, document version). Every link points at the Snippet that proves it.
3. **Modules and Teams**: folders with a manifest become Modules; CODEOWNERS links Teams to Modules.
4. **Concepts** (ADR 0005): the LLM extracts domain Concepts citing the Snippet that explains or implements them; without proof, the Concept is dropped. Synonyms are merged (decision 28) and prerequisites linked, without cycles (decision 27).
5. **Researcher** (ADR 0006): `claude -p` with WebSearch and WebFetch researches the company, its market and the internal terms nobody explained. Public pages are flagged as such, and an internal Source always wins (decision 19).
6. **Hybrid search**: pgvector (local embeddings, ADR 0019) + text, combined with Reciprocal Rank Fusion.
7. **Freshness**: scheduled scans; whatever disappeared from the Source is deleted (decision 83); extraction only runs again on nodes whose Snippets changed, and every LLM task records the prompt version (decision 72).

## Layout

```
apps/
  api/          Fastify + MCP (HTTP and stdio)
  worker/       BullMQ jobs and the CLI
  worker-render/ render queue: narrates, renders and assembles the videos
packages/
  domain/       entities and ports, no dependencies (ADR 0015)
  grafo/        Drizzle + Postgres/pgvector (GraphRepository adapter)
  fontes/       connectors and M1 use cases
  pipeline/     use cases: Request → Trail → Script → Reviewers, freshness, video
  cenas/        Scene Library (React + Zod), Remotion and ffmpeg
  llm/          `claude -p` adapter, typed tasks with versioned prompts in prompts/, embeddings
  container/    composition root: wires ports to adapters
  shared/       env, onboarded.yaml, logger, secret stripping
deploy/         docker-compose.yml and Dockerfile
docs/           grills, ADRs, glossary and references
demos/          reference videos and style prototypes (outside the workspace)
```

## Tests

```bash
pnpm test        # unit + end to end against a real Postgres (onboarded_test database)
pnpm lint && pnpm typecheck
```

The end-to-end tests (`apps/api/test/m1.e2e.test.ts` and `m2.e2e.test.ts`) use a local git repository as a Source and a fake LLM, and cover M1 (ingestion, secrets, Concepts, Researcher, deletion) through M2 (Trail, reuse, Reviewers, gaps, welcome, freshness, "still confused"), plus the API and MCP routes. Point `DATABASE_URL_TEST` at another database if you need to; it drops the schema on every run.

## Running everything in containers

```bash
claude setup-token   # long-lived token for your subscription; put it in CLAUDE_CODE_OAUTH_TOKEN in .env
docker compose -f deploy/docker-compose.yml --profile app up -d --build
```

## License

[Apache 2.0](LICENSE). © 2026 Guilherme Pimenta.
