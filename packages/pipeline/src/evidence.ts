import {
  chapterLabels,
  type ChapterSubject,
  type GraphNode,
  type Snippet,
} from '@onboarded/domain';
import type { PipelineDeps } from './types.js';

const MAX_SNIPPETS = 30;
const MAX_CHARS = 36_000;

export interface Evidence {
  /** Nome do assunto ("Media plan", "A Monks e o mercado"). */
  subject: string;
  /** Definição, Módulos, Times e outros fatos do grafo para o prompt. */
  details: string;
  names: string[];
  prerequisites: string[];
  snippets: Snippet[];
}

/** Título padrão do Capítulo antes do Roteiro existir. */
export const subjectTitle = async (
  { graph, organization }: Pick<PipelineDeps, 'graph' | 'organization'>,
  subject: ChapterSubject,
  language: string,
): Promise<string> => {
  if (subject.kind === 'company') return chapterLabels(language).company(organization.name);
  if (subject.kind === 'product') return chapterLabels(language).product(organization.name);
  return (await graph.getNode(subject.conceptId))?.name ?? 'Conceito';
};

const pushUnique = (list: Snippet[], seen: Set<string>, items: Snippet[]) => {
  for (const s of items) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    list.push(s);
  }
};

const cap = (snippets: Snippet[]): Snippet[] => {
  const out: Snippet[] = [];
  let size = 0;
  for (const s of snippets) {
    if (out.length >= MAX_SNIPPETS || size + s.text.length > MAX_CHARS) continue;
    out.push(s);
    size += s.text.length;
  }
  return out;
};

export const search = async (
  { graph, embeddings }: Pick<PipelineDeps, 'graph' | 'embeddings'>,
  query: string,
  limit: number,
): Promise<Snippet[]> => {
  let embedding: number[] | undefined;
  try {
    [embedding] = await embeddings.embed([query], 'query');
  } catch {
    embedding = undefined;
  }
  return (await graph.searchSnippets({ embedding, text: query, limit })).map((h) => h.snippet);
};

/**
 * Junta o material de um Capítulo a partir do grafo: os Trechos que provam o Conceito,
 * os Módulos que o implementam e seus Times, os pré-requisitos e uma busca híbrida.
 */
export const gatherEvidence = async (
  deps: PipelineDeps,
  subject: ChapterSubject,
  language: string,
): Promise<Evidence> => {
  const { graph, organization } = deps;
  const snippets: Snippet[] = [];
  const seen = new Set<string>();

  if (subject.kind === 'company' || subject.kind === 'product') {
    const sources = await graph.listSources();
    const publicSource = sources.find((s) => s.kind === 'public');
    const name = await subjectTitle(deps, subject, language);
    if (subject.kind === 'company') {
      if (publicSource) {
        const pages = await graph.listNodes({
          kind: 'public_page',
          sourceId: publicSource.id,
          limit: 30,
        });
        for (const p of pages) pushUnique(snippets, seen, await graph.snippetsOfNode(p.id));
      }
      pushUnique(
        snippets,
        seen,
        await search(deps, `${organization.name} empresa clientes mercado o que fazemos`, 12),
      );
    } else {
      const modules = await graph.listNodes({ kind: 'module', limit: 50 });
      for (const m of modules) {
        const readme = (await graph.snippetsOfNode(m.id))
          .filter((s) => /readme/i.test(s.locator))
          .slice(0, 2);
        pushUnique(snippets, seen, readme);
      }
      pushUnique(
        snippets,
        seen,
        await search(
          deps,
          `${organization.name} produto funcionalidades usuários fluxo principal`,
          15,
        ),
      );
    }
    const modules = await graph.listNodes({ kind: 'module', limit: 30 });
    return {
      subject: name,
      details:
        subject.kind === 'company'
          ? `Capítulo de boas-vindas: o que a ${organization.name} faz, para quem, como ganha dinheiro, o mercado e os concorrentes.${organization.website ? ` Site: ${organization.website}.` : ''}`
          : `Capítulo de boas-vindas: o que o produto da ${organization.name} faz e como suas partes se encaixam. Módulos conhecidos: ${modules.map((m) => m.name).join(', ') || 'nenhum'}.`,
      names: [name],
      prerequisites:
        subject.kind === 'product' ? [chapterLabels(language).company(organization.name)] : [],
      snippets: cap(snippets),
    };
  }

  const concept = await graph.getNode(subject.conceptId);
  if (!concept) throw new Error(`Conceito ${subject.conceptId} não existe`);
  const full = await graph.nodeWithEdges(concept.id);
  const incoming = full?.incoming ?? [];

  // 1. Provas diretas: o que explica e implementa o Conceito. Internas antes das públicas.
  const proofs = incoming
    .filter((e) => (e.edge.kind === 'explains' || e.edge.kind === 'implements') && e.snippet)
    .map((e) => e.snippet!)
    .sort((a, b) => Number(a.isPublic) - Number(b.isPublic));
  pushUnique(snippets, seen, proofs);

  // 2. Busca híbrida pelos nomes e pela definição.
  pushUnique(
    snippets,
    seen,
    await search(deps, [concept.name, ...concept.aliases, concept.summary ?? ''].join(' '), 15),
  );

  // 3. Módulos que implementam e Times donos (Capítulos citam Times, nunca pessoas).
  const modules = incoming.filter((e) => e.edge.kind === 'implements').map((e) => e.node);
  const teams = new Map<string, GraphNode>();
  for (const m of modules) {
    const mf = await graph.nodeWithEdges(m.id);
    for (const e of mf?.incoming ?? []) if (e.edge.kind === 'owns') teams.set(e.node.id, e.node);
    // PRs que alteram o Módulo e citam o Conceito dão o "dia a dia".
  }
  const prsAndTickets = incoming
    .filter(
      (e) =>
        e.edge.kind === 'explains' && (e.node.kind === 'pull_request' || e.node.kind === 'ticket'),
    )
    .map((e) => e.node.name);

  const prerequisites = incoming
    .filter((e) => e.edge.kind === 'prerequisite_of')
    .map((e) => e.node.name);
  const dependents = (full?.outgoing ?? [])
    .filter((e) => e.edge.kind === 'prerequisite_of')
    .map((e) => e.node.name);

  const details = [
    concept.summary
      ? `Definição no grafo (${concept.attributes.definitionOrigin === 'public' ? 'Fonte pública' : 'Fontes internas'}): ${concept.summary}`
      : null,
    modules.length ? `Módulos que implementam: ${modules.map((m) => m.name).join(', ')}.` : null,
    teams.size
      ? `Times donos desses Módulos: ${[...teams.values()].map((t) => t.name).join(', ')}.`
      : null,
    prsAndTickets.length
      ? `PRs e tickets que tratam do assunto: ${prsAndTickets.slice(0, 10).join('; ')}.`
      : null,
    dependents.length ? `Conceitos que dependem deste: ${dependents.join(', ')}.` : null,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    subject: concept.name,
    details,
    names: [concept.name, ...concept.aliases],
    prerequisites,
    snippets: cap(snippets),
  };
};
