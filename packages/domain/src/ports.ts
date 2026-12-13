import type { z } from 'zod';
import type { Result } from './result.js';
import type {
  EdgeKind,
  GraphEdge,
  GraphNode,
  NodeKind,
  Snippet,
  SnippetKind,
  SnippetSearchHit,
  Source,
  SourceKind,
} from './entities.js';

// ---------------------------------------------------------------------------
// Fontes (conectores). Cada conector produz itens crus; a ingestão os transforma
// em nós, Trechos e ligações.
// ---------------------------------------------------------------------------

export interface RawSnippet {
  kind: SnippetKind;
  locator: string;
  version: string;
  text: string;
  url: string | null;
}

/** Referência a outro item que o conector já sabe ligar (ex.: PR que cita um ticket). */
export interface RawLink {
  kind: EdgeKind;
  /** Direção: este item é a origem (`out`) ou o destino (`in`). */
  direction: 'out' | 'in';
  targetKind: NodeKind;
  targetKey: string;
  targetName?: string;
  /** Locator de um Trecho deste item que prova a ligação. */
  proofLocator: string | null;
  rationale?: string;
}

export interface RawItem {
  nodeKind: NodeKind;
  key: string;
  name: string;
  summary: string | null;
  url: string | null;
  attributes: Record<string, unknown>;
  snippets: RawSnippet[];
  links: RawLink[];
}

export interface ScanResult {
  items: RawItem[];
  /**
   * Chaves de todos os nós destes tipos que existem hoje na Fonte. Nós da Fonte desses tipos
   * fora da lista sumiram e são apagados com seus Trechos (decisão 83). Null = varredura incremental.
   */
  complete: { kinds: NodeKind[]; keys: string[] } | null;
  cursor: string | null;
}

export interface SourceConnector {
  readonly kind: SourceKind;
  scan(source: Source): Promise<Result<ScanResult>>;
}

// ---------------------------------------------------------------------------
// LLM. Cada uso é uma tarefa tipada (decisão 72).
// ---------------------------------------------------------------------------

export type ModelTier = 'strong' | 'fast';

/** I = entrada aceita, P = entrada depois de validada (com padrões), O = saída. */
export interface LlmTask<I, O, P = I> {
  /** Ex.: "extract-concepts". */
  name: string;
  /** Versão do prompt, gravada junto do resultado. */
  version: string;
  tier: ModelTier;
  input: z.ZodType<P, I>;
  output: z.ZodType<O, unknown>;
  /** Prompt montado a partir da entrada validada. */
  render(input: P): string;
  /** Ferramentas do Claude Code liberadas para a tarefa (ex.: WebSearch). Padrão: nenhuma. */
  tools?: string[];
}

export interface LlmRun<O> {
  output: O;
  task: string;
  promptVersion: string;
  model: string;
  durationMs: number;
  costUsd: number | null;
}

export interface LlmPort {
  run<I, O, P>(task: LlmTask<I, O, P>, input: I): Promise<Result<LlmRun<O>>>;
}

export interface EmbeddingPort {
  readonly dimensions: number;
  readonly model: string;
  embed(texts: string[], purpose: 'document' | 'query'): Promise<number[][]>;
}

// ---------------------------------------------------------------------------
// Grafo (banco). Implementado pelo adaptador Drizzle em @onboarded/grafo.
// ---------------------------------------------------------------------------

export interface UpsertNode {
  kind: NodeKind;
  key: string;
  name: string;
  summary?: string | null;
  aliases?: string[];
  sourceId?: string | null;
  url?: string | null;
  attributes?: Record<string, unknown>;
}

export interface UpsertSnippet {
  sourceId: string;
  kind: SnippetKind;
  locator: string;
  version: string;
  text: string;
  url: string | null;
  nodeId: string | null;
  isPublic: boolean;
}

export interface UpsertEdge {
  kind: EdgeKind;
  fromId: string;
  toId: string;
  snippetId: string | null;
  rationale?: string | null;
  origin: string;
}

export interface SnippetUpsertOutcome {
  snippet: Snippet;
  status: 'created' | 'changed' | 'unchanged';
}

export interface NodeWithEdges {
  node: GraphNode;
  outgoing: Array<{ edge: GraphEdge; node: GraphNode; snippet: Snippet | null }>;
  incoming: Array<{ edge: GraphEdge; node: GraphNode; snippet: Snippet | null }>;
}

export interface GraphStats {
  nodes: Record<string, number>;
  edges: Record<string, number>;
  snippets: number;
  snippetsWithoutEmbedding: number;
  sources: number;
}

export interface GraphRepository {
  // Fontes
  upsertSource(input: Omit<Source, 'id' | 'lastScannedAt' | 'cursor'>): Promise<Source>;
  listSources(): Promise<Source[]>;
  getSource(id: string): Promise<Source | null>;
  markScanned(sourceId: string, cursor: string | null): Promise<void>;

  // Nós
  upsertNode(input: UpsertNode): Promise<GraphNode>;
  getNode(id: string): Promise<GraphNode | null>;
  findNodeByKey(kind: NodeKind, key: string): Promise<GraphNode | null>;
  listNodes(filter: {
    kind?: NodeKind;
    sourceId?: string;
    limit?: number;
    offset?: number;
  }): Promise<GraphNode[]>;
  searchNodesByName(query: string, kind?: NodeKind, limit?: number): Promise<GraphNode[]>;
  deleteNodes(ids: string[]): Promise<void>;
  /** Junta `fromIds` em `intoId`: move ligações e soma sinônimos (decisão 28). */
  mergeNodes(intoId: string, fromIds: string[], aliases: string[]): Promise<void>;
  nodeWithEdges(id: string): Promise<NodeWithEdges | null>;

  // Trechos
  upsertSnippet(input: UpsertSnippet): Promise<SnippetUpsertOutcome>;
  getSnippet(id: string): Promise<Snippet | null>;
  findSnippet(sourceId: string, locator: string): Promise<Snippet | null>;
  snippetsOfNode(nodeId: string): Promise<Snippet[]>;
  /** Apaga Trechos de um nó que não estão em `keepLocators` (sumiram da Fonte, decisão 83). */
  pruneSnippetsOfNode(nodeId: string, keepLocators: string[]): Promise<number>;
  snippetsWithoutEmbedding(limit: number): Promise<Snippet[]>;
  setEmbeddings(
    items: Array<{ snippetId: string; embedding: number[]; model: string }>,
  ): Promise<void>;
  searchSnippets(query: {
    embedding?: number[];
    text?: string;
    limit: number;
    sourceId?: string;
  }): Promise<SnippetSearchHit[]>;

  // Ligações
  upsertEdge(input: UpsertEdge): Promise<GraphEdge>;
  /** Apaga ligações de uma origem (ex.: rodar extração de novo sem duplicar, decisão 73). */
  deleteEdgesByOrigin(origin: string, fromId?: string): Promise<number>;

  stats(): Promise<GraphStats>;

  // Registro das tarefas de LLM (versão do prompt junto do resultado, decisão 72)
  recordLlmRun(run: {
    task: string;
    promptVersion: string;
    model: string;
    subjectKey: string;
    inputHash: string;
    output: unknown;
    durationMs: number;
    costUsd: number | null;
  }): Promise<void>;
  lastLlmRun(
    task: string,
    subjectKey: string,
  ): Promise<{ promptVersion: string; inputHash: string; createdAt: Date } | null>;
}

export interface Clock {
  now(): Date;
}

export interface Logger {
  info(msg: string, data?: Record<string, unknown>): void;
  warn(msg: string, data?: Record<string, unknown>): void;
  error(msg: string, data?: Record<string, unknown>): void;
  debug(msg: string, data?: Record<string, unknown>): void;
}
