import {
  chapterLabels,
  type Chapter,
  type ChapterCitation,
  type ChapterVersion,
  type ChapterLabels,
} from '@onboarded/domain';

/**
 * Capítulo em Markdown, a "mídia texto" do M2: cada afirmação com notas que levam ao Trecho
 * (arquivo e linhas, ticket, doc). É também a base da página interativa do M4.
 */
export const chapterToMarkdown = (
  chapter: Chapter,
  version: ChapterVersion,
  citations: ChapterCitation[],
): string => {
  const t = chapterLabels(chapter.language);
  const order = new Map<string, number>();
  const bySnippet = new Map(citations.map((c) => [c.snippetId ?? c.locator, c]));
  const ref = (id: string) => {
    if (!order.has(id)) order.set(id, order.size + 1);
    return `[^${order.get(id)}]`;
  };
  const lines: string[] = [`# ${version.script.title}`, ''];
  if (chapter.status === 'outdated')
    lines.push(`> **${t.changed}** ${chapter.statusReason ?? ''} ${t.preparing}`, '');
  for (const s of version.script.sections) {
    lines.push(`## ${s.heading}`, '');
    lines.push(s.claims.map((c) => `${c.text}${c.snippetIds.map(ref).join('')}`).join(' '), '');
  }
  if (version.script.seeAlso.length)
    lines.push(`**${t.seeAlso}** ${version.script.seeAlso.join(', ')}`, '');
  if (version.script.gaps.length) {
    lines.push(`## ${t.gaps}`, '');
    for (const g of version.script.gaps) lines.push(`- ${g.topic}: ${g.reason}`);
    lines.push('');
  }
  if (order.size) {
    for (const [id, n] of order) {
      const c = bySnippet.get(id);
      const label = c ? `${c.locator}${c.isPublic ? ` (${t.publicSource})` : ''}` : id;
      lines.push(`[^${n}]: ${c?.url ? `[${label}](${c.url})` : label}`);
    }
    lines.push('');
  }
  lines.push(`_${t.footer(version.number, version.attempts, summarizeReviews(version, t))}_`);
  return lines.join('\n');
};

const summarizeReviews = (v: ChapterVersion, t: ChapterLabels): string => {
  const last = new Map(v.reviews.map((r) => [r.reviewer, r]));
  return (
    [...last.values()].map((r) => `${r.reviewer} ${t.reviewed(r.approved)}`).join(', ') ||
    t.noReviews
  );
};
