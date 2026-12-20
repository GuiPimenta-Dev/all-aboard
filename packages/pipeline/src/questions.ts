import { domainError, err, ok, type Result, type Snippet } from '@onboarded/domain';
import { search } from './evidence.js';
import { renderForReview, sourceNames, toEvidence } from './generate.js';
import type { PipelineDeps } from './types.js';

const SEARCH_LIMIT = 10;

export interface Answer {
  /** Afirmações que o Revisor de fidelidade confirmou, cada uma com os Trechos que a provam. */
  claims: Array<{
    text: string;
    snippets: Array<{ snippetId: string; locator: string; url: string | null; isPublic: boolean }>;
  }>;
  /** A Dúvida pede um assunto inteiro: a página oferece virar Pedido (decisão 38). */
  tooBig: boolean;
  /** Afirmações que o Revisor tirou. */
  dropped: number;
}

/**
 * Responde uma Dúvida feita durante um Capítulo (decisões 38 e 47): curta, só com Trechos do grafo
 * (os do Capítulo e os de uma busca pela Dúvida), sabendo a seção em que o dev está, e conferida
 * pelo Revisor de fidelidade antes de sair. O que o Revisor não confirma não aparece.
 */
export const answerQuestion = async (
  deps: PipelineDeps,
  chapterId: string,
  input: { question: string; section?: string | null },
): Promise<Result<Answer>> => {
  const { learning, graph, llm, tasks, organization } = deps;
  const chapter = await learning.getChapter(chapterId);
  if (!chapter) return err(domainError('chapter.not_found', `Capítulo ${chapterId} não existe`));
  const version = chapter.currentVersionId
    ? await learning.getVersion(chapter.currentVersionId)
    : null;

  // Os Trechos do Capítulo primeiro, depois os que a busca pela Dúvida achar.
  const snippets: Snippet[] = [];
  const seen = new Set<string>();
  const add = (s: Snippet | null) => {
    if (!s || seen.has(s.id)) return;
    seen.add(s.id);
    snippets.push(s);
  };
  if (version)
    for (const c of await learning.citations(version.id))
      if (c.snippetId) add(await graph.getSnippet(c.snippetId));
  for (const s of await search(deps, `${chapter.title} ${input.question}`, SEARCH_LIMIT)) add(s);
  const empty: Answer = { claims: [], tooBig: false, dropped: 0 };
  if (!snippets.length) return ok(empty);

  const { refs, byShort } = toEvidence(snippets, await sourceNames(deps));
  const section = version?.script.sections.find((s) => s.kind === input.section);
  const answered = await llm.run(tasks.answerQuestion, {
    organization: organization.name,
    language: chapter.language,
    chapter: chapter.title,
    moment: section ? [section.heading, ...section.claims.map((c) => c.text)].join('\n') : null,
    question: input.question,
    snippets: refs,
  });
  if (!answered.ok) return answered;
  const { tooBig } = answered.value.output;

  // Só afirmações com prova válida, com ids únicos para o Revisor apontar.
  const claims = answered.value.output.claims
    .map((c, i) => ({
      id: `a${i + 1}`,
      text: c.text,
      snippetIds: [...new Set(c.snippetIds.filter((id) => byShort.has(id)))],
    }))
    .filter((c) => c.snippetIds.length);
  if (!claims.length) return ok({ ...empty, tooBig });

  const cited = new Set(claims.flatMap((c) => c.snippetIds));
  const review = await llm.run(tasks.reviewFidelity, {
    organization: organization.name,
    subject: chapter.title,
    script: renderForReview({
      title: input.question,
      sections: [{ kind: 'concept', heading: 'Resposta', claims }],
      gaps: [],
      seeAlso: [],
    }),
    snippets: refs.filter((r) => cited.has(r.id)),
  });
  if (!review.ok) return review;
  const { approved, issues } = review.value.output;
  // Reprovação sem afirmação apontada derruba a resposta inteira: na dúvida, não mostra.
  const flagged = new Set(issues.map((i) => i.claimId));
  const kept =
    !approved && !issues.some((i) => i.claimId) ? [] : claims.filter((c) => !flagged.has(c.id));

  return ok({
    tooBig,
    dropped: claims.length - kept.length,
    claims: kept.map((c) => ({
      text: c.text,
      snippets: c.snippetIds.map((id) => {
        const s = byShort.get(id)!;
        return { snippetId: s.id, locator: s.locator, url: s.url, isPublic: s.isPublic };
      }),
    })),
  });
};
