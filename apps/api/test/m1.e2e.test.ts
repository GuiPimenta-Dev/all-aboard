/**
 * Ponta a ponta do M1 com Postgres + pgvector de verdade, um repositório git local como Fonte
 * e uma LLM falsa: ingestão → vetores → Conceitos → fusão → pré-requisitos → Pesquisador →
 * API e MCP. Precisa de DATABASE_URL_TEST (ou do banco local onboarded_test).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import {
  domainError,
  err,
  ok,
  type LlmPort,
  type LlmRun,
  type LlmTask,
  type Result,
  type ScanResult,
  type Source,
  type SourceConnector,
  type SourceKind,
} from '@onboarded/domain';
import {
  embedPendingSnippets,
  extractConcepts,
  ingestSource,
  linkPrerequisites,
  mergeConcepts,
  runResearcher,
  scanGitRepo,
  type Deps,
} from '@onboarded/fontes';
import { createDb, DrizzleGraphRepository, runMigrations } from '@onboarded/grafo';
import {
  extractConceptsTask,
  HashEmbeddings,
  linkPrerequisitesTask,
  mergeConceptsTask,
  researchTask,
} from '@onboarded/llm';
import { buildServer } from '../src/server.js';
import { GraphQueries } from '../src/queries.js';

const DB_URL =
  process.env.DATABASE_URL_TEST ?? 'postgres://onboarded:onboarded@localhost:5432/onboarded_test';
const logger = { info() {}, warn() {}, error() {}, debug() {} };

// ---------------------------------------------------------------- repositório de exemplo

const work = mkdtempSync(join(tmpdir(), 'onboarded-e2e-'));
const origin = join(work, 'origin');
const write = (path: string, content: string) => {
  mkdirSync(dirname(join(origin, path)), { recursive: true });
  writeFileSync(join(origin, path), content);
};
const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: origin });

const createOrigin = () => {
  mkdirSync(origin, { recursive: true });
  git('init', '-q', '-b', 'main');
  write('README.md', '# Ad Platform\n\nPlataforma de Media Delivery.\n');
  write('package.json', '{"name":"ad-platform"}');
  write('services/trafficking/package.json', '{"name":"trafficking"}');
  write(
    'services/trafficking/src/media-plan.ts',
    'export interface MediaPlan {\n  flights: Flight[];\n}\n\nexport interface Flight {\n  start: Date;\n  end: Date;\n}\n',
  );
  write(
    'docs/glossario.md',
    '# Glossário\n\n## Media plan\n\nUm media plan (MP) reúne os flights de uma campanha.\n\n## Flight\n\nPeríodo em que um anúncio roda.\n',
  );
  write('docs/velho.md', '# Velho\n\nDocumento que vai sumir.\n');
  write('.env', 'SECRET=abc');
  write('CODEOWNERS', '* @acme/plataforma\n/services/trafficking/ @acme/trafficking\n');
  git('add', '-A');
  git('commit', '-qm', 'init');
};

/** Conector de teste: o mesmo scanner git dos conectores reais, clonando de uma pasta local. */
class LocalGitConnector implements SourceConnector {
  readonly kind = 'github' as const;
  async scan(source: Source): Promise<Result<ScanResult>> {
    const prev = source.cursor ? (JSON.parse(source.cursor) as { sha: string }).sha : null;
    const r = await scanGitRepo({
      sourceName: source.name,
      cloneUrl: origin,
      dataDir: join(work, 'data'),
      maxFileBytes: 100_000,
      include: [],
      exclude: [],
      previousSha: prev,
      blobUrl: (p, sha) => `file://${origin}/${p}@${sha}`,
    });
    return ok({
      items: r.items,
      complete: r.unchanged ? null : { kinds: ['module', 'document'], keys: r.keys },
      cursor: JSON.stringify({ sha: r.sha }),
    });
  }
}

/** LLM falsa: responde cada tarefa a partir do material que recebe, como a real faria. */
class FakeLlm implements LlmPort {
  calls: string[] = [];
  async run<I, O, P>(task: LlmTask<I, O, P>, rawInput: I): Promise<Result<LlmRun<O>>> {
    this.calls.push(task.name);
    const parsed = task.input.safeParse(rawInput);
    if (!parsed.success) return err(domainError('fake', 'entrada inválida'));
    const input = parsed.data as Record<string, unknown>;
    let output: unknown;
    if (task.name === 'extract-concepts') {
      const snippets = input.snippets as Array<{ id: string; locator: string; text: string }>;
      const concepts = [];
      const glossary = snippets.find((s) => s.locator.startsWith('docs/glossario.md#media-plan'));
      const flightDoc = snippets.find((s) => s.locator.startsWith('docs/glossario.md#flight'));
      const code = snippets.find((s) => s.locator.includes('media-plan.ts'));
      if (glossary)
        concepts.push({
          name: 'Media plan',
          aliases: ['MP'],
          definition: 'Reúne os flights de uma campanha.',
          evidence: [{ snippetId: glossary.id, relation: 'explains' }],
        });
      if (flightDoc)
        concepts.push({
          name: 'Flight',
          aliases: [],
          definition: 'Período em que um anúncio roda.',
          evidence: [{ snippetId: flightDoc.id, relation: 'explains' }],
        });
      if (code) {
        concepts.push({
          name: 'Plano de mídia',
          aliases: [],
          definition: 'Interface MediaPlan.',
          evidence: [{ snippetId: code.id, relation: 'implements' }],
        });
        concepts.push({
          name: 'Flights',
          aliases: [],
          definition: 'Interface Flight.',
          evidence: [{ snippetId: code.id, relation: 'implements' }],
        });
      }
      // Conceito sem prova válida: precisa ser descartado.
      concepts.push({
        name: 'Inventado',
        aliases: [],
        definition: 'Sem prova.',
        evidence: [{ snippetId: 't999', relation: 'explains' }],
      });
      output = { concepts };
    } else if (task.name === 'merge-concepts') {
      const cs = input.concepts as Array<{ id: string; name: string }>;
      const mp = cs.find((c) => c.name === 'Media plan');
      const pm = cs.find((c) => c.name === 'Plano de mídia');
      output = {
        groups: mp && pm ? [{ keepId: mp.id, mergeIds: [pm.id], canonicalName: 'Media plan' }] : [],
      };
    } else if (task.name === 'link-prerequisites') {
      const cs = input.concepts as Array<{
        id: string;
        name: string;
        snippets: Array<{ id: string }>;
      }>;
      const mp = cs.find((c) => c.name === 'Media plan');
      const fl = cs.find((c) => c.name === 'Flight');
      output = {
        prerequisites:
          mp && fl
            ? [
                {
                  beforeId: fl.id,
                  afterId: mp.id,
                  snippetId: mp.snippets[0]!.id,
                  rationale: 'Um media plan é feito de flights.',
                },
                {
                  beforeId: mp.id,
                  afterId: fl.id,
                  snippetId: mp.snippets[0]!.id,
                  rationale: 'ciclo, deve ser recusado',
                },
              ]
            : [],
      };
    } else if (task.name === 'research-organization') {
      output = {
        pages: [
          {
            url: 'https://acme.example/sobre',
            title: 'Sobre a Acme',
            category: 'company',
            excerpts: [
              {
                text: 'A Acme entrega mídia digital para anunciantes.',
                about: 'o que a empresa faz',
              },
            ],
          },
        ],
        concepts: [
          {
            name: 'Flight',
            aliases: [],
            definition: 'Definição pública que não deve vencer a interna.',
            pageIndex: 0,
            excerptIndex: 0,
          },
          {
            name: 'Anunciante',
            aliases: ['advertiser'],
            definition: 'Quem compra mídia.',
            pageIndex: 0,
            excerptIndex: 0,
          },
        ],
      };
    }
    const out = task.output.safeParse(output);
    if (!out.success)
      return err(domainError('fake', `saída inválida em ${task.name}`, out.error.issues));
    return ok({
      output: out.data,
      task: task.name,
      promptVersion: task.version,
      model: 'fake',
      durationMs: 1,
      costUsd: 0,
    });
  }
}

// ---------------------------------------------------------------- montagem

let close: () => Promise<void>;
let deps: Deps;
let repo: DrizzleGraphRepository;
let llm: FakeLlm;
let sourceId: string;

beforeAll(async () => {
  const admin = createDb(DB_URL);
  await admin.db.execute(
    sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`,
  );
  await admin.close();
  await runMigrations(DB_URL);
  const conn = createDb(DB_URL);
  close = conn.close;
  repo = new DrizzleGraphRepository(conn.db);
  llm = new FakeLlm();
  createOrigin();
  deps = {
    repo,
    connectors: new Map<SourceKind, SourceConnector>([['github', new LocalGitConnector()]]),
    llm,
    embeddings: new HashEmbeddings(),
    tasks: {
      extractConcepts: extractConceptsTask,
      mergeConcepts: mergeConceptsTask,
      linkPrerequisites: linkPrerequisitesTask,
      research: researchTask,
    },
    organization: { name: 'Acme', website: 'https://acme.example', myTeam: null },
    logger,
  };
  sourceId = (await repo.upsertSource({ kind: 'github', name: 'acme/ad-platform', config: {} })).id;
}, 60_000);

afterAll(async () => {
  await close?.();
  rmSync(work, { recursive: true, force: true });
});

// ---------------------------------------------------------------- M1

describe('M1 ponta a ponta', () => {
  let changed: string[] = [];

  it('ingere o repositório: Módulos, Documentos, Times e Trechos, sem segredos', async () => {
    const r = await ingestSource(deps, sourceId);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    changed = r.value.changedNodeIds;
    const stats = await repo.stats();
    expect(stats.nodes.module).toBe(2);
    expect(stats.nodes.document).toBe(2);
    expect(stats.nodes.team).toBe(2);
    expect(stats.edges.owns).toBe(2);

    const trafficking = await repo.findNodeByKey(
      'module',
      'module:acme/ad-platform:services/trafficking',
    );
    const owner = await repo.nodeWithEdges(trafficking!.id);
    const owns = owner!.incoming.find((e) => e.edge.kind === 'owns')!;
    expect(owns.node.name).toBe('acme/trafficking');
    expect(owns.snippet?.locator).toBe('CODEOWNERS#L2');

    const env = await repo.searchSnippets({ text: 'SECRET', limit: 5 });
    expect(env.find((h) => h.snippet.locator.startsWith('.env'))).toBeUndefined();
  });

  it('roda de novo sem duplicar nada e sem mudar Trechos (decisão 73)', async () => {
    const before = await repo.stats();
    const source = await repo.getSource(sourceId);
    await repo.markScanned(sourceId, null); // força varredura completa
    const r = await ingestSource(deps, sourceId);
    expect(r.ok && r.value.snippets.created + r.value.snippets.changed).toBe(0);
    expect(await repo.stats()).toEqual(before);
    expect(source?.cursor).toBeTruthy();
  });

  it('calcula vetores e busca de forma híbrida', async () => {
    expect(await embedPendingSnippets(deps)).toBeGreaterThan(0);
    expect((await repo.stats()).snippetsWithoutEmbedding).toBe(0);
    const [embedding] = await deps.embeddings.embed(['media plan flights'], 'query');
    const hits = await repo.searchSnippets({ embedding, text: 'media plan', limit: 5 });
    expect(hits[0]?.snippet.locator).toMatch(/glossario|media-plan/);
  });

  it('extrai Conceitos com prova e descarta os sem prova', async () => {
    const r = await extractConcepts(deps, changed);
    expect(r.ok).toBe(true);
    const concepts = await repo.listNodes({ kind: 'concept' });
    // "Flights" já cai no Conceito "Flight" na extração (plural); "Plano de mídia" só a LLM reconhece.
    expect(concepts.map((c) => c.name).sort()).toEqual(['Flight', 'Media plan', 'Plano de mídia']);
    expect(concepts.find((c) => c.name === 'Flight')!.aliases).toContain('Flights');
    const mp = concepts.find((c) => c.name === 'Media plan')!;
    expect(mp.aliases).toContain('MP');
    const edges = await repo.nodeWithEdges(mp.id);
    expect(edges!.incoming.every((e) => e.snippet)).toBe(true);

    // Mesma entrada, mesmo prompt: não chama a LLM de novo.
    const calls = llm.calls.length;
    await extractConcepts(deps, changed);
    expect(llm.calls.length).toBe(calls);
  });

  it('funde sinônimos: por nome normalizado e pela LLM (decisão 28)', async () => {
    const r = await mergeConcepts(deps);
    expect(r.ok).toBe(true);
    const concepts = await repo.listNodes({ kind: 'concept' });
    expect(concepts.map((c) => c.name).sort()).toEqual(['Flight', 'Media plan']);
    const mp = concepts.find((c) => c.name === 'Media plan')!;
    expect(mp.aliases).toEqual(expect.arrayContaining(['MP', 'Plano de mídia']));
    const full = await repo.nodeWithEdges(mp.id);
    expect(
      full!.incoming.some((e) => e.edge.kind === 'implements' && e.node.kind === 'module'),
    ).toBe(true);
  });

  it('liga pré-requisitos com prova e recusa ciclos', async () => {
    const r = await linkPrerequisites(deps);
    expect(r.ok && r.value).toEqual({ edges: 1, rejected: 1 });
    const flight = await repo.findNodeByKey('concept', 'concept:flight');
    const full = await repo.nodeWithEdges(flight!.id);
    const pre = full!.outgoing.find((e) => e.edge.kind === 'prerequisite_of')!;
    expect(pre.node.name).toBe('Media plan');
    expect(pre.snippet).not.toBeNull();
  });

  it('Pesquisador: páginas públicas marcadas e Fonte interna vence (decisão 19)', async () => {
    const r = await runResearcher(deps);
    expect(r.ok && r.value.pages).toBe(1);
    const flight = await repo.findNodeByKey('concept', 'concept:flight');
    expect(flight!.summary).toBe('Período em que um anúncio roda.');
    const anunciante = await repo.findNodeByKey('concept', 'concept:anunciante');
    expect(anunciante!.attributes.definitionOrigin).toBe('public');
    const page = (await repo.listNodes({ kind: 'public_page' }))[0]!;
    expect((await repo.snippetsOfNode(page.id)).every((s) => s.isPublic)).toBe(true);
  });

  it('apaga o que sumiu da Fonte (decisão 83)', async () => {
    unlinkSync(join(origin, 'docs/velho.md'));
    git('commit', '-qam', 'remove velho');
    const r = await ingestSource(deps, sourceId);
    expect(r.ok && r.value.removedNodes).toBe(1);
    expect(await repo.findNodeByKey('document', 'doc:acme/ad-platform:docs/velho.md')).toBeNull();
    const hits = await repo.searchSnippets({ text: 'sumir', limit: 5 });
    expect(hits).toHaveLength(0);
  });
});

describe('API e MCP', () => {
  it('responde as rotas de inspeção', async () => {
    const app = await buildServer(new GraphQueries(repo, deps.embeddings), {}, { logger: false });
    const stats = await app.inject('/stats');
    expect(stats.json().nodes.concept).toBe(3);
    const search = await app.inject('/search?q=media%20plan');
    expect(search.json()[0].node).toBeTruthy();
    const map = await app.inject('/concepts/map');
    const names = map.json().map((c: { name: string }) => c.name);
    expect(names.indexOf('Flight')).toBeLessThan(names.indexOf('Media plan'));
    const openapi = await app.inject('/openapi.json');
    expect(openapi.json().paths['/search']).toBeTruthy();
    expect((await app.inject('/nodes/00000000-0000-0000-0000-000000000000')).statusCode).toBe(404);
    await app.close();
  });

  it('serve o MCP por HTTP com as ferramentas de inspeção', async () => {
    const app = await buildServer(new GraphQueries(repo, deps.embeddings), {}, { logger: false });
    const headers = {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    };
    const call = (id: number, method: string, params: unknown) =>
      app.inject({
        method: 'POST',
        url: '/mcp',
        headers,
        payload: { jsonrpc: '2.0', id, method, params },
      });
    const init = await call(1, 'initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'teste', version: '1' },
    });
    expect(init.statusCode).toBe(200);
    const tools = await call(2, 'tools/list', {});
    const names = tools.json().result.tools.map((t: { name: string }) => t.name);
    expect(names).toEqual(
      expect.arrayContaining(['search', 'get_node', 'concept_map', 'graph_stats']),
    );
    const res = await call(3, 'tools/call', {
      name: 'get_node',
      arguments: { idOrKey: 'Media plan' },
    });
    const node = JSON.parse(res.json().result.content[0].text);
    expect(node.name).toBe('Media plan');
    expect(node.incoming.length).toBeGreaterThan(0);
    await app.close();
  });
});
