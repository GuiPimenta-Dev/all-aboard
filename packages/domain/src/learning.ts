/**
 * Entidades do aprendizado (M2): Pedido, Trilha, Capítulo e Roteiro (Grills 5, 7 e 8).
 */

/** Estrutura de todo Capítulo, igual à dos vídeos do Guilherme (decisão 32). */
export const SCRIPT_SECTIONS = [
  'why_it_matters',
  'concept',
  'in_practice',
  'common_mistakes',
  'what_to_say',
] as const;
export type ScriptSectionKind = (typeof SCRIPT_SECTIONS)[number];

export const SECTION_TITLES: Record<ScriptSectionKind, string> = {
  why_it_matters: 'Por que importa',
  concept: 'O Conceito',
  in_practice: 'Como aparece no código e no dia a dia',
  common_mistakes: 'Erros comuns',
  what_to_say: 'O que você precisa saber dizer',
};

/** Uma afirmação do Roteiro. Toda afirmação cita ao menos um Trecho (ADR 0011). */
export interface ScriptClaim {
  id: string;
  text: string;
  snippetIds: string[];
}

export interface ScriptSection {
  kind: ScriptSectionKind;
  heading: string;
  claims: ScriptClaim[];
}

/** Lacuna declarada: o que o Capítulo não pôde afirmar por falta de prova. */
export interface ScriptGap {
  topic: string;
  reason: string;
}

export interface Script {
  title: string;
  sections: ScriptSection[];
  gaps: ScriptGap[];
  /** Capítulos pré-requisito que o Roteiro manda ver (decisão 27). */
  seeAlso: string[];
}

/** Do que trata um Capítulo: um Conceito principal, ou um dos Capítulos fixos da Trilha de boas-vindas. */
export type ChapterSubject =
  { kind: 'concept'; conceptId: string } | { kind: 'company' } | { kind: 'product' };

/** Estados do Capítulo, que alimentam o progresso que o dev vê (decisão 73). */
/** scenes, narrating e rendering só existem com vídeo ligado (M3). */
export type ChapterStatus =
  | 'pending'
  | 'scripting'
  | 'reviewing'
  | 'scenes'
  | 'narrating'
  | 'rendering'
  | 'ready'
  | 'failed'
  | 'outdated';

export interface Chapter {
  id: string;
  /** Nó do Capítulo no Grafo de contexto (ADR 0008). */
  nodeId: string;
  subject: ChapterSubject;
  language: string;
  title: string;
  status: ChapterStatus;
  /** Versão atual do Roteiro, ou null se ainda não há uma pronta. */
  currentVersionId: string | null;
  /** Razão do estado atual (falha, desatualização). */
  statusReason: string | null;
  /** Sinal de qualidade (decisão 8b). */
  rejections: number;
  confusedCount: number;
  understoodCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export type ReviewerKind = 'fidelity' | 'freshness' | 'didactics' | 'sensitivity';

export interface ReviewIssue {
  claimId: string | null;
  problem: string;
  /** remove: a afirmação sai (sem prova, dado pessoal); fix: reescrever. */
  action: 'remove' | 'fix';
}

export interface Review {
  reviewer: ReviewerKind;
  attempt: number;
  approved: boolean;
  issues: ReviewIssue[];
  promptVersion: string;
}

export interface ChapterVersion {
  id: string;
  chapterId: string;
  number: number;
  script: Script;
  reviews: Review[];
  attempts: number;
  createdAt: Date;
}

/** Trecho citado por uma versão de Roteiro, com a foto do texto na hora da citação (para a triagem, ADR 0008). */
export interface ChapterCitation {
  versionId: string;
  snippetId: string | null;
  locator: string;
  url: string | null;
  contentHash: string;
  textAtCitation: string;
  isPublic: boolean;
}

export interface Request {
  id: string;
  text: string;
  language: string;
  trailId: string | null;
  createdAt: Date;
}

export type TrailKind = 'request' | 'welcome';
/** draft: o dev vê e ajusta antes de gerar (decisão 29). */
export type TrailStatus = 'planning' | 'draft' | 'generating' | 'ready' | 'failed';

export interface TrailItem {
  chapterId: string;
  position: number;
  /** true se o Capítulo já existia e foi reaproveitado. */
  reused: boolean;
  /** Por que entrou: alvo do Pedido ou pré-requisito. */
  reason: 'target' | 'prerequisite' | 'welcome' | 'confusion';
}

export interface Trail {
  id: string;
  kind: TrailKind;
  requestId: string | null;
  language: string;
  title: string;
  status: TrailStatus;
  statusReason: string | null;
  items: TrailItem[];
  /** "Não temos Fonte sobre isto" (decisão 30). */
  gaps: ScriptGap[];
  createdAt: Date;
  updatedAt: Date;
}
