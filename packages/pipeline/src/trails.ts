import {
  domainError,
  err,
  ok,
  subjectKey,
  type ChapterSubject,
  type GraphNode,
  type Result,
  type ScriptGap,
  type Trail,
  type TrailItem,
} from '@onboarded/domain';
import { ensureChapter, generateChapter } from './generate.js';
import type { PipelineDeps } from './types.js';

export const DEFAULT_LANGUAGE = 'pt-BR';
const MAX_CANDIDATES = 120;

const allConcepts = async ({ graph }: Pick<PipelineDeps, 'graph'>): Promise<GraphNode[]> => {
  const out: GraphNode[] = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await graph.listNodes({ kind: 'concept', limit: 1000, offset });
    out.push(...page);
    if (page.length < 1000) return out;
  }
};

/** Conceitos que parecem responder ao Pedido: pela busca nos Trechos e pelo nome; o resto completa a lista. */
const candidateConcepts = async (deps: PipelineDeps, text: string) => {
  const { graph, embeddings } = deps;
  const concepts = await allConcepts(deps);
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const scored = new Map<string, { node: GraphNode; evidence: string[] }>();

  let embedding: number[] | undefined;
  try {
    [embedding] = await embeddings.embed([text], 'query');
  } catch {
    embedding = undefined;
  }
  const hits = await graph.searchSnippets({ embedding, text, limit: 30 });
  for (const h of hits) {
    if (!h.snippet.nodeId) continue;
    const owner = await graph.nodeWithEdges(h.snippet.nodeId);
    const related = [
      ...(owner?.node.kind === 'concept' ? [owner.node] : []),
      ...(owner?.outgoing ?? [])
        .filter((e) => e.edge.kind === 'explains' || e.edge.kind === 'implements')
        .map((e) => e.node),
    ];
    for (const c of related) {
      const entry = scored.get(c.id) ?? { node: c, evidence: [] };
      if (entry.evidence.length < 2) entry.evidence.push(h.snippet.text);
      scored.set(c.id, entry);
    }
  }
  for (const word of text.split(/[^\p{L}\p{N}-]+/u).filter((w) => w.length > 3)) {
    for (const c of await graph.searchNodesByName(word, 'concept', 5))
      if (!scored.has(c.id)) scored.set(c.id, { node: c, evidence: [] });
  }
  for (const c of concepts) {
    if (scored.size >= MAX_CANDIDATES) break;
    if (!scored.has(c.id)) scored.set(c.id, { node: c, evidence: [] });
  }
  return { candidates: [...scored.values()], byId };
};

/** Pré-requisitos diretos (Conceito → Conceitos que vêm antes). */
const prerequisitesOf = async (
  { graph }: Pick<PipelineDeps, 'graph'>,
  conceptId: string,
): Promise<string[]> =>
  ((await graph.nodeWithEdges(conceptId))?.incoming ?? [])
    .filter((e) => e.edge.kind === 'prerequisite_of')
    .map((e) => e.node.id);

/**
 * Expande os alvos com os pré-requisitos que o dev ainda não viu e ordena: pré-requisito antes
 * (decisões 27 e 29). Alvos entram sempre, mesmo já vistos.
 */
const expandAndOrder = async (
  deps: PipelineDeps,
  targets: string[],
  language: string,
): Promise<Array<{ conceptId: string; reason: 'target' | 'prerequisite' }>> => {
  const seen = new Set(await deps.learning.seenChapterIds());
  const seenConcepts = new Set<string>();
  for (const id of seen) {
    const ch = await deps.learning.getChapter(id);
    if (ch?.subject.kind === 'concept' && ch.language === language)
      seenConcepts.add(ch.subject.conceptId);
  }
  const targetSet = new Set(targets);
  const order: Array<{ conceptId: string; reason: 'target' | 'prerequisite' }> = [];
  const visited = new Set<string>();
  const visit = async (id: string, depth: number) => {
    if (visited.has(id) || depth > 8) return;
    visited.add(id);
    for (const p of await prerequisitesOf(deps, id))
      if (!seenConcepts.has(p) || targetSet.has(p)) await visit(p, depth + 1);
    order.push({ conceptId: id, reason: targetSet.has(id) ? 'target' : 'prerequisite' });
  };
  for (const t of targets) await visit(t, 0);
  return order;
};

/** Monta itens da Trilha, reaproveitando Capítulos prontos do mesmo assunto e idioma (decisão 37). */
const buildItems = async (
  deps: PipelineDeps,
  subjects: Array<{ subject: ChapterSubject; reason: TrailItem['reason'] }>,
  language: string,
): Promise<TrailItem[]> => {
  const items: TrailItem[] = [];
  const used = new Set<string>();
  for (const { subject, reason } of subjects) {
    if (used.has(subjectKey(subject))) continue;
    used.add(subjectKey(subject));
    const { chapter, created } = await ensureChapter(deps, subject, language);
    items.push({
      chapterId: chapter.id,
      position: items.length,
      reused: !created && chapter.status === 'ready',
      reason,
    });
  }
  return items;
};

export interface PlanResult {
  trail: Trail;
  gaps: ScriptGap[];
}

/**
 * Pedido → Trilha (decisão 29): a LLM acha os Conceitos do Pedido no grafo; o grafo dá os
 * pré-requisitos e a ordem. Assunto sem Fonte: o Pesquisador tenta na hora; se não achar, a
 * Trilha declara "não temos Fonte sobre isto" (decisão 30). A Trilha nasce como rascunho.
 */
export const planTrail = async (
  deps: PipelineDeps,
  text: string,
  language = DEFAULT_LANGUAGE,
): Promise<Result<PlanResult>> => completePlan(deps, (await startRequest(deps, text, language)).id);

/** Grava o Pedido e uma Trilha em "planning"; o planejamento roda depois (em job, se for pela API). */
export const startRequest = async (
  deps: PipelineDeps,
  text: string,
  language = DEFAULT_LANGUAGE,
): Promise<Trail> => {
  const request = await deps.learning.createRequest({ text, language });
  const trail = await deps.learning.createTrail({
    kind: 'request',
    requestId: request.id,
    language,
    title: text.slice(0, 80),
    status: 'planning',
  });
  await deps.learning.setRequestTrail(request.id, trail.id);
  return trail;
};

export const completePlan = async (
  deps: PipelineDeps,
  trailId: string,
): Promise<Result<PlanResult>> => {
  const { learning, llm, tasks, organization, logger } = deps;
  const trail = await learning.getTrail(trailId);
  const request = trail?.requestId ? await learning.getRequest(trail.requestId) : null;
  if (!trail || !request) return err(domainError('trail.not_found', 'Trilha ou Pedido não existe'));
  const { text, language } = request;

  const plan = async () => {
    const { candidates, byId } = await candidateConcepts(deps, text);
    if (!candidates.length)
      return ok({
        title: text.slice(0, 80),
        targets: [] as string[],
        gaps: [{ topic: text.slice(0, 120), reason: 'o grafo ainda não tem Conceitos' }],
      });
    const run = await llm.run(tasks.planTrail, {
      organization: organization.name,
      request: text,
      language,
      candidates: candidates.map((c) => ({
        id: c.node.id,
        name: c.node.name,
        aliases: c.node.aliases,
        definition: c.node.summary,
        evidence: c.evidence,
      })),
    });
    if (!run.ok) return run;
    const targets = run.value.output.targets.map((t) => t.conceptId).filter((id) => byId.has(id));
    return ok({ title: run.value.output.title, targets, gaps: run.value.output.gaps });
  };

  let planned = await plan();
  if (!planned.ok) {
    await learning.updateTrail(trail.id, { status: 'failed', statusReason: planned.error.message });
    return planned;
  }
  if (planned.value.gaps.length && deps.research) {
    logger.info('Pesquisador tentando lacunas do Pedido', {
      gaps: planned.value.gaps.map((g) => g.topic),
    });
    await deps.research(planned.value.gaps.map((g) => g.topic));
    const again = await plan();
    if (again.ok) planned = again;
  }
  const { title, targets, gaps } = planned.value;
  const ordered = await expandAndOrder(deps, targets, language);
  const items = await buildItems(
    deps,
    ordered.map((o) => ({
      subject: { kind: 'concept', conceptId: o.conceptId },
      reason: o.reason,
    })),
    language,
  );
  const finalGaps = gaps.map((g) => ({
    topic: g.topic,
    reason: `não temos Fonte sobre isto: ${g.reason}`,
  }));
  await learning.setTrailItems(trail.id, items);
  await learning.updateTrail(trail.id, {
    status: 'draft',
    title,
    gaps: finalGaps,
    statusReason: null,
  });
  return ok({ trail: (await learning.getTrail(trail.id))!, gaps: finalGaps });
};

/**
 * Trilha de boas-vindas (decisão 31): empresa e mercado → produto → Conceitos centrais do Time
 * do dev (os mais ligados no grafo). O Tour geral entra no M4.
 */
export const welcomeTrail = async (
  deps: PipelineDeps,
  language = DEFAULT_LANGUAGE,
  maxConcepts = 6,
): Promise<Result<Trail>> => {
  const { graph, learning, organization } = deps;
  const concepts = await allConcepts(deps);
  const degree = new Map<string, number>();
  const ofMyTeam = new Set<string>();
  let myTeam: GraphNode | null = null;
  if (organization.myTeam) {
    myTeam =
      (await graph.findNodeByKey(
        'team',
        `team:${organization.myTeam.toLowerCase().replace(/^@/, '')}`,
      )) ?? null;
  }
  if (myTeam) {
    const team = await graph.nodeWithEdges(myTeam.id);
    for (const owned of (team?.outgoing ?? []).filter((e) => e.edge.kind === 'owns')) {
      const m = await graph.nodeWithEdges(owned.node.id);
      for (const e of m?.outgoing ?? []) if (e.edge.kind === 'implements') ofMyTeam.add(e.node.id);
    }
  }
  for (const c of concepts) {
    const n = await graph.nodeWithEdges(c.id);
    degree.set(c.id, (n?.incoming.length ?? 0) + (n?.outgoing.length ?? 0));
  }
  const pool = ofMyTeam.size ? concepts.filter((c) => ofMyTeam.has(c.id)) : concepts;
  const core = pool
    .sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0))
    .slice(0, maxConcepts);
  const ordered = await expandAndOrder(
    deps,
    core.map((c) => c.id),
    language,
  );

  const trail = await learning.createTrail({
    kind: 'welcome',
    requestId: null,
    language,
    title: `Boas-vindas à ${organization.name}`,
    status: 'planning',
  });
  const items = await buildItems(
    deps,
    [
      { subject: { kind: 'company' }, reason: 'welcome' },
      { subject: { kind: 'product' }, reason: 'welcome' },
      ...ordered.map((o) => ({
        subject: { kind: 'concept', conceptId: o.conceptId } as ChapterSubject,
        reason: 'welcome' as const,
      })),
    ],
    language,
  );
  await learning.setTrailItems(trail.id, items);
  await learning.updateTrail(trail.id, {
    status: 'draft',
    gaps:
      organization.myTeam && !myTeam
        ? [
            {
              topic: `Time ${organization.myTeam}`,
              reason: 'não achei este Time no CODEOWNERS; usei os Conceitos mais centrais do grafo',
            },
          ]
        : [],
  });
  return ok((await learning.getTrail(trail.id))!);
};

/** O dev ajusta o rascunho antes de gerar: tira Capítulos ou pede Conceitos (decisão 29). */
export const editTrail = async (
  deps: PipelineDeps,
  trailId: string,
  edit: { remove?: string[]; addConcepts?: string[] },
): Promise<Result<Trail>> => {
  const trail = await deps.learning.getTrail(trailId);
  if (!trail) return err(domainError('trail.not_found', 'Trilha não existe'));
  if (trail.status !== 'draft' && trail.status !== 'ready')
    return err(domainError('trail.busy', `Trilha está ${trail.status}`));
  const remove = new Set(edit.remove ?? []);
  let items = trail.items.filter((i) => !remove.has(i.chapterId));
  if (edit.addConcepts?.length) {
    const ordered = await expandAndOrder(deps, edit.addConcepts, trail.language);
    const present = new Set(items.map((i) => i.chapterId));
    const added = await buildItems(
      deps,
      ordered.map((o) => ({
        subject: { kind: 'concept', conceptId: o.conceptId },
        reason: o.reason,
      })),
      trail.language,
    );
    items = [...items, ...added.filter((a) => !present.has(a.chapterId))];
  }
  await deps.learning.setTrailItems(trailId, items);
  if (trail.status === 'ready' && items.some((i) => !i.reused))
    await deps.learning.updateTrail(trailId, { status: 'draft' });
  return ok((await deps.learning.getTrail(trailId))!);
};

export interface TrailProgress {
  trail: Trail;
  chapters: Array<{
    chapterId: string;
    title: string;
    status: string;
    statusReason: string | null;
    reused: boolean;
  }>;
  done: number;
  total: number;
}

export const trailProgress = async (
  deps: PipelineDeps,
  trailId: string,
): Promise<TrailProgress | null> => {
  const trail = await deps.learning.getTrail(trailId);
  if (!trail) return null;
  const chapters = [];
  for (const i of trail.items) {
    const c = await deps.learning.getChapter(i.chapterId);
    if (c)
      chapters.push({
        chapterId: c.id,
        title: c.title,
        status: c.status,
        statusReason: c.statusReason,
        reused: i.reused,
      });
  }
  return {
    trail,
    chapters,
    done: chapters.filter((c) => c.status === 'ready').length,
    total: chapters.length,
  };
};

/** Capítulos da Trilha que ainda precisam ser gerados. */
export const pendingChapters = async (deps: PipelineDeps, trailId: string): Promise<string[]> => {
  const p = await trailProgress(deps, trailId);
  return p ? p.chapters.filter((c) => c.status !== 'ready').map((c) => c.chapterId) : [];
};

/** Libera a Trilha quando todos os Capítulos estão prontos (decisão 44). */
export const refreshTrailStatus = async (
  deps: PipelineDeps,
  trailId: string,
): Promise<Trail | null> => {
  const p = await trailProgress(deps, trailId);
  if (!p) return null;
  if (p.trail.status !== 'generating') return p.trail;
  const failed = p.chapters.filter((c) => c.status === 'failed');
  const busy = p.chapters.some(
    (c) =>
      c.status === 'pending' ||
      c.status === 'scripting' ||
      c.status === 'reviewing' ||
      c.status === 'outdated',
  );
  if (busy) return p.trail;
  await deps.learning.updateTrail(
    trailId,
    failed.length
      ? {
          status: 'failed',
          statusReason: `${failed.length} Capítulo(s) falharam: ${failed.map((f) => `${f.title} (${f.statusReason})`).join('; ')}`,
        }
      : { status: 'ready', statusReason: null },
  );
  return deps.learning.getTrail(trailId);
};

/** Gera a Trilha inteira antes de liberar (decisão 44), Capítulo por Capítulo. */
export const generateTrail = async (
  deps: PipelineDeps,
  trailId: string,
  onProgress?: (p: TrailProgress) => void,
): Promise<Result<Trail>> => {
  const trail = await deps.learning.getTrail(trailId);
  if (!trail) return err(domainError('trail.not_found', 'Trilha não existe'));
  await deps.learning.updateTrail(trailId, { status: 'generating', statusReason: null });
  for (const chapterId of await pendingChapters(deps, trailId)) {
    const r = await generateChapter(deps, chapterId);
    if (!r.ok) deps.logger.warn('Capítulo falhou', { chapterId, error: r.error.message });
    const p = await trailProgress(deps, trailId);
    if (p && onProgress) onProgress(p);
  }
  return ok((await refreshTrailStatus(deps, trailId))!);
};

/**
 * "Ainda confuso" (decisão 9): o que ficou confuso vira um novo Pedido, e os Capítulos dele
 * entram na Trilha logo depois do Capítulo; o Capítulo original não muda.
 */
export const reportConfusion = async (
  deps: PipelineDeps,
  trailId: string,
  chapterId: string,
  note: string,
): Promise<Result<Trail>> => {
  const trail = await deps.learning.getTrail(trailId);
  const chapter = await deps.learning.getChapter(chapterId);
  if (!trail || !chapter) return err(domainError('not_found', 'Trilha ou Capítulo não existe'));
  await deps.learning.addFeedback({ chapterId, kind: 'confused', note });
  const planned = await planTrail(deps, `Sobre "${chapter.title}": ${note}`, trail.language);
  if (!planned.ok) return planned;
  const present = new Set(trail.items.map((i) => i.chapterId));
  const extra = planned.value.trail.items
    .filter((i) => !present.has(i.chapterId))
    .map((i) => ({ ...i, reason: 'confusion' as const }));
  const at = trail.items.findIndex((i) => i.chapterId === chapterId) + 1;
  const items = [...trail.items.slice(0, at), ...extra, ...trail.items.slice(at)];
  await deps.learning.setTrailItems(trailId, items);
  await deps.learning.updateTrail(trailId, {
    status: extra.length ? 'draft' : trail.status,
    gaps: [...trail.gaps, ...planned.value.gaps],
  });
  return ok((await deps.learning.getTrail(trailId))!);
};
