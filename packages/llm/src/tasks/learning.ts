import { z } from 'zod';
import type { LlmTask } from '@onboarded/domain';
import { fill, loadPrompt } from '../prompt.js';

/** Trecho como a LLM o vê: id curto, local, tipo, Fonte, versão e se é público. */
export const EvidenceSnippet = z.object({
  id: z.string(),
  locator: z.string(),
  kind: z.string(),
  source: z.string(),
  version: z.string(),
  isPublic: z.boolean(),
  text: z.string(),
});
export type EvidenceSnippet = z.infer<typeof EvidenceSnippet>;

export const renderEvidence = (items: EvidenceSnippet[]): string =>
  items
    .map(
      (s) =>
        `<trecho id="${s.id}" local="${s.locator}" tipo="${s.kind}" fonte="${s.source}" versao="${s.version}" publico="${s.isPublic ? 'sim' : 'nao'}">\n${s.text}\n</trecho>`,
    )
    .join('\n\n');

const SectionKind = z.enum([
  'why_it_matters',
  'concept',
  'in_practice',
  'common_mistakes',
  'what_to_say',
]);

export const ScriptSchema = z.object({
  title: z.string().min(1),
  sections: z
    .array(
      z.object({
        kind: SectionKind,
        heading: z.string(),
        claims: z.array(
          z.object({ id: z.string(), text: z.string().min(1), snippetIds: z.array(z.string()) }),
        ),
      }),
    )
    .min(1),
  gaps: z.array(z.object({ topic: z.string(), reason: z.string() })).default([]),
  seeAlso: z.array(z.string()).default([]),
});
export type ScriptOutput = z.infer<typeof ScriptSchema>;

/** Roteiro em texto para os Revisores, com o id de cada afirmação e os Trechos que cita. */
export const renderScriptForReview = (s: ScriptOutput): string =>
  [
    `# ${s.title}`,
    ...s.sections.map((sec) =>
      [
        `## [${sec.kind}] ${sec.heading}`,
        ...sec.claims.map(
          (c) => `(${c.id}) ${c.text} [cita: ${c.snippetIds.join(', ') || 'nada'}]`,
        ),
      ].join('\n'),
    ),
  ].join('\n\n');

// ------------------------------------------------------------ plan-trail

export const PlanTrailInput = z.object({
  organization: z.string(),
  request: z.string().min(1),
  language: z.string(),
  candidates: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      aliases: z.array(z.string()),
      definition: z.string().nullable(),
      evidence: z.array(z.string()),
    }),
  ),
  maxTargets: z.number().int().positive().default(6),
});
export const PlanTrailOutput = z.object({
  title: z.string(),
  targets: z.array(z.object({ conceptId: z.string(), why: z.string() })),
  gaps: z.array(z.object({ topic: z.string(), reason: z.string() })).default([]),
});

const planPrompt = loadPrompt('plan-trail');
export const planTrailTask: LlmTask<
  z.input<typeof PlanTrailInput>,
  z.infer<typeof PlanTrailOutput>,
  z.infer<typeof PlanTrailInput>
> = {
  name: 'plan-trail',
  version: planPrompt.version,
  tier: 'strong',
  input: PlanTrailInput,
  output: PlanTrailOutput,
  render: (i) =>
    fill(planPrompt.template, {
      organization: i.organization,
      request: i.request,
      language: i.language,
      maxTargets: String(i.maxTargets),
      candidates: i.candidates
        .map(
          (c) =>
            `- id=${c.id} | ${c.name}${c.aliases.length ? ` (também: ${c.aliases.join(', ')})` : ''} | ${c.definition ?? 'sem definição'}${c.evidence.length ? `\n  Trechos: ${c.evidence.map((e) => e.replace(/\s+/g, ' ').slice(0, 300)).join(' … ')}` : ''}`,
        )
        .join('\n'),
    }),
};

// ------------------------------------------------------------ write-script

export const WriteScriptInput = z.object({
  organization: z.string(),
  language: z.string(),
  subject: z.string(),
  subjectDetails: z.string(),
  names: z.array(z.string()),
  prerequisites: z.array(z.string()),
  snippets: z.array(EvidenceSnippet).min(1),
  previous: z
    .object({ script: z.string(), issues: z.array(z.string()) })
    .nullable()
    .default(null),
});

const writePrompt = loadPrompt('write-script');
export const writeScriptTask: LlmTask<
  z.input<typeof WriteScriptInput>,
  ScriptOutput,
  z.infer<typeof WriteScriptInput>
> = {
  name: 'write-script',
  version: writePrompt.version,
  tier: 'strong',
  input: WriteScriptInput,
  output: ScriptSchema,
  render: (i) =>
    fill(writePrompt.template, {
      organization: i.organization,
      language: i.language,
      subject: i.subject,
      subjectDetails: i.subjectDetails,
      names: i.names.join(', ') || i.subject,
      prerequisites: i.prerequisites.length
        ? `\nPré-requisitos que o dev verá em Capítulos anteriores (pode remeter a eles em \`seeAlso\` e não precisa reexplicá-los): ${i.prerequisites.join(', ')}.\n`
        : '',
      feedback: i.previous
        ? `\nEsta é uma reescrita. Versão anterior:\n<roteiro_anterior>\n${i.previous.script}\n</roteiro_anterior>\nOs Revisores apontaram (corrija todos; o que não tiver prova, tire e declare em gaps):\n${i.previous.issues.map((x) => `- ${x}`).join('\n')}\n`
        : '',
      snippets: renderEvidence(i.snippets),
    }),
};

// ------------------------------------------------------------ Revisores (ADR 0011)

export const ReviewInput = z.object({
  organization: z.string(),
  subject: z.string(),
  script: z.string(),
  snippets: z.array(EvidenceSnippet),
});
export const ReviewOutput = z.object({
  approved: z.boolean(),
  issues: z.array(
    z.object({
      claimId: z.string().nullable(),
      problem: z.string(),
      action: z.enum(['remove', 'fix']),
    }),
  ),
});
export type ReviewOutput = z.infer<typeof ReviewOutput>;

const reviewer = (
  kind: 'fidelity' | 'freshness' | 'didactics' | 'sensitivity',
  tier: 'strong' | 'fast',
) => {
  const p = loadPrompt(`review-${kind}`);
  const task: LlmTask<z.input<typeof ReviewInput>, ReviewOutput, z.infer<typeof ReviewInput>> = {
    name: `review-${kind}`,
    version: p.version,
    tier,
    input: ReviewInput,
    output: ReviewOutput,
    render: (i) => {
      const vars: Record<string, string> = {
        organization: i.organization,
        subject: i.subject,
        script: i.script,
        snippets: renderEvidence(i.snippets),
      };
      return fill(p.template, vars);
    },
  };
  return task;
};

export const reviewFidelityTask = reviewer('fidelity', 'strong');
export const reviewFreshnessTask = reviewer('freshness', 'strong');
export const reviewDidacticsTask = reviewer('didactics', 'strong');
export const reviewSensitivityTask = reviewer('sensitivity', 'fast');

// ------------------------------------------------------------ answer-question (decisões 38 e 47)

export const AnswerQuestionInput = z.object({
  organization: z.string(),
  language: z.string(),
  chapter: z.string(),
  /** O trecho do Capítulo em que o dev está, se a página souber. */
  moment: z.string().nullable().default(null),
  question: z.string().min(1),
  snippets: z.array(EvidenceSnippet),
});
export const AnswerQuestionOutput = z.object({
  claims: z
    .array(z.object({ id: z.string(), text: z.string().min(1), snippetIds: z.array(z.string()) }))
    .max(3),
  tooBig: z.boolean(),
});

const answerPrompt = loadPrompt('answer-question');
export const answerQuestionTask: LlmTask<
  z.input<typeof AnswerQuestionInput>,
  z.infer<typeof AnswerQuestionOutput>,
  z.infer<typeof AnswerQuestionInput>
> = {
  name: 'answer-question',
  version: answerPrompt.version,
  tier: 'fast',
  input: AnswerQuestionInput,
  output: AnswerQuestionOutput,
  render: (i) =>
    fill(answerPrompt.template, {
      organization: i.organization,
      language: i.language,
      chapter: i.chapter,
      moment: i.moment
        ? `\nNeste momento o Capítulo está dizendo:\n<momento>\n${i.moment}\n</momento>\n`
        : '',
      question: i.question,
      snippets: renderEvidence(i.snippets),
    }),
};

// ------------------------------------------------------------ triage-change (ADR 0008)

export const TriageInput = z.object({
  chapter: z.string(),
  claims: z.array(z.string()),
  locator: z.string(),
  before: z.string(),
  after: z.string(),
});
export const TriageOutput = z.object({ matters: z.boolean(), reason: z.string() });

const triagePrompt = loadPrompt('triage-change');
export const triageChangeTask: LlmTask<
  z.input<typeof TriageInput>,
  z.infer<typeof TriageOutput>,
  z.infer<typeof TriageInput>
> = {
  name: 'triage-change',
  version: triagePrompt.version,
  tier: 'fast',
  input: TriageInput,
  output: TriageOutput,
  render: (i) =>
    fill(triagePrompt.template, {
      chapter: i.chapter,
      claims: i.claims.length
        ? i.claims.map((c) => `- ${c}`).join('\n')
        : '(nenhuma afirmação cita diretamente)',
      locator: i.locator,
      before: i.before,
      after: i.after,
    }),
};
