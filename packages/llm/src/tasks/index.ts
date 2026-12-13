import { z } from 'zod';
import type { LlmTask } from '@onboarded/domain';
import { fill, loadPrompt, renderSnippets } from '../prompt.js';

const SnippetRef = z.object({ id: z.string(), locator: z.string(), text: z.string() });

// ------------------------------------------------------------ extract-concepts

export const ExtractConceptsInput = z.object({
  organization: z.string(),
  sourceKind: z.string(),
  sourceName: z.string(),
  knownConcepts: z.array(z.string()),
  snippets: z.array(SnippetRef).min(1),
  maxConcepts: z.number().int().positive().default(15),
});

export const ExtractConceptsOutput = z.object({
  concepts: z.array(
    z.object({
      name: z.string().min(1),
      aliases: z.array(z.string()).default([]),
      definition: z.string().min(1),
      evidence: z
        .array(z.object({ snippetId: z.string(), relation: z.enum(['explains', 'implements']) }))
        .min(1),
    }),
  ),
});

const extractPrompt = loadPrompt('extract-concepts');
export const extractConceptsTask: LlmTask<
  z.input<typeof ExtractConceptsInput>,
  z.infer<typeof ExtractConceptsOutput>,
  z.infer<typeof ExtractConceptsInput>
> = {
  name: 'extract-concepts',
  version: extractPrompt.version,
  tier: 'strong',
  input: ExtractConceptsInput,
  output: ExtractConceptsOutput,
  render: (i) =>
    fill(extractPrompt.template, {
      organization: i.organization,
      sourceKind: i.sourceKind,
      sourceName: i.sourceName,
      maxConcepts: String(i.maxConcepts),
      knownConcepts: i.knownConcepts.length
        ? i.knownConcepts.map((c) => `- ${c}`).join('\n')
        : '(nenhum ainda)',
      snippets: renderSnippets(i.snippets),
    }),
};

// ------------------------------------------------------------ merge-concepts

export const MergeConceptsInput = z.object({
  organization: z.string(),
  concepts: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      aliases: z.array(z.string()),
      definition: z.string().nullable(),
    }),
  ),
});

export const MergeConceptsOutput = z.object({
  groups: z.array(
    z.object({
      keepId: z.string(),
      mergeIds: z.array(z.string()).min(1),
      canonicalName: z.string(),
    }),
  ),
});

const mergePrompt = loadPrompt('merge-concepts');
export const mergeConceptsTask: LlmTask<
  z.input<typeof MergeConceptsInput>,
  z.infer<typeof MergeConceptsOutput>,
  z.infer<typeof MergeConceptsInput>
> = {
  name: 'merge-concepts',
  version: mergePrompt.version,
  tier: 'fast',
  input: MergeConceptsInput,
  output: MergeConceptsOutput,
  render: (i) =>
    fill(mergePrompt.template, {
      organization: i.organization,
      concepts: i.concepts
        .map(
          (c) =>
            `- id=${c.id} | ${c.name}${c.aliases.length ? ` (também: ${c.aliases.join(', ')})` : ''} | ${c.definition ?? ''}`,
        )
        .join('\n'),
    }),
};

// ------------------------------------------------------------ link-prerequisites

export const LinkPrerequisitesInput = z.object({
  organization: z.string(),
  concepts: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      definition: z.string().nullable(),
      snippets: z.array(SnippetRef),
    }),
  ),
});

export const LinkPrerequisitesOutput = z.object({
  prerequisites: z.array(
    z.object({
      beforeId: z.string(),
      afterId: z.string(),
      snippetId: z.string(),
      rationale: z.string(),
    }),
  ),
});

const prereqPrompt = loadPrompt('link-prerequisites');
export const linkPrerequisitesTask: LlmTask<
  z.input<typeof LinkPrerequisitesInput>,
  z.infer<typeof LinkPrerequisitesOutput>,
  z.infer<typeof LinkPrerequisitesInput>
> = {
  name: 'link-prerequisites',
  version: prereqPrompt.version,
  tier: 'strong',
  input: LinkPrerequisitesInput,
  output: LinkPrerequisitesOutput,
  render: (i) =>
    fill(prereqPrompt.template, {
      organization: i.organization,
      concepts: i.concepts
        .map(
          (c) => `## ${c.name} (id=${c.id})\n${c.definition ?? ''}\n${renderSnippets(c.snippets)}`,
        )
        .join('\n\n'),
    }),
};

// ------------------------------------------------------------ research-organization

export const ResearchInput = z.object({
  organization: z.string(),
  website: z.string().nullable(),
  unexplainedConcepts: z.array(z.string()),
  maxPages: z.number().int().positive().default(12),
});

export const ResearchOutput = z.object({
  pages: z.array(
    z.object({
      url: z.string().url(),
      title: z.string(),
      category: z.enum([
        'company',
        'product',
        'market',
        'competitor',
        'news',
        'review',
        'glossary',
        'other',
      ]),
      excerpts: z.array(z.object({ text: z.string().min(1), about: z.string() })).min(1),
    }),
  ),
  concepts: z.array(
    z.object({
      name: z.string(),
      aliases: z.array(z.string()).default([]),
      definition: z.string(),
      pageIndex: z.number().int().nonnegative(),
      excerptIndex: z.number().int().nonnegative(),
    }),
  ),
});

const researchPrompt = loadPrompt('research-organization');
export const researchTask: LlmTask<
  z.input<typeof ResearchInput>,
  z.infer<typeof ResearchOutput>,
  z.infer<typeof ResearchInput>
> = {
  name: 'research-organization',
  version: researchPrompt.version,
  tier: 'strong',
  tools: ['WebSearch', 'WebFetch'],
  input: ResearchInput,
  output: ResearchOutput,
  render: (i) =>
    fill(researchPrompt.template, {
      organization: i.organization,
      website: i.website ?? '(não informado: ache o site oficial)',
      unexplainedConcepts: i.unexplainedConcepts.length
        ? i.unexplainedConcepts.join(', ')
        : '(nenhum)',
      maxPages: String(i.maxPages),
    }),
};

export type ExtractConceptsResult = z.infer<typeof ExtractConceptsOutput>;
export type ResearchResult = z.infer<typeof ResearchOutput>;
