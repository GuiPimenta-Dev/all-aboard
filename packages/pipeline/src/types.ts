import type { VideoDeps } from './video.js';
import type {
  EmbeddingPort,
  GraphRepository,
  LearningRepository,
  LlmPort,
  LlmTask,
  Logger,
  Organization,
  ScriptGap,
} from '@onboarded/domain';

/** Formas das tarefas de LLM do M2. As reais vêm de @onboarded/llm, ligadas pela raiz de composição. */
export interface EvidenceRef {
  id: string;
  locator: string;
  kind: string;
  source: string;
  version: string;
  isPublic: boolean;
  text: string;
}

export interface ScriptDraft {
  title: string;
  sections: Array<{
    kind: 'why_it_matters' | 'concept' | 'in_practice' | 'common_mistakes' | 'what_to_say';
    heading: string;
    claims: Array<{ id: string; text: string; snippetIds: string[] }>;
  }>;
  gaps: ScriptGap[];
  seeAlso: string[];
}

export interface PlanTrailIn {
  organization: string;
  request: string;
  language: string;
  candidates: Array<{
    id: string;
    name: string;
    aliases: string[];
    definition: string | null;
    evidence: string[];
  }>;
  maxTargets?: number;
}
export interface PlanTrailOut {
  title: string;
  targets: Array<{ conceptId: string; why: string }>;
  gaps: ScriptGap[];
}
export interface WriteScriptIn {
  organization: string;
  language: string;
  subject: string;
  subjectDetails: string;
  names: string[];
  prerequisites: string[];
  snippets: EvidenceRef[];
  previous?: { script: string; issues: string[] } | null;
}
export interface ReviewIn {
  organization: string;
  subject: string;
  script: string;
  snippets: EvidenceRef[];
}
export interface ReviewOut {
  approved: boolean;
  issues: Array<{ claimId: string | null; problem: string; action: 'remove' | 'fix' }>;
}
export interface TriageIn {
  chapter: string;
  claims: string[];
  locator: string;
  before: string;
  after: string;
}
export interface TriageOut {
  matters: boolean;
  reason: string;
}

export interface AnswerQuestionIn {
  organization: string;
  language: string;
  chapter: string;
  moment?: string | null;
  question: string;
  snippets: EvidenceRef[];
}
export interface AnswerQuestionOut {
  claims: Array<{ id: string; text: string; snippetIds: string[] }>;
  tooBig: boolean;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface PipelineTasks {
  planTrail: LlmTask<PlanTrailIn, PlanTrailOut, any>;
  writeScript: LlmTask<WriteScriptIn, ScriptDraft, any>;
  reviewFidelity: LlmTask<ReviewIn, ReviewOut, any>;
  reviewFreshness: LlmTask<ReviewIn, ReviewOut, any>;
  reviewDidactics: LlmTask<ReviewIn, ReviewOut, any>;
  reviewSensitivity: LlmTask<ReviewIn, ReviewOut, any>;
  triageChange: LlmTask<TriageIn, TriageOut, any>;
  answerQuestion: LlmTask<AnswerQuestionIn, AnswerQuestionOut, any>;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface PipelineDeps {
  graph: GraphRepository;
  learning: LearningRepository;
  llm: LlmPort;
  embeddings: EmbeddingPort;
  tasks: PipelineTasks;
  organization: Organization;
  logger: Logger;
  /** Roda o Pesquisador sobre assuntos que o grafo não cobre (decisão 30). Opcional. */
  research?: (topics: string[]) => Promise<void>;
  /** Até quantas reescritas por Roteiro (ADR 0011). */
  maxRewrites?: number;
  /**
   * Vídeo (M3). Com ele, o Capítulo só fica pronto depois do vídeo. `inline` faz o vídeo no
   * mesmo processo (CLI); sem `inline`, o worker manda o render para o worker-render.
   */
  video?: { deps: VideoDeps; inline: boolean };
}
