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

/**
 * Os textos fixos que o código escreve num Capítulo (vídeo, página e Markdown), no idioma dele
 * (decisão 37). O resto vem da LLM, que já escreve no idioma pedido.
 */
export interface ChapterLabels {
  sections: Record<ScriptSectionKind, string>;
  checkpoint: string;
  company: (organization: string) => string;
  product: (organization: string) => string;
  changed: string;
  preparing: string;
  seeAlso: string;
  gaps: string;
  publicSource: string;
  footer: (version: number, attempts: number, reviews: string) => string;
  reviewed: (approved: boolean) => string;
  noReviews: string;
}

const LABELS: Record<'pt' | 'en' | 'es', ChapterLabels> = {
  pt: {
    sections: {
      why_it_matters: 'Por que importa',
      concept: 'O Conceito',
      in_practice: 'Como aparece no código e no dia a dia',
      common_mistakes: 'Erros comuns',
      what_to_say: 'O que você precisa saber dizer',
    },
    checkpoint: 'Faz sentido?',
    company: (o) => `${o} e o mercado`,
    product: (o) => `O produto da ${o}`,
    changed: 'Isto mudou.',
    preparing: 'Uma versão nova está sendo preparada.',
    seeAlso: 'Veja também:',
    gaps: 'O que ainda não sabemos',
    publicSource: 'Fonte pública',
    footer: (v, a, r) => `Versão ${v} · ${a} tentativa(s) de Roteiro · Revisores: ${r}`,
    reviewed: (ok) => (ok ? 'ok' : 'com ressalvas'),
    noReviews: 'nenhum',
  },
  en: {
    sections: {
      why_it_matters: 'Why it matters',
      concept: 'The Concept',
      in_practice: 'In the code and day to day',
      common_mistakes: 'Common mistakes',
      what_to_say: 'What you need to be able to say',
    },
    checkpoint: 'Does it make sense?',
    company: (o) => `${o} and its market`,
    product: (o) => `The ${o} product`,
    changed: 'This changed.',
    preparing: 'A new version is being prepared.',
    seeAlso: 'See also:',
    gaps: 'What we do not know yet',
    publicSource: 'public Source',
    footer: (v, a, r) => `Version ${v} · ${a} script attempt(s) · Reviewers: ${r}`,
    reviewed: (ok) => (ok ? 'ok' : 'with caveats'),
    noReviews: 'none',
  },
  es: {
    sections: {
      why_it_matters: 'Por qué importa',
      concept: 'El Concepto',
      in_practice: 'En el código y en el día a día',
      common_mistakes: 'Errores comunes',
      what_to_say: 'Lo que necesitas saber decir',
    },
    checkpoint: '¿Tiene sentido?',
    company: (o) => `${o} y su mercado`,
    product: (o) => `El producto de ${o}`,
    changed: 'Esto cambió.',
    preparing: 'Se está preparando una nueva versión.',
    seeAlso: 'Ver también:',
    gaps: 'Lo que todavía no sabemos',
    publicSource: 'Fuente pública',
    footer: (v, a, r) => `Versión ${v} · ${a} intento(s) de guion · Revisores: ${r}`,
    reviewed: (ok) => (ok ? 'ok' : 'con reservas'),
    noReviews: 'ninguno',
  },
};

/** Textos fixos de um idioma; idioma sem tradução cai no inglês. */
export const chapterLabels = (language: string): ChapterLabels =>
  LABELS[language.slice(0, 2).toLowerCase() as keyof typeof LABELS] ?? LABELS.en;

/** Títulos das seções em português, o idioma da interface. */
export const SECTION_TITLES = LABELS.pt.sections;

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
