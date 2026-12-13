import type { Container } from '@onboarded/container';
import {
  embedPendingSnippets,
  extractConcepts,
  ingestSource,
  linkPrerequisites,
  mergeConcepts,
  runResearcher,
} from '@onboarded/fontes';
import { detectOutdatedChapters, generateChapter } from '@onboarded/pipeline';

/**
 * O M1 inteiro, em ordem: varrer Fontes → vetores → Conceitos → fusão de sinônimos →
 * pré-requisitos. O worker roda os mesmos passos como jobs; a CLI roda tudo aqui, em sequência.
 */
export const runPipeline = async (
  c: Container,
  opts: { sourceIds?: string[]; research?: boolean; concepts?: boolean; allNodes?: boolean } = {},
) => {
  const { deps, repo } = c;
  const sources = (await repo.listSources()).filter(
    (s) => s.kind !== 'public' && (!opts.sourceIds || opts.sourceIds.includes(s.id)),
  );
  const changed: string[] = [];
  for (const s of sources) {
    const r = await ingestSource(deps, s.id);
    if (!r.ok) {
      deps.logger.error('varredura falhou', {
        source: s.name,
        error: r.error.message,
        cause: String(r.error.cause ?? '').slice(0, 500),
      });
      continue;
    }
    changed.push(...r.value.changedNodeIds);
  }
  await embedPendingSnippets(deps);

  if (opts.concepts !== false) {
    const nodeIds = opts.allNodes ? await allSourceNodeIds(c) : changed;
    if (nodeIds.length) await extractConcepts(deps, nodeIds);
  }
  if (opts.research) {
    const r = await runResearcher(deps);
    if (!r.ok) deps.logger.error('Pesquisador falhou', { error: r.error.message });
    await embedPendingSnippets(deps);
  }
  if (opts.concepts !== false) {
    await mergeConcepts(deps);
    await linkPrerequisites(deps);
    // Frescor (ADR 0008): Capítulos que citam Trechos que mudaram passam pela triagem e são refeitos.
    const fresh = await detectOutdatedChapters(c.pipeline);
    if (fresh.ok) for (const id of fresh.value.outdated) await generateChapter(c.pipeline, id);
  }
  return repo.stats();
};

export const allSourceNodeIds = async (c: Container): Promise<string[]> => {
  const ids: string[] = [];
  for (const kind of ['module', 'document', 'ticket', 'pull_request'] as const) {
    for (let offset = 0; ; offset += 1000) {
      const page = await c.repo.listNodes({ kind, limit: 1000, offset });
      ids.push(...page.map((n) => n.id));
      if (page.length < 1000) break;
    }
  }
  return ids;
};
