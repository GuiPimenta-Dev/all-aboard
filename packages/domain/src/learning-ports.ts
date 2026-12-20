import type {
  Chapter,
  ChapterCitation,
  ChapterStatus,
  ChapterSubject,
  ChapterVersion,
  Request,
  Review,
  Script,
  ScriptGap,
  Trail,
  TrailItem,
  TrailKind,
  TrailStatus,
} from './learning.js';

/** Chave estável do assunto de um Capítulo: "concept:<id>", "company" ou "product". */
export const subjectKey = (s: ChapterSubject): string =>
  s.kind === 'concept' ? `concept:${s.conceptId}` : s.kind;

export interface StaleCitation {
  chapterId: string;
  versionId: string;
  citation: ChapterCitation;
  /** Texto atual do Trecho; null se ele sumiu da Fonte (decisão 83). */
  currentText: string | null;
  currentHash: string | null;
  currentVersion: string | null;
}

export interface ChapterPatch {
  status?: ChapterStatus;
  statusReason?: string | null;
  title?: string;
}

export interface LearningRepository {
  // Pedidos
  createRequest(input: { text: string; language: string }): Promise<Request>;
  getRequest(id: string): Promise<Request | null>;
  setRequestTrail(requestId: string, trailId: string): Promise<void>;

  // Trilhas
  createTrail(input: {
    kind: TrailKind;
    requestId: string | null;
    language: string;
    title: string;
    status: TrailStatus;
  }): Promise<Trail>;
  getTrail(id: string): Promise<Trail | null>;
  listTrails(limit?: number): Promise<Trail[]>;
  updateTrail(
    id: string,
    patch: {
      status?: TrailStatus;
      statusReason?: string | null;
      title?: string;
      gaps?: ScriptGap[];
    },
  ): Promise<void>;
  setTrailItems(trailId: string, items: TrailItem[]): Promise<void>;
  /** Trilhas que contêm o Capítulo (para liberar a Trilha quando o último Capítulo fica pronto). */
  trailsWithChapter(chapterId: string): Promise<Trail[]>;

  // Capítulos
  findChapter(subject: ChapterSubject, language: string): Promise<Chapter | null>;
  createChapter(input: {
    nodeId: string;
    subject: ChapterSubject;
    language: string;
    title: string;
  }): Promise<Chapter>;
  getChapter(id: string): Promise<Chapter | null>;
  listChapters(filter?: {
    status?: ChapterStatus;
    subject?: ChapterSubject;
    limit?: number;
  }): Promise<Chapter[]>;
  updateChapter(id: string, patch: ChapterPatch): Promise<void>;
  addRejections(id: string, n: number): Promise<void>;

  // Versões do Roteiro
  saveVersion(input: {
    chapterId: string;
    script: Script;
    reviews: Review[];
    attempts: number;
    citations: Omit<ChapterCitation, 'versionId'>[];
  }): Promise<ChapterVersion>;
  getVersion(id: string): Promise<ChapterVersion | null>;
  citations(versionId: string): Promise<ChapterCitation[]>;

  // Frescor (ADR 0008)
  /** Citações da versão atual de Capítulos prontos cujo Trecho mudou ou sumiu. */
  staleCitations(): Promise<StaleCitation[]>;
  /** Aceita a versão atual dos Trechos citados (a triagem disse que a mudança não importa). */
  acceptCurrentSnippets(versionId: string, snippetIds: string[]): Promise<void>;

  // Uso
  markSeen(chapterId: string): Promise<void>;
  seenChapterIds(): Promise<string[]>;
  /** "Entendi", "não entendi" (somam no Capítulo) e Dúvidas do botão perguntar (só guardadas). */
  addFeedback(input: {
    chapterId: string;
    kind: 'understood' | 'confused' | 'question';
    note: string | null;
  }): Promise<void>;
}
