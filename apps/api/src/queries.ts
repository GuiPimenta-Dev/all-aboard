import type {
  EmbeddingPort,
  GraphNode,
  GraphRepository,
  NodeKind,
  Snippet,
} from '@onboarded/domain';

/** Consultas de inspeção do grafo, usadas igualmente pela API e pelo MCP (decisão 74). */
export class GraphQueries {
  constructor(
    private readonly repo: GraphRepository,
    private readonly embeddings: EmbeddingPort,
  ) {}

  stats() {
    return this.repo.stats();
  }

  async sources() {
    return (await this.repo.listSources()).map((s) => ({
      id: s.id,
      kind: s.kind,
      name: s.name,
      lastScannedAt: s.lastScannedAt,
    }));
  }

  async search(query: string, limit = 10, sourceId?: string) {
    let embedding: number[] | undefined;
    try {
      [embedding] = await this.embeddings.embed([query], 'query');
    } catch {
      embedding = undefined; // sem modelo de embeddings, a busca fica só por texto
    }
    const hits = await this.repo.searchSnippets({ embedding, text: query, limit, sourceId });
    const out = [];
    for (const h of hits) {
      const node = h.snippet.nodeId ? await this.repo.getNode(h.snippet.nodeId) : null;
      out.push({
        score: Number(h.score.toFixed(4)),
        ...snippetView(h.snippet, 1200),
        node: node ? nodeRef(node) : null,
      });
    }
    return out;
  }

  async findNodes(query: string, kind?: NodeKind, limit = 20) {
    return (await this.repo.searchNodesByName(query, kind, limit)).map(nodeView);
  }

  async listNodes(kind?: NodeKind, limit = 50, offset = 0) {
    return (await this.repo.listNodes({ kind, limit, offset })).map(nodeView);
  }

  async node(idOrKey: string, kind?: NodeKind) {
    const n = /^[0-9a-f-]{36}$/i.test(idOrKey)
      ? await this.repo.getNode(idOrKey)
      : kind
        ? await this.repo.findNodeByKey(kind, idOrKey)
        : ((await this.repo.searchNodesByName(idOrKey, undefined, 1))[0] ?? null);
    if (!n) return null;
    const full = await this.repo.nodeWithEdges(n.id);
    if (!full) return null;
    const snippets = await this.repo.snippetsOfNode(n.id);
    const edge = (e: (typeof full.outgoing)[number]) => ({
      kind: e.edge.kind,
      node: nodeRef(e.node),
      rationale: e.edge.rationale,
      origin: e.edge.origin,
      proof: e.snippet ? snippetView(e.snippet, 300) : null,
    });
    return {
      ...nodeView(full.node),
      attributes: full.node.attributes,
      outgoing: full.outgoing.map(edge),
      incoming: full.incoming.map(edge),
      snippets: {
        total: snippets.length,
        first: snippets.slice(0, 20).map((s) => ({ id: s.id, locator: s.locator, url: s.url })),
      },
    };
  }

  async snippet(id: string) {
    const s = await this.repo.getSnippet(id);
    return s ? snippetView(s) : null;
  }

  /** Conceitos com seus pré-requisitos, em ordem topológica: a base da Trilha do M2. */
  async conceptMap() {
    const concepts: GraphNode[] = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await this.repo.listNodes({ kind: 'concept', limit: 1000, offset });
      concepts.push(...page);
      if (page.length < 1000) break;
    }
    const prereqs = new Map<string, string[]>();
    const explainedBy = new Map<string, number>();
    for (const c of concepts) {
      const n = await this.repo.nodeWithEdges(c.id);
      prereqs.set(
        c.id,
        (n?.incoming ?? []).filter((e) => e.edge.kind === 'prerequisite_of').map((e) => e.node.id),
      );
      explainedBy.set(
        c.id,
        (n?.incoming ?? []).filter(
          (e) => e.edge.kind === 'explains' || e.edge.kind === 'implements',
        ).length,
      );
    }
    const order: GraphNode[] = [];
    const seen = new Set<string>();
    const visit = (c: GraphNode) => {
      if (seen.has(c.id)) return;
      seen.add(c.id);
      for (const p of prereqs.get(c.id) ?? []) {
        const pn = concepts.find((x) => x.id === p);
        if (pn) visit(pn);
      }
      order.push(c);
    };
    concepts.forEach(visit);
    const name = new Map(concepts.map((c) => [c.id, c.name]));
    return order.map((c) => ({
      id: c.id,
      name: c.name,
      aliases: c.aliases,
      definition: c.summary,
      definitionOrigin: c.attributes.definitionOrigin ?? null,
      evidence: explainedBy.get(c.id) ?? 0,
      prerequisites: (prereqs.get(c.id) ?? []).map((id) => name.get(id)),
    }));
  }
}

const nodeRef = (n: GraphNode) => ({ id: n.id, kind: n.kind, name: n.name });
const nodeView = (n: GraphNode) => ({
  id: n.id,
  kind: n.kind,
  key: n.key,
  name: n.name,
  summary: n.summary,
  aliases: n.aliases,
  url: n.url,
});
const snippetView = (s: Snippet, max = 8000) => ({
  id: s.id,
  kind: s.kind,
  locator: s.locator,
  version: s.version,
  url: s.url,
  public: s.isPublic,
  text: s.text.length > max ? `${s.text.slice(0, max)}…` : s.text,
});
