import { ok, type Result } from '@onboarded/domain';
import { redactSecrets } from '@onboarded/shared';
import { upsertConcept } from './concepts.js';
import type { Deps } from './types.js';

export const PUBLIC_SOURCE_NAME = 'web pública';

export interface ResearchReport {
  pages: number;
  snippets: number;
  concepts: number;
}

/**
 * Pesquisador (ADR 0006): busca na web pública o que dá contexto à Organização e guarda como
 * Páginas públicas com Trechos marcados como públicos. Fonte interna sempre vence (decisão 19).
 */
export const runResearcher = async (
  deps: Deps,
  opts: { topics?: string[] } = {},
): Promise<Result<ResearchReport>> => {
  const { repo, llm, tasks, organization, logger } = deps;
  const source = await repo.upsertSource({ kind: 'public', name: PUBLIC_SOURCE_NAME, config: {} });

  // Conceitos internos sem nenhuma explicação nas Fontes (decisão 23).
  const concepts = await repo.listNodes({ kind: 'concept', limit: 1000 });
  const unexplained: string[] = [];
  for (const c of concepts) {
    const n = await repo.nodeWithEdges(c.id);
    if (!n?.incoming.some((e) => e.edge.kind === 'explains')) unexplained.push(c.name);
  }

  const run = await llm.run(tasks.research, {
    organization: organization.name,
    website: organization.website,
    // Com tópicos (lacunas de um Pedido, decisão 30), pesquisa só eles.
    unexplainedConcepts: opts.topics?.length ? opts.topics : unexplained.slice(0, 30),
  });
  if (!run.ok) return run;

  const today = new Date().toISOString().slice(0, 10);
  const report: ResearchReport = { pages: 0, snippets: 0, concepts: 0 };
  const pageNodes: Array<{ nodeId: string; snippetIds: string[] }> = [];

  for (const page of run.value.output.pages) {
    const node = await repo.upsertNode({
      kind: 'public_page',
      key: `page:${page.url}`,
      name: page.title,
      summary: page.excerpts[0]?.about ?? null,
      sourceId: source.id,
      url: page.url,
      attributes: {
        category: page.category,
        researchedAt: today,
        promptVersion: run.value.promptVersion,
      },
    });
    const snippetIds: string[] = [];
    for (const [i, ex] of page.excerpts.entries()) {
      const r = await repo.upsertSnippet({
        sourceId: source.id,
        kind: 'public_page',
        locator: `${page.url}#${i + 1}`,
        version: today,
        text: redactSecrets(`${page.title}: ${ex.text}`),
        url: page.url,
        nodeId: node.id,
        isPublic: true,
      });
      snippetIds.push(r.snippet.id);
      report.snippets++;
    }
    await repo.pruneSnippetsOfNode(
      node.id,
      page.excerpts.map((_e, i) => `${page.url}#${i + 1}`),
    );
    pageNodes.push({ nodeId: node.id, snippetIds });
    report.pages++;
  }

  const origin = opts.topics?.length
    ? `llm:${tasks.research.name}:topics`
    : `llm:${tasks.research.name}`;
  if (!opts.topics?.length) await repo.deleteEdgesByOrigin(origin);
  for (const c of run.value.output.concepts) {
    const page = pageNodes[c.pageIndex];
    const snippetId = page?.snippetIds[c.excerptIndex] ?? page?.snippetIds[0];
    if (!page || !snippetId) continue;
    const concept = await upsertConcept(deps, c.name, c.aliases, c.definition, 'public');
    await repo.upsertEdge({
      kind: 'explains',
      fromId: page.nodeId,
      toId: concept.id,
      snippetId,
      origin,
      rationale: 'Fonte pública',
    });
    report.concepts++;
  }

  await repo.recordLlmRun({
    task: run.value.task,
    promptVersion: run.value.promptVersion,
    model: run.value.model,
    subjectKey: opts.topics?.length
      ? `topics:${opts.topics.join('|').slice(0, 200)}`
      : 'organization',
    inputHash: '',
    output: run.value.output,
    durationMs: run.value.durationMs,
    costUsd: run.value.costUsd,
  });
  await repo.markScanned(source.id, today);
  logger.info('Pesquisador terminou', { ...report });
  return ok(report);
};
