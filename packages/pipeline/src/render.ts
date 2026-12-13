import type { Chapter, ChapterCitation, ChapterVersion } from '@onboarded/domain';

/**
 * Capítulo em Markdown, a "mídia texto" do M2: cada afirmação com notas que levam ao Trecho
 * (arquivo e linhas, ticket, doc). É também a base da página interativa do M4.
 */
export const chapterToMarkdown = (
  chapter: Chapter,
  version: ChapterVersion,
  citations: ChapterCitation[],
): string => {
  const order = new Map<string, number>();
  const bySnippet = new Map(citations.map((c) => [c.snippetId ?? c.locator, c]));
  const ref = (id: string) => {
    if (!order.has(id)) order.set(id, order.size + 1);
    return `[^${order.get(id)}]`;
  };
  const lines: string[] = [`# ${version.script.title}`, ''];
  if (chapter.status === 'outdated')
    lines.push(
      `> **Isto mudou.** ${chapter.statusReason ?? ''} Uma versão nova está sendo preparada.`,
      '',
    );
  for (const s of version.script.sections) {
    lines.push(`## ${s.heading}`, '');
    lines.push(s.claims.map((c) => `${c.text}${c.snippetIds.map(ref).join('')}`).join(' '), '');
  }
  if (version.script.seeAlso.length)
    lines.push(`**Veja também:** ${version.script.seeAlso.join(', ')}`, '');
  if (version.script.gaps.length) {
    lines.push('## O que ainda não sabemos', '');
    for (const g of version.script.gaps) lines.push(`- ${g.topic}: ${g.reason}`);
    lines.push('');
  }
  if (order.size) {
    for (const [id, n] of order) {
      const c = bySnippet.get(id);
      const label = c ? `${c.locator}${c.isPublic ? ' (Fonte pública)' : ''}` : id;
      lines.push(`[^${n}]: ${c?.url ? `[${label}](${c.url})` : label}`);
    }
    lines.push('');
  }
  lines.push(
    `_Versão ${version.number} · ${version.attempts} tentativa(s) de Roteiro · Revisores: ${summarizeReviews(version)}_`,
  );
  return lines.join('\n');
};

const summarizeReviews = (v: ChapterVersion): string => {
  const last = new Map(v.reviews.map((r) => [r.reviewer, r]));
  return (
    [...last.values()]
      .map((r) => `${r.reviewer} ${r.approved ? 'ok' : 'com ressalvas'}`)
      .join(', ') || 'nenhum'
  );
};
