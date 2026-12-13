/**
 * Ponta a ponta do M1 com Postgres + pgvector de verdade, um repositório git local como Fonte
 * e uma LLM falsa: ingestão → vetores → Conceitos → fusão → pré-requisitos → Pesquisador →
 * API e MCP. Precisa de DATABASE_URL_TEST (ou do banco local onboarded_test).
 */
import { unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  embedPendingSnippets,
  extractConcepts,
  ingestSource,
  linkPrerequisites,
  mergeConcepts,
  runResearcher,
  type Deps,
} from '@onboarded/fontes';
import type { DrizzleGraphRepository } from '@onboarded/grafo';
import { buildServer } from '../src/server.js';
import { GraphQueries } from '../src/queries.js';
import { createWorld, type FakeLlm, type World } from './fixtures.js';

let world: World;
let deps: Deps;
let repo: DrizzleGraphRepository;
let llm: FakeLlm;
let sourceId: string;

beforeAll(async () => {
  world = await createWorld();
  ({ deps, repo, llm, sourceId } = world);
}, 60_000);

afterAll(async () => {
  await world?.close();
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
    unlinkSync(join(world.origin, 'docs/velho.md'));
    world.git('commit', '-qam', 'remove velho');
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
