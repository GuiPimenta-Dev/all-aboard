/**
 * Entidades do Grafo de contexto (Grill 4). Nomes em inglês conforme o GLOSSARY.md (decisão 68).
 */

export type SourceKind =
  | 'github'
  | 'gitlab'
  | 'azure_devops'
  | 'jira'
  | 'linear'
  | 'confluence'
  | 'public'; // Fonte pública, trazida pelo Pesquisador

/** Uma Fonte: repositório, projeto de tickets, espaço de docs ou a web pública. */
export interface Source {
  id: string;
  kind: SourceKind;
  /** Nome legível, ex.: "acme/api" ou "Jira MD". */
  name: string;
  /** Configuração específica do conector (repo, projeto, espaço...). Sem segredos. */
  config: Record<string, unknown>;
  lastScannedAt: Date | null;
  /** Cursor do conector para a próxima varredura (ex.: último updatedAt visto). */
  cursor: string | null;
}

export type NodeKind =
  | 'concept'
  | 'team'
  | 'module'
  | 'pull_request'
  | 'ticket'
  | 'document'
  | 'public_page'
  | 'chapter'
  | 'person'; // Pessoa existe só por dentro, para o grafo de especialistas (decisão 25)

export const NODE_KINDS: readonly NodeKind[] = [
  'concept',
  'team',
  'module',
  'pull_request',
  'ticket',
  'document',
  'public_page',
  'chapter',
  'person',
];

export type EdgeKind =
  | 'prerequisite_of' // Conceito → Conceito (decisão 27): from precisa ser entendido antes de to
  | 'implements' // Módulo → Conceito
  | 'owns' // Time → Módulo
  | 'resolves' // PR → Ticket
  | 'changes' // PR → Módulo
  | 'explains' // Documento/Ticket/Página pública → Conceito
  | 'covers' // Capítulo → Conceito
  | 'authored' // Pessoa → PR (grafo de especialistas)
  | 'member_of'; // Pessoa → Time

export const EDGE_KINDS: readonly EdgeKind[] = [
  'prerequisite_of',
  'implements',
  'owns',
  'resolves',
  'changes',
  'explains',
  'covers',
  'authored',
  'member_of',
];

/** Um nó do Grafo de contexto. `key` é a identidade estável dentro do tipo. */
export interface GraphNode {
  id: string;
  kind: NodeKind;
  /** Identidade estável: ex. "github:acme/api#123", "concept:media-plan". */
  key: string;
  name: string;
  /** Para Conceitos: definição curta. Para os outros: resumo. */
  summary: string | null;
  /** Sinônimos (Conceitos, decisão 28). */
  aliases: string[];
  sourceId: string | null;
  url: string | null;
  attributes: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

/** Toda ligação aponta o Trecho que a prova (decisão 25). */
export interface GraphEdge {
  id: string;
  kind: EdgeKind;
  fromId: string;
  toId: string;
  snippetId: string | null;
  /** Explicação curta de por que a ligação existe. */
  rationale: string | null;
  /** Origem da ligação: regra determinística ou tarefa de LLM (com versão do prompt). */
  origin: string;
}

export type SnippetKind = 'code' | 'doc' | 'ticket' | 'pull_request' | 'public_page' | 'config';

/**
 * O pedaço exato de uma Fonte com versão estável (decisão 25):
 * arquivo e linhas no commit, id e revisão do ticket, versão do doc.
 */
export interface Snippet {
  id: string;
  sourceId: string;
  kind: SnippetKind;
  /** Localizador estável sem versão, ex. "src/plan.ts#L10-L42" ou "MD-123#description". */
  locator: string;
  /** Versão do conteúdo: sha do commit, updatedAt do ticket, versão do doc. */
  version: string;
  /** sha256 do texto, para saber se mudou. */
  contentHash: string;
  text: string;
  url: string | null;
  /** Nó dono do Trecho (Documento, Ticket, PR, Módulo, Página pública). */
  nodeId: string | null;
  isPublic: boolean;
  updatedAt: Date;
}

export interface SnippetSearchHit {
  snippet: Snippet;
  score: number;
}

/** Organização desta Instalação (ADR 0002): uma só. */
export interface Organization {
  name: string;
  website: string | null;
  /** O Time do usuário (Q22), vindo do CODEOWNERS. */
  myTeam: string | null;
}
