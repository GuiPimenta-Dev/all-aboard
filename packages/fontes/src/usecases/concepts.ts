import {
  conceptKey,
  ok,
  slugify,
  type GraphNode,
  type Result,
  type Snippet,
} from '@onboarded/domain';
import { sha256 } from '@onboarded/shared';
import type { Deps } from './types.js';

const BATCH_CHARS = 24_000;
const MODULE_CHARS = 24_000;

/** Arquivos que costumam dizer mais sobre o domínio vêm primeiro. */
const domainScore = (s: Snippet): number => {
  const l = s.locator.toLowerCase();
  let score = 0;
  if (s.kind === 'doc') score += 5;
  if (/readme/.test(l)) score += 5;
  if (/(domain|model|entit|types?|schema|enum|aggregate|core|business|rules?)/.test(l)) score += 3;
  if (/(test|spec|mock|fixture|stories|\.config\.|migration)/.test(l)) score -= 4;
  if (s.kind === 'config') score -= 2;
  return score;
};

/** Trechos de um nó que vão para a LLM: tudo de docs/tickets/PRs; amostra do código de um Módulo. */
const pickSnippets = (node: GraphNode, snippets: Snippet[]): Snippet[] => {
  if (node.kind !== 'module') return snippets;
  const sorted = [...snippets].sort(
    (a, b) => domainScore(b) - domainScore(a) || a.locator.localeCompare(b.locator),
  );
  const out: Snippet[] = [];
  let size = 0;
  for (const s of sorted) {
    if (size + s.text.length > MODULE_CHARS) continue;
    out.push(s);
    size += s.text.length;
  }
  return out;
};

export interface ExtractReport {
  batches: number;
  skipped: number;
  concepts: number;
  edges: number;
  failures: Array<{ nodeIds: string[]; error: string }>;
}

/**
 * Extrai Conceitos dos nós indicados (ADR 0005): cada Conceito nasce ligado ao Trecho que o
 * explica ou implementa. Roda de novo sem duplicar: as ligações da extração de cada nó são refeitas.
 */
export const extractConcepts = async (
  deps: Deps,
  nodeIds: string[],
): Promise<Result<ExtractReport>> => {
  const { repo, llm, tasks, logger, organization } = deps;
  const report: ExtractReport = { batches: 0, skipped: 0, concepts: 0, edges: 0, failures: [] };

  const sources = new Map((await repo.listSources()).map((s) => [s.id, s]));
  // Agrupa Trechos por Fonte e monta lotes de até BATCH_CHARS.
  const bySource = new Map<string, Array<{ node: GraphNode; snippets: Snippet[] }>>();
  for (const id of nodeIds) {
    const node = await repo.getNode(id);
    if (
      !node ||
      node.kind === 'concept' ||
      node.kind === 'team' ||
      node.kind === 'person' ||
      !node.sourceId
    )
      continue;
    const snippets = pickSnippets(node, await repo.snippetsOfNode(id));
    if (!snippets.length) continue;
    const list = bySource.get(node.sourceId) ?? [];
    list.push({ node, snippets });
    bySource.set(node.sourceId, list);
  }

  for (const [sourceId, entries] of bySource) {
    const source = sources.get(sourceId);
    const batches: Array<Array<{ node: GraphNode; snippets: Snippet[] }>> = [[]];
    let size = 0;
    for (const e of entries) {
      const len = e.snippets.reduce((n, s) => n + s.text.length, 0);
      if (size && size + len > BATCH_CHARS) {
        batches.push([]);
        size = 0;
      }
      batches.at(-1)!.push(e);
      size += len;
    }

    for (const batch of batches.filter((b) => b.length)) {
      const snippets = batch.flatMap((e) => e.snippets);
      const subjectKey = batch
        .map((e) => e.node.id)
        .sort()
        .join(',');
      const inputHash = sha256(snippets.map((s) => s.contentHash).join(','));
      const last = await repo.lastLlmRun(tasks.extractConcepts.name, subjectKey);
      if (
        last &&
        last.inputHash === inputHash &&
        last.promptVersion === tasks.extractConcepts.version
      ) {
        report.skipped++;
        continue;
      }

      // Ids curtos para a LLM citar; mapeados de volta aqui.
      const shortIds = new Map(snippets.map((s, i) => [`t${i + 1}`, s]));
      const known = (await repo.listNodes({ kind: 'concept', limit: 300 })).map((c) => c.name);
      const run = await llm.run(tasks.extractConcepts, {
        organization: organization.name,
        sourceKind: source?.kind ?? 'desconhecida',
        sourceName: source?.name ?? '',
        knownConcepts: known,
        snippets: [...shortIds].map(([id, s]) => ({ id, locator: s.locator, text: s.text })),
      });
      report.batches++;
      if (!run.ok) {
        logger.warn('extração de Conceitos falhou', {
          error: run.error.message,
          nodes: batch.length,
        });
        report.failures.push({ nodeIds: batch.map((e) => e.node.id), error: run.error.message });
        continue;
      }

      for (const e of batch) await repo.deleteEdgesByOrigin(`llm:extract-concepts:${e.node.id}`);
      for (const c of run.value.output.concepts) {
        const evidence = c.evidence.flatMap((ev) => {
          const s = shortIds.get(ev.snippetId);
          return s?.nodeId ? [{ snippet: s, relation: ev.relation }] : [];
        });
        // Sem prova, sai (mesma regra dos Revisores, ADR 0011).
        if (!evidence.length) continue;
        const concept = await upsertConcept(deps, c.name, c.aliases, c.definition, 'internal');
        report.concepts++;
        for (const ev of evidence) {
          const fromNode = batch.find((e) => e.node.id === ev.snippet.nodeId)?.node;
          // Módulo –implementa→ Conceito; Documento/Ticket/PR –explica→ Conceito (Grill 4).
          const kind = fromNode?.kind === 'module' ? 'implements' : 'explains';
          await repo.upsertEdge({
            kind,
            fromId: ev.snippet.nodeId!,
            toId: concept.id,
            snippetId: ev.snippet.id,
            origin: `llm:extract-concepts:${ev.snippet.nodeId}`,
            rationale: null,
          });
          report.edges++;
        }
      }
      await repo.recordLlmRun({
        task: run.value.task,
        promptVersion: run.value.promptVersion,
        model: run.value.model,
        subjectKey,
        inputHash,
        output: run.value.output,
        durationMs: run.value.durationMs,
        costUsd: run.value.costUsd,
      });
    }
  }
  logger.info('Conceitos extraídos', { ...report, failures: report.failures.length });
  return ok(report);
};

/**
 * Cria ou completa um Conceito. Fonte interna vence a pública (decisão 19): a definição
 * pública só entra quando o Conceito não tem uma interna.
 */
export const upsertConcept = async (
  { repo }: Pick<Deps, 'repo'>,
  name: string,
  aliases: string[],
  definition: string,
  origin: 'internal' | 'public',
): Promise<GraphNode> => {
  const key = conceptKey(name);
  // Procura também por sinônimo, para não criar um Conceito repetido.
  const existing =
    (await repo.findNodeByKey('concept', key)) ??
    (await repo.searchNodesByName(name, 'concept', 5)).find((n) =>
      [n.name, ...n.aliases].some((a) => normalizeConceptName(a) === normalizeConceptName(name)),
    ) ??
    null;
  const prev = existing?.attributes.definitionOrigin as string | undefined;
  const keepDefinition =
    existing?.summary && (origin === 'public' || (prev === 'internal' && origin === 'internal'));
  return repo.upsertNode({
    kind: 'concept',
    key: existing?.key ?? key,
    name: existing?.name ?? name,
    summary: keepDefinition ? existing!.summary : definition,
    aliases: [...aliases, ...(existing && existing.name !== name ? [name] : [])],
    attributes: keepDefinition ? {} : { definitionOrigin: origin },
  });
};

/** Forma normalizada de um nome para fusão sem LLM: sem acento, caixa, pontuação e plural simples. */
export const normalizeConceptName = (name: string): string =>
  slugify(name)
    .split('-')
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
    .join('-');

export interface MergeReport {
  deterministic: number;
  llm: number;
}

/** Junta Conceitos que são o mesmo com nomes diferentes (decisão 28). */
export const mergeConcepts = async (deps: Deps): Promise<Result<MergeReport>> => {
  const { repo, llm, tasks, organization, logger } = deps;
  const report: MergeReport = { deterministic: 0, llm: 0 };
  const all = await allConcepts(deps);

  // 1. Mesmo nome normalizado (nome ou sinônimo): junta sem LLM.
  const bySlug = new Map<string, GraphNode>();
  const absorbed = new Set<string>();
  for (const c of all) {
    const slugs = [c.name, ...c.aliases].map(normalizeConceptName).filter(Boolean);
    const owner = slugs
      .map((s) => bySlug.get(s))
      .find((n) => n && n.id !== c.id && !absorbed.has(n.id));
    if (owner) {
      await repo.mergeNodes(owner.id, [c.id], [c.name, ...c.aliases]);
      absorbed.add(c.id);
      report.deterministic++;
      for (const s of slugs) bySlug.set(s, owner);
    } else for (const s of slugs) if (!bySlug.has(s)) bySlug.set(s, c);
  }

  // 2. Sinônimos que só a LLM reconhece (siglas, tradução), em lotes.
  const remaining = (await allConcepts(deps)).sort((a, b) => a.name.localeCompare(b.name));
  for (let i = 0; i < remaining.length; i += 150) {
    const chunk = remaining.slice(i, i + 150);
    if (chunk.length < 2) break;
    const ids = new Set(chunk.map((c) => c.id));
    const run = await llm.run(tasks.mergeConcepts, {
      organization: organization.name,
      concepts: chunk.map((c) => ({
        id: c.id,
        name: c.name,
        aliases: c.aliases,
        definition: c.summary,
      })),
    });
    if (!run.ok) {
      logger.warn('fusão de Conceitos falhou', { error: run.error.message });
      continue;
    }
    for (const g of run.value.output.groups) {
      const merge = g.mergeIds.filter((id) => ids.has(id) && id !== g.keepId);
      if (!ids.has(g.keepId) || !merge.length) continue;
      const keep = chunk.find((c) => c.id === g.keepId)!;
      await repo.mergeNodes(g.keepId, merge, keep.name !== g.canonicalName ? [keep.name] : []);
      if (keep.name !== g.canonicalName)
        await repo.upsertNode({ kind: 'concept', key: keep.key, name: g.canonicalName });
      merge.forEach((id) => ids.delete(id));
      report.llm += merge.length;
    }
  }
  logger.info('Conceitos fundidos', { ...report });
  return ok(report);
};

const allConcepts = async ({ repo }: Pick<Deps, 'repo'>): Promise<GraphNode[]> => {
  const out: GraphNode[] = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await repo.listNodes({ kind: 'concept', limit: 1000, offset });
    out.push(...page);
    if (page.length < 1000) return out;
  }
};

/** Trechos que provam o que um Conceito é (das ligações explica/implementa). */
const conceptEvidence = async (
  { repo }: Pick<Deps, 'repo'>,
  concept: GraphNode,
  max: number,
): Promise<Snippet[]> => {
  const n = await repo.nodeWithEdges(concept.id);
  const snippets = (n?.incoming ?? [])
    .filter((e) => (e.edge.kind === 'explains' || e.edge.kind === 'implements') && e.snippet)
    .map((e) => e.snippet!)
    .sort((a, b) => (a.kind === 'doc' ? -1 : 0) - (b.kind === 'doc' ? -1 : 0));
  return [...new Map(snippets.map((s) => [s.id, s])).values()].slice(0, max);
};

/** Liga pré-requisitos entre Conceitos (decisão 27), cada um com o Trecho que o sustenta. Sem ciclos. */
export const linkPrerequisites = async (
  deps: Deps,
): Promise<Result<{ edges: number; rejected: number }>> => {
  const { repo, llm, tasks, organization, logger } = deps;
  const concepts = await allConcepts(deps);
  const origin = `llm:${tasks.linkPrerequisites.name}`;
  let edges = 0;
  let rejected = 0;
  const pending: Array<{
    beforeId: string;
    afterId: string;
    snippetId: string;
    rationale: string;
  }> = [];

  for (let i = 0; i < concepts.length; i += 40) {
    const chunk = concepts.slice(i, i + 40);
    const withEvidence = await Promise.all(
      chunk.map(async (c) => ({ c, ev: await conceptEvidence(deps, c, 2) })),
    );
    const shortIds = new Map<string, Snippet>();
    const input = withEvidence.map(({ c, ev }) => ({
      id: c.id,
      name: c.name,
      definition: c.summary,
      snippets: ev.map((s) => {
        const id = `t${shortIds.size + 1}`;
        shortIds.set(id, s);
        return { id, locator: s.locator, text: s.text.slice(0, 1500) };
      }),
    }));
    if (input.length < 2) continue;
    const run = await llm.run(tasks.linkPrerequisites, {
      organization: organization.name,
      concepts: input,
    });
    if (!run.ok) {
      logger.warn('pré-requisitos falharam', { error: run.error.message });
      continue;
    }
    const ids = new Set(chunk.map((c) => c.id));
    for (const p of run.value.output.prerequisites) {
      const s = shortIds.get(p.snippetId);
      if (!s || !ids.has(p.beforeId) || !ids.has(p.afterId) || p.beforeId === p.afterId) {
        rejected++;
        continue;
      }
      pending.push({ ...p, snippetId: s.id });
    }
  }

  // Recria as ligações desta tarefa, recusando as que fecham ciclo.
  await repo.deleteEdgesByOrigin(origin);
  const graph = new Map<string, Set<string>>();
  const reaches = (from: string, to: string): boolean => {
    const stack = [from];
    const seen = new Set<string>();
    while (stack.length) {
      const cur = stack.pop()!;
      if (cur === to) return true;
      if (seen.has(cur)) continue;
      seen.add(cur);
      stack.push(...(graph.get(cur) ?? []));
    }
    return false;
  };
  for (const p of pending) {
    if (reaches(p.afterId, p.beforeId)) {
      rejected++;
      continue;
    }
    graph.set(p.beforeId, (graph.get(p.beforeId) ?? new Set()).add(p.afterId));
    await repo.upsertEdge({
      kind: 'prerequisite_of',
      fromId: p.beforeId,
      toId: p.afterId,
      snippetId: p.snippetId,
      rationale: p.rationale,
      origin,
    });
    edges++;
  }
  logger.info('pré-requisitos ligados', { edges, rejected });
  return ok({ edges, rejected });
};
