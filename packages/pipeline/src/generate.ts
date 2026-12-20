import {
  domainError,
  err,
  ok,
  chapterLabels,
  SCRIPT_SECTIONS,
  type Chapter,
  type ChapterSubject,
  type Result,
  type Review,
  type ReviewerKind,
  type Script,
  type ScriptGap,
  type Snippet,
} from '@onboarded/domain';
import { gatherEvidence, subjectTitle } from './evidence.js';
import { planVideo, produceVideo } from './video.js';
import type { EvidenceRef, PipelineDeps, ReviewOut, ScriptDraft } from './types.js';

/** Cria (ou acha) o Capítulo de um assunto num idioma, com seu nó no grafo ligado ao Conceito (ADR 0008). */
export const ensureChapter = async (
  deps: PipelineDeps,
  subject: ChapterSubject,
  language: string,
): Promise<{ chapter: Chapter; created: boolean }> => {
  const existing = await deps.learning.findChapter(subject, language);
  if (existing) return { chapter: existing, created: false };
  const title = await subjectTitle(deps, subject, language);
  const key =
    subject.kind === 'concept'
      ? `chapter:concept:${subject.conceptId}:${language}`
      : `chapter:${subject.kind}:${language}`;
  const node = await deps.graph.upsertNode({
    kind: 'chapter',
    key,
    name: title,
    attributes: { language },
  });
  if (subject.kind === 'concept') {
    await deps.graph.upsertEdge({
      kind: 'covers',
      fromId: node.id,
      toId: subject.conceptId,
      snippetId: null,
      origin: 'chapter',
      rationale: null,
    });
  }
  const chapter = await deps.learning.createChapter({ nodeId: node.id, subject, language, title });
  return { chapter, created: true };
};

export const sourceNames = async (deps: PipelineDeps): Promise<Map<string, string>> =>
  new Map((await deps.graph.listSources()).map((s) => [s.id, s.name]));

export const toEvidence = (
  snippets: Snippet[],
  sources: Map<string, string>,
): { refs: EvidenceRef[]; byShort: Map<string, Snippet> } => {
  const byShort = new Map<string, Snippet>();
  const refs = snippets.map((s, i) => {
    const id = `t${i + 1}`;
    byShort.set(id, s);
    return {
      id,
      locator: s.locator,
      kind: s.kind,
      source: sources.get(s.sourceId) ?? '?',
      version: s.version,
      isPublic: s.isPublic,
      text: s.text,
    };
  });
  return { refs, byShort };
};

/** Mantém só seções conhecidas, em ordem, e afirmações com prova válida (ADR 0011). */
const sanitize = (
  draft: ScriptDraft,
  valid: Set<string>,
  language: string,
): { script: ScriptDraft; dropped: number } => {
  let dropped = 0;
  const sections = SCRIPT_SECTIONS.flatMap((kind) => {
    const found = draft.sections.filter((s) => s.kind === kind);
    if (!found.length) return [];
    const claims = found
      .flatMap((s) => s.claims)
      .map((c) => ({ ...c, snippetIds: [...new Set(c.snippetIds.filter((id) => valid.has(id)))] }))
      .filter((c) => {
        if (c.snippetIds.length) return true;
        dropped++;
        return false;
      });
    return claims.length
      ? [{ kind, heading: found[0]!.heading || chapterLabels(language).sections[kind], claims }]
      : [];
  });
  // Ids de afirmação únicos, para os Revisores apontarem sem ambiguidade.
  let n = 0;
  for (const s of sections) for (const c of s.claims) c.id = `a${++n}`;
  return { script: { ...draft, sections }, dropped };
};

export const renderForReview = (s: ScriptDraft): string =>
  [
    `# ${s.title}`,
    ...s.sections.map((sec) =>
      [
        `## [${sec.kind}] ${sec.heading}`,
        ...sec.claims.map((c) => `(${c.id}) ${c.text} [cita: ${c.snippetIds.join(', ')}]`),
      ].join('\n'),
    ),
  ].join('\n\n');

const REVIEWERS: Array<{
  kind: ReviewerKind;
  task: keyof PipelineDeps['tasks'];
  evidence: 'cited' | 'all' | 'none';
}> = [
  { kind: 'fidelity', task: 'reviewFidelity', evidence: 'cited' },
  { kind: 'freshness', task: 'reviewFreshness', evidence: 'all' },
  { kind: 'didactics', task: 'reviewDidactics', evidence: 'none' },
  { kind: 'sensitivity', task: 'reviewSensitivity', evidence: 'none' },
];

export interface GenerateReport {
  chapterId: string;
  attempts: number;
  rejections: number;
  claims: number;
  gaps: number;
}

/**
 * Gera o Roteiro de um Capítulo: escreve com Trechos citados, passa pelos quatro Revisores e
 * reescreve até `maxRewrites` vezes. O que não passar sai e vira lacuna declarada (ADR 0011).
 */
export const generateChapter = async (
  deps: PipelineDeps,
  chapterId: string,
): Promise<Result<GenerateReport>> => {
  const { learning, llm, tasks, organization, logger } = deps;
  const chapter = await learning.getChapter(chapterId);
  if (!chapter) return err(domainError('chapter.not_found', `Capítulo ${chapterId} não existe`));
  const maxRewrites = deps.maxRewrites ?? 3;

  const failWith = async (message: string): Promise<Result<GenerateReport>> => {
    // Se já havia uma versão, ela continua sendo mostrada (com o aviso de desatualizado).
    await learning.updateChapter(chapterId, {
      status: chapter.currentVersionId ? 'outdated' : 'failed',
      statusReason: message,
    });
    return err(domainError('chapter.failed', message));
  };

  await learning.updateChapter(chapterId, { status: 'scripting', statusReason: null });
  const evidence = await gatherEvidence(deps, chapter.subject, chapter.language);
  if (!evidence.snippets.length) return failWith('não temos Fonte sobre isto');
  const { refs, byShort } = toEvidence(evidence.snippets, await sourceNames(deps));
  const valid = new Set(byShort.keys());

  let draft: ScriptDraft | null = null;
  let issuesForRewrite: string[] = [];
  let allReviews: Review[] = [];
  let lastRound: Review[] = [];
  let rejections = 0;
  let attempts = 0;

  for (let attempt = 0; attempt <= maxRewrites; attempt++) {
    attempts = attempt + 1;
    await learning.updateChapter(chapterId, { status: 'scripting' });
    const written = await llm.run(tasks.writeScript, {
      organization: organization.name,
      language: chapter.language,
      subject: evidence.subject,
      subjectDetails: evidence.details,
      names: evidence.names,
      prerequisites: evidence.prerequisites,
      snippets: refs,
      previous: draft ? { script: renderForReview(draft), issues: issuesForRewrite } : null,
    });
    if (!written.ok) return failWith(`Roteiro: ${written.error.message}`);
    const { script, dropped } = sanitize(written.value.output, valid, chapter.language);
    draft = script;
    if (!draft.sections.length) return failWith('o Roteiro não tinha nenhuma afirmação com prova');
    if (dropped)
      logger.info('afirmações sem prova descartadas', { chapter: chapter.title, dropped });

    await learning.updateChapter(chapterId, { status: 'reviewing' });
    const rendered = renderForReview(draft);
    const cited = new Set(draft.sections.flatMap((s) => s.claims.flatMap((c) => c.snippetIds)));
    lastRound = [];
    for (const r of REVIEWERS) {
      const snippets =
        r.evidence === 'all'
          ? refs
          : r.evidence === 'cited'
            ? refs.filter((x) => cited.has(x.id))
            : [];
      const task = tasks[r.task] as typeof tasks.reviewFidelity;
      const res = await llm.run(task, {
        organization: organization.name,
        subject: evidence.subject,
        script: rendered,
        snippets,
      });
      if (!res.ok) return failWith(`Revisor ${r.kind}: ${res.error.message}`);
      const out: ReviewOut = res.value.output;
      // Aprovar com problemas de "remover" não vale: o problema conta.
      const approved = out.approved && !out.issues.some((i) => i.action === 'remove');
      lastRound.push({
        reviewer: r.kind,
        attempt,
        approved,
        issues: out.issues,
        promptVersion: res.value.promptVersion,
      });
    }
    allReviews = [...allReviews, ...lastRound];
    const failed = lastRound.filter((r) => !r.approved);
    rejections += failed.length;
    if (!failed.length) break;
    issuesForRewrite = failed.flatMap((r) =>
      r.issues.map((i) => `[${r.reviewer}] ${i.claimId ? `(${i.claimId}) ` : ''}${i.problem}`),
    );
  }

  // O que os Revisores de verdade (fidelidade, atualidade, sensibilidade) ainda reprovam sai e vira lacuna.
  const final = draft!;
  const gaps: ScriptGap[] = [...final.gaps];
  const blocking = lastRound.filter((r) => !r.approved && r.reviewer !== 'didactics');
  const toRemove = new Map<string, string>();
  for (const r of blocking)
    for (const i of r.issues) if (i.claimId) toRemove.set(i.claimId, i.problem);
  if (toRemove.size) {
    for (const s of final.sections) {
      s.claims = s.claims.filter((c) => {
        const why = toRemove.get(c.id);
        if (why)
          gaps.push({
            topic: c.text.slice(0, 120),
            reason: `Os Revisores não confirmaram: ${why}`,
          });
        return !why;
      });
    }
    final.sections = final.sections.filter((s) => s.claims.length);
  }
  if (!final.sections.length) return failWith('nenhuma afirmação passou pelos Revisores');

  // Troca os ids curtos pelos Trechos reais e guarda a foto de cada um (ADR 0008).
  const script: Script = {
    title: final.title,
    seeAlso: final.seeAlso,
    gaps,
    sections: final.sections.map((s) => ({
      ...s,
      claims: s.claims.map((c) => ({
        ...c,
        snippetIds: c.snippetIds.map((id) => byShort.get(id)!.id),
      })),
    })),
  };
  const usedShort = new Set(final.sections.flatMap((s) => s.claims.flatMap((c) => c.snippetIds)));
  const citations = [...usedShort].map((id) => {
    const s = byShort.get(id)!;
    return {
      snippetId: s.id,
      locator: s.locator,
      url: s.url,
      contentHash: s.contentHash,
      textAtCitation: s.text,
      isPublic: s.isPublic,
    };
  });

  await learning.saveVersion({ chapterId, script, reviews: allReviews, attempts, citations });
  await learning.addRejections(chapterId, rejections);
  // Com vídeo ligado, o Capítulo segue para Cenas → narração → render antes de ficar pronto.
  await learning.updateChapter(chapterId, {
    status: deps.video ? 'scenes' : 'ready',
    statusReason: null,
  });
  await deps.graph.upsertNode({
    kind: 'chapter',
    key: (await deps.graph.getNode(chapter.nodeId))!.key,
    name: script.title,
  });

  const claims = script.sections.reduce((n, s) => n + s.claims.length, 0);
  logger.info('Roteiro aprovado', {
    chapter: script.title,
    attempts,
    rejections,
    claims,
    gaps: gaps.length,
  });
  // CLI: o vídeo é feito aqui mesmo. Worker: o job plan-video cuida disso.
  if (deps.video?.inline) {
    const planned = await planVideo(deps, deps.video.deps, chapterId);
    if (!planned.ok) return planned;
    const produced = await produceVideo(deps, deps.video.deps, planned.value.id);
    if (!produced.ok) return produced;
  }
  return ok({ chapterId, attempts, rejections, claims, gaps: gaps.length });
};
