import type {
  EmbeddingPort,
  GraphRepository,
  LlmPort,
  LlmTask,
  Logger,
  Organization,
  SourceConnector,
  SourceKind,
} from '@onboarded/domain';

/** Formas das tarefas de LLM que os casos de uso usam. As tarefas reais vêm de @onboarded/llm, ligadas pelo app. */
type SnippetRef = { id: string; locator: string; text: string };

export interface ExtractConceptsIn {
  organization: string;
  sourceKind: string;
  sourceName: string;
  knownConcepts: string[];
  snippets: SnippetRef[];
  maxConcepts?: number;
}
export interface ExtractConceptsOut {
  concepts: Array<{
    name: string;
    aliases: string[];
    definition: string;
    evidence: Array<{ snippetId: string; relation: 'explains' | 'implements' }>;
  }>;
}
export interface MergeConceptsIn {
  organization: string;
  concepts: Array<{ id: string; name: string; aliases: string[]; definition: string | null }>;
}
export interface MergeConceptsOut {
  groups: Array<{ keepId: string; mergeIds: string[]; canonicalName: string }>;
}
export interface LinkPrerequisitesIn {
  organization: string;
  concepts: Array<{ id: string; name: string; definition: string | null; snippets: SnippetRef[] }>;
}
export interface LinkPrerequisitesOut {
  prerequisites: Array<{ beforeId: string; afterId: string; snippetId: string; rationale: string }>;
}
export interface ResearchIn {
  organization: string;
  website: string | null;
  unexplainedConcepts: string[];
  maxPages?: number;
}
export interface ResearchOut {
  pages: Array<{
    url: string;
    title: string;
    category: string;
    excerpts: Array<{ text: string; about: string }>;
  }>;
  concepts: Array<{
    name: string;
    aliases: string[];
    definition: string;
    pageIndex: number;
    excerptIndex: number;
  }>;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Tasks {
  extractConcepts: LlmTask<ExtractConceptsIn, ExtractConceptsOut, any>;
  mergeConcepts: LlmTask<MergeConceptsIn, MergeConceptsOut, any>;
  linkPrerequisites: LlmTask<LinkPrerequisitesIn, LinkPrerequisitesOut, any>;
  research: LlmTask<ResearchIn, ResearchOut, any>;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface Deps {
  repo: GraphRepository;
  connectors: Map<SourceKind, SourceConnector>;
  llm: LlmPort;
  embeddings: EmbeddingPort;
  tasks: Tasks;
  organization: Organization;
  logger: Logger;
}
