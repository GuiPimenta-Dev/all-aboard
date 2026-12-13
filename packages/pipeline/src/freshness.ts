import { ok, type Result, type StaleCitation } from '@onboarded/domain';
import type { PipelineDeps } from './types.js';

export interface FreshnessReport {
  checked: number;
  irrelevant: number;
  outdated: string[];
}

/**
 * Frescor (ADR 0008, Grill 8): Trecho citado mudou → triagem por LLM (a mudança importa?).
 * Se importa, o Capítulo fica desatualizado em todos os idiomas já gerados e volta para a fila
 * (decisão 51); até ficar pronto, a versão anterior continua visível com o aviso.
 * Trecho que sumiu da Fonte (decisão 83) desatualiza sem triagem.
 */
export const detectOutdatedChapters = async (
  deps: PipelineDeps,
): Promise<Result<FreshnessReport>> => {
  const { learning, llm, tasks, logger } = deps;
  const stale = await learning.staleCitations();
  const byChapter = new Map<string, StaleCitation[]>();
  for (const s of stale) byChapter.set(s.chapterId, [...(byChapter.get(s.chapterId) ?? []), s]);

  const report: FreshnessReport = { checked: 0, irrelevant: 0, outdated: [] };
  for (const [chapterId, items] of byChapter) {
    const chapter = await learning.getChapter(chapterId);
    if (!chapter?.currentVersionId) continue;
    const version = await learning.getVersion(chapter.currentVersionId);
    const claims = version?.script.sections.flatMap((s) => s.claims) ?? [];
    let reason: string | null = null;
    const accept: string[] = [];
    for (const s of items) {
      report.checked++;
      if (!s.citation.snippetId || s.currentText === null) {
        reason = `o Trecho ${s.citation.locator} sumiu da Fonte`;
        break;
      }
      const citing = claims
        .filter((c) => c.snippetIds.includes(s.citation.snippetId!))
        .map((c) => c.text);
      const run = await llm.run(tasks.triageChange, {
        chapter: chapter.title,
        claims: citing,
        locator: s.citation.locator,
        before: s.citation.textAtCitation,
        after: s.currentText,
      });
      // Na dúvida (triagem falhou), refaz: nunca entregar Capítulo que contradiz as Fontes.
      if (!run.ok || run.value.output.matters) {
        reason = run.ok
          ? `${s.citation.locator}: ${run.value.output.reason}`
          : `${s.citation.locator} mudou (triagem falhou)`;
        break;
      }
      accept.push(s.citation.snippetId);
      report.irrelevant++;
    }
    if (reason) {
      const siblings = await learning.listChapters({ subject: chapter.subject });
      for (const c of siblings) {
        await learning.updateChapter(c.id, {
          status: 'outdated',
          statusReason: `isto mudou: ${reason}`,
        });
        report.outdated.push(c.id);
      }
    } else {
      await learning.acceptCurrentSnippets(chapter.currentVersionId, accept);
    }
  }
  logger.info('frescor conferido', {
    checked: report.checked,
    irrelevant: report.irrelevant,
    outdated: report.outdated.length,
  });
  return ok(report);
};
