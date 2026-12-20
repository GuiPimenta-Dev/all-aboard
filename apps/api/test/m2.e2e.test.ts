/**
 * Ponta a ponta do M2: Pedido → Trilha → Roteiro → Revisores, Trilha de boas-vindas,
 * reaproveitamento, lacunas, frescor e "ainda confuso", com Postgres real e LLM falsa.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  embedPendingSnippets,
  extractConcepts,
  ingestSource,
  linkPrerequisites,
  mergeConcepts,
  runResearcher,
} from '@onboarded/fontes';
import {
  chapterToMarkdown,
  completePlan,
  detectOutdatedChapters,
  generateChapter,
  generateTrail,
  planTrail,
  reportConfusion,
  trailProgress,
  welcomeTrail,
  type PipelineDeps,
} from '@onboarded/pipeline';
import { buildServer } from '../src/server.js';
import { GraphQueries } from '../src/queries.js';
import { LearningApi } from '../src/learning.js';
import { createWorld, type World } from './fixtures.js';

let world: World;
let p: PipelineDeps;

beforeAll(async () => {
  world = await createWorld();
  p = world.pipeline;
  // M1: grafo pronto.
  const ingest = await ingestSource(world.deps, world.sourceId);
  if (!ingest.ok) throw new Error(ingest.error.message);
  await embedPendingSnippets(world.deps);
  await extractConcepts(world.deps, ingest.value.changedNodeIds);
  await mergeConcepts(world.deps);
  await linkPrerequisites(world.deps);
  await runResearcher(world.deps);
  await embedPendingSnippets(world.deps);
}, 60_000);

afterAll(async () => {
  await world?.close();
});

const chapterOf = async (trailId: string, title: string) => {
  const prog = await trailProgress(p, trailId);
  const found = prog!.chapters.find((c) => c.title.includes(title));
  if (!found) throw new Error(`Capítulo ${title} não está na Trilha`);
  return (await world.learning.getChapter(found.chapterId))!;
};

describe('Pedido → Trilha (decisão 29)', () => {
  let trailId: string;

  it('acha o Conceito do Pedido e puxa o pré-requisito antes dele', async () => {
    const r = await planTrail(p, 'Quero entender o que é um media plan');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    trailId = r.value.trail.id;
    expect(r.value.trail.status).toBe('draft');
    const prog = await trailProgress(p, trailId);
    expect(prog!.chapters.map((c) => c.title)).toEqual(['Flight', 'Media plan']);
    expect(r.value.trail.items.map((i) => i.reason)).toEqual(['prerequisite', 'target']);
    expect(prog!.chapters.every((c) => c.status === 'pending')).toBe(true);
  });

  it('gera a Trilha inteira antes de liberar (decisão 44)', async () => {
    const r = await generateTrail(p, trailId);
    expect(r.ok && r.value.status).toBe('ready');
    const prog = await trailProgress(p, trailId);
    expect(prog!.done).toBe(2);
  });

  it('Roteiro: toda afirmação cita Trecho; sem prova sai; Revisor de sensibilidade força reescrita (ADR 0011)', async () => {
    const ch = await chapterOf(trailId, 'Media plan');
    const v = (await world.learning.getVersion(ch.currentVersionId!))!;
    expect(v.attempts).toBe(2);
    expect(ch.rejections).toBe(1);
    const claims = v.script.sections.flatMap((s) => s.claims);
    expect(claims.length).toBe(3);
    expect(claims.every((c) => c.snippetIds.length > 0)).toBe(true);
    expect(claims.some((c) => c.text.includes('@'))).toBe(false);
    expect(claims.some((c) => c.text.includes('sem prova'))).toBe(false);
    expect(v.script.sections.map((s) => s.kind)).toEqual([
      'why_it_matters',
      'concept',
      'what_to_say',
    ]);
    expect(v.reviews.filter((r) => r.reviewer === 'sensitivity').map((r) => r.approved)).toEqual([
      false,
      true,
    ]);

    const citations = await world.learning.citations(v.id);
    expect(citations.length).toBeGreaterThan(0);
    expect(citations.every((c) => c.textAtCitation.length > 0)).toBe(true);
    const md = chapterToMarkdown(ch, v, citations);
    expect(md).toContain('## O Conceito');
    expect(md).toMatch(/\[\^1\]: \[/);
  });

  it('Capítulo é nó do grafo e cobre o Conceito (ADR 0008)', async () => {
    const ch = await chapterOf(trailId, 'Media plan');
    const node = await world.repo.nodeWithEdges(ch.nodeId);
    expect(node!.node.kind).toBe('chapter');
    expect(node!.outgoing.find((e) => e.edge.kind === 'covers')?.node.name).toBe('Media plan');
  });

  it('reaproveita Capítulos prontos no mesmo idioma (decisão 37)', async () => {
    const calls = world.llm.calls.filter((c) => c === 'write-script').length;
    const r = await planTrail(p, 'media plan de novo');
    expect(r.ok && r.value.trail.items.every((i) => i.reused)).toBe(true);
    const gen = await generateTrail(p, r.ok ? r.value.trail.id : '');
    expect(gen.ok && gen.value.status).toBe('ready');
    expect(world.llm.calls.filter((c) => c === 'write-script').length).toBe(calls);

    const en = await planTrail(p, 'media plan', 'en');
    expect(en.ok && en.value.trail.items.some((i) => i.reused)).toBe(false);
  });

  it('pula pré-requisito já visto, mas mantém o alvo (decisão 15)', async () => {
    const flight = await chapterOf(trailId, 'Flight');
    await world.learning.markSeen(flight.id);
    const r = await planTrail(p, 'media plan');
    const prog = await trailProgress(p, r.ok ? r.value.trail.id : '');
    expect(prog!.chapters.map((c) => c.title)).toEqual([expect.stringContaining('Media plan')]);
  });

  it('assunto sem Fonte: Pesquisador tenta e a Trilha declara a lacuna (decisão 30)', async () => {
    const before = world.llm.researched.length;
    const r = await planTrail(p, 'Como funciona o orçamento de mídia?');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(world.llm.researched.length).toBe(before + 1);
    expect(world.llm.researched.at(-1)).toEqual(['orçamento de mídia']);
    expect(r.value.trail.gaps[0]?.reason).toMatch(/não temos Fonte sobre isto/);
  });
});

describe('Trilha de boas-vindas (decisão 31)', () => {
  it('empresa e mercado → produto → Conceitos centrais do Time', async () => {
    const r = await welcomeTrail(p);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const prog = await trailProgress(p, r.value.id);
    const titles = prog!.chapters.map((c) => c.title);
    expect(titles[0]).toBe('Acme e o mercado');
    expect(titles[1]).toBe('O produto da Acme');
    expect(titles.slice(2)).toEqual(
      expect.arrayContaining([expect.stringContaining('Media plan')]),
    );
    const gen = await generateTrail(p, r.value.id);
    expect(gen.ok && gen.value.status).toBe('ready');
    const company = await chapterOf(r.value.id, 'Acme');
    const cites = await world.learning.citations(company.currentVersionId!);
    expect(cites.some((c) => c.isPublic)).toBe(true);
  });

  it('em inglês: outro Capítulo, com títulos e rótulos em inglês (decisão 37)', async () => {
    const r = await welcomeTrail(p, 'en');
    if (!r.ok) throw new Error(r.error.message);
    const titles = (await trailProgress(p, r.value.id))!.chapters.map((c) => c.title);
    expect(titles.slice(0, 2)).toEqual(['Acme and its market', 'The Acme product']);
    await generateTrail(p, r.value.id);
    const company = await chapterOf(r.value.id, 'Acme');
    expect(company.language).toBe('en');
    const md = chapterToMarkdown(
      company,
      (await world.learning.getVersion(company.currentVersionId!))!,
      [],
    );
    expect(md).toContain('_Version 1');
    expect(md).not.toContain('Versão');
  });
});

describe('Frescor (ADR 0008, Grill 8)', () => {
  it('mudança irrelevante passa na triagem e o Capítulo fica como está', async () => {
    world.write(
      'docs/glossario.md',
      '# Glossário\n\n## Media plan\n\nUm media plan (MP) reúne os flights  de uma campanha.\n\n## Flight\n\nPeríodo em que um anúncio roda.\n',
    );
    world.git('commit', '-qam', 'espaço');
    await ingestSource(world.deps, world.sourceId);
    const r = await detectOutdatedChapters(p);
    expect(r.ok && r.value.outdated).toEqual([]);
    expect(r.ok && r.value.irrelevant).toBeGreaterThan(0);
    // A citação passou a apontar para o texto novo: nada fica pendente.
    expect(await world.learning.staleCitations()).toEqual([]);
  });

  it('mudança relevante desatualiza o Capítulo, que é refeito com versão nova', async () => {
    world.write(
      'docs/glossario.md',
      '# Glossário\n\n## Media plan\n\nUm media plan agora tem NOVO SENTIDO: é o orçamento aprovado.\n\n## Flight\n\nPeríodo em que um anúncio roda.\n',
    );
    world.git('commit', '-qam', 'muda definição');
    await ingestSource(world.deps, world.sourceId);
    const r = await detectOutdatedChapters(p);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.outdated.length).toBeGreaterThan(0);
    const outdated = (await world.learning.getChapter(r.value.outdated[0]!))!;
    expect(outdated.status).toBe('outdated');
    // A versão anterior continua visível, com o aviso.
    const v1 = (await world.learning.getVersion(outdated.currentVersionId!))!;
    expect(chapterToMarkdown(outdated, v1, [])).toContain('Isto mudou.');
    const g = await generateChapter(p, outdated.id);
    expect(g.ok).toBe(true);
    const after = (await world.learning.getChapter(outdated.id))!;
    expect(after.status).toBe('ready');
    expect((await world.learning.getVersion(after.currentVersionId!))!.number).toBe(2);
  });
});

describe('"Ainda confuso" (decisão 9)', () => {
  it('vira Pedido e acrescenta Capítulos logo depois do Capítulo, sem mudar o original', async () => {
    const r = await planTrail(p, 'Flight');
    if (!r.ok) throw new Error(r.error.message);
    await generateTrail(p, r.value.trail.id);
    const flight = r.value.trail.items[0]!.chapterId;
    const before = (await world.learning.getChapter(flight))!.currentVersionId;
    const c = await reportConfusion(
      p,
      r.value.trail.id,
      flight,
      'não entendi como o media plan usa isso',
    );
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect(c.value.items[0]!.chapterId).toBe(flight);
    expect(c.value.items.slice(1).some((i) => i.reason === 'confusion')).toBe(true);
    const after = (await world.learning.getChapter(flight))!;
    expect(after.currentVersionId).toBe(before);
    expect(after.confusedCount).toBe(1);
  });
});

describe('API e MCP do M2', () => {
  it('Pedido pela API, Trilha, Capítulo em Markdown e MCP', async () => {
    const learning = new LearningApi(p, {
      plan: async (trailId) => void (await completePlan(p, trailId)),
      generate: async (trailId) => void (await generateTrail(p, trailId)),
    });
    const app = await buildServer(
      new GraphQueries(world.repo, p.embeddings),
      {},
      { logger: false, learning },
    );
    const created = await app.inject({
      method: 'POST',
      url: '/requests',
      payload: { text: 'O que é um Flight?' },
    });
    expect(created.statusCode).toBe(202);
    const { trailId } = created.json();
    const trail = (await app.inject(`/trails/${trailId}`)).json();
    expect(trail.trail.status).toBe('draft');
    const gen = (await app.inject({ method: 'POST', url: `/trails/${trailId}/generate` })).json();
    expect(gen.trail.status).toBe('ready');
    const chapterId = gen.chapters[0].chapterId;
    const ch = (await app.inject(`/chapters/${chapterId}?seen=true`)).json();
    expect(ch.markdown).toContain('# Capítulo');
    expect(ch.citations.length).toBeGreaterThan(0);
    expect((await app.inject('/openapi.json')).json().paths['/requests']).toBeTruthy();

    // Botão perguntar (decisões 38 e 47): só sai o que tem Trecho; Dúvida grande vira Pedido.
    const asked = await app.inject({
      method: 'POST',
      url: `/chapters/${chapterId}/questions`,
      payload: { question: 'quem cria o Flight?', section: 'concept' },
    });
    expect(asked.statusCode).toBe(200);
    const answer = asked.json();
    expect(answer.claims).toHaveLength(1);
    expect(answer.claims[0].snippets[0].locator).toBeTruthy();
    expect(answer.tooBig).toBe(false);
    const big = await app.inject({
      method: 'POST',
      url: `/chapters/${chapterId}/questions`,
      payload: { question: 'me explica tudo sobre mídia' },
    });
    expect(big.json().tooBig).toBe(true);

    const headers = {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    };
    const res = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers,
      payload: {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'read_chapter', arguments: { id: chapterId } },
      },
    });
    expect(res.json().result.content[0].text).toContain('## ');
    const mcpAsk = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers,
      payload: {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'ask_chapter', arguments: { id: chapterId, question: 'o que é?' } },
      },
    });
    expect(JSON.parse(mcpAsk.json().result.content[0].text).claims).toHaveLength(1);
    await app.close();
  });
});

describe('web app servido pela API (decisão 63)', () => {
  it('serve a página e os assets e aceita as rotas com /api na frente', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'onboarded-web-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Onboarded</title>');
    writeFileSync(join(dir, 'assets', 'app.js'), 'console.log(1)');
    const learning = new LearningApi(p, { plan: async () => {}, generate: async () => {} });
    const app = await buildServer(
      new GraphQueries(world.repo, p.embeddings),
      {},
      { logger: false, learning, webDir: dir },
    );
    const page = await app.inject('/');
    expect(page.headers['content-type']).toContain('text/html');
    expect(page.body).toContain('Onboarded');
    const js = await app.inject('/assets/app.js');
    expect(js.headers['content-type']).toContain('javascript');
    expect((await app.inject('/assets/../index.html')).statusCode).toBe(404);
    expect((await app.inject('/api/trails')).statusCode).toBe(200);
    await app.close();
  });
});
