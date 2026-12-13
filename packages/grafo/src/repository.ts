import { and, desc, eq, inArray, isNull, notInArray, sql, type SQL } from 'drizzle-orm';
import type {
  EdgeKind,
  GraphEdge,
  GraphNode,
  GraphRepository,
  GraphStats,
  NodeKind,
  NodeWithEdges,
  Snippet,
  SnippetKind,
  SnippetSearchHit,
  SnippetUpsertOutcome,
  Source,
  SourceKind,
  UpsertEdge,
  UpsertNode,
  UpsertSnippet,
} from '@onboarded/domain';
import { sha256 } from '@onboarded/shared';
import type { Db } from './db.js';
import { edges, llmRuns, nodes, snippets, sources } from './schema.js';

type NodeRow = typeof nodes.$inferSelect;
type SnippetRow = typeof snippets.$inferSelect;
type EdgeRow = typeof edges.$inferSelect;
type SourceRow = typeof sources.$inferSelect;

const toSource = (r: SourceRow): Source => ({
  id: r.id,
  kind: r.kind as SourceKind,
  name: r.name,
  config: r.config,
  lastScannedAt: r.lastScannedAt,
  cursor: r.cursor,
});

const toNode = (r: NodeRow): GraphNode => ({
  id: r.id,
  kind: r.kind as NodeKind,
  key: r.key,
  name: r.name,
  summary: r.summary,
  aliases: r.aliases,
  sourceId: r.sourceId,
  url: r.url,
  attributes: r.attributes,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});

const toSnippet = (
  r: Omit<SnippetRow, 'embedding' | 'tsv'> & Partial<Pick<SnippetRow, 'embedding' | 'tsv'>>,
): Snippet => ({
  id: r.id,
  sourceId: r.sourceId,
  kind: r.kind as SnippetKind,
  locator: r.locator,
  version: r.version,
  contentHash: r.contentHash,
  text: r.text,
  url: r.url,
  nodeId: r.nodeId,
  isPublic: r.isPublic,
  updatedAt: r.updatedAt,
});

const toEdge = (r: EdgeRow): GraphEdge => ({
  id: r.id,
  kind: r.kind as EdgeKind,
  fromId: r.fromId,
  toId: r.toId,
  snippetId: r.snippetId,
  rationale: r.rationale,
  origin: r.origin,
});

/** Colunas do Trecho sem o vetor nem o tsvector, que são pesados e não interessam fora do banco. */
const snippetColumns = {
  id: snippets.id,
  sourceId: snippets.sourceId,
  kind: snippets.kind,
  locator: snippets.locator,
  version: snippets.version,
  contentHash: snippets.contentHash,
  text: snippets.text,
  url: snippets.url,
  nodeId: snippets.nodeId,
  isPublic: snippets.isPublic,
  embeddingModel: snippets.embeddingModel,
  updatedAt: snippets.updatedAt,
};

const uniq = <T>(xs: T[]): T[] => [...new Set(xs)];

export class DrizzleGraphRepository implements GraphRepository {
  constructor(private readonly db: Db) {}

  // ---------------------------------------------------------------- Fontes

  async upsertSource(input: Omit<Source, 'id' | 'lastScannedAt' | 'cursor'>): Promise<Source> {
    const [row] = await this.db
      .insert(sources)
      .values({ kind: input.kind, name: input.name, config: input.config })
      .onConflictDoUpdate({ target: [sources.kind, sources.name], set: { config: input.config } })
      .returning();
    return toSource(row!);
  }

  async listSources(): Promise<Source[]> {
    return (await this.db.select().from(sources).orderBy(sources.name)).map(toSource);
  }

  async getSource(id: string): Promise<Source | null> {
    const [row] = await this.db.select().from(sources).where(eq(sources.id, id));
    return row ? toSource(row) : null;
  }

  async markScanned(sourceId: string, cursor: string | null): Promise<void> {
    await this.db
      .update(sources)
      .set({ lastScannedAt: new Date(), cursor })
      .where(eq(sources.id, sourceId));
  }

  // ---------------------------------------------------------------- Nós

  async upsertNode(input: UpsertNode): Promise<GraphNode> {
    const values = {
      kind: input.kind,
      key: input.key,
      name: input.name,
      summary: input.summary ?? null,
      aliases: uniq(input.aliases ?? []),
      sourceId: input.sourceId ?? null,
      url: input.url ?? null,
      attributes: input.attributes ?? {},
    };
    const [row] = await this.db
      .insert(nodes)
      .values(values)
      .onConflictDoUpdate({
        target: [nodes.kind, nodes.key],
        set: {
          name: values.name,
          // Não apaga um resumo existente com null (ex.: Conceito criado por extração e depois citado só pela chave).
          summary: sql`coalesce(excluded.summary, ${nodes.summary})`,
          aliases: sql`(select coalesce(array_agg(distinct a), '{}') from unnest(${nodes.aliases} || excluded.aliases) a)`,
          sourceId: sql`coalesce(excluded.source_id, ${nodes.sourceId})`,
          url: sql`coalesce(excluded.url, ${nodes.url})`,
          attributes: sql`${nodes.attributes} || excluded.attributes`,
          updatedAt: new Date(),
        },
      })
      .returning();
    return toNode(row!);
  }

  async getNode(id: string): Promise<GraphNode | null> {
    const [row] = await this.db.select().from(nodes).where(eq(nodes.id, id));
    return row ? toNode(row) : null;
  }

  async findNodeByKey(kind: NodeKind, key: string): Promise<GraphNode | null> {
    const [row] = await this.db
      .select()
      .from(nodes)
      .where(and(eq(nodes.kind, kind), eq(nodes.key, key)));
    return row ? toNode(row) : null;
  }

  async listNodes(filter: {
    kind?: NodeKind;
    sourceId?: string;
    limit?: number;
    offset?: number;
  }): Promise<GraphNode[]> {
    const conds: SQL[] = [];
    if (filter.kind) conds.push(eq(nodes.kind, filter.kind));
    if (filter.sourceId) conds.push(eq(nodes.sourceId, filter.sourceId));
    const rows = await this.db
      .select()
      .from(nodes)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(nodes.kind, nodes.name)
      .limit(filter.limit ?? 100)
      .offset(filter.offset ?? 0);
    return rows.map(toNode);
  }

  async searchNodesByName(query: string, kind?: NodeKind, limit = 20): Promise<GraphNode[]> {
    const q = query.trim();
    if (!q) return [];
    const like = `%${q.replace(/[%_]/g, (c) => `\\${c}`)}%`;
    const score = sql<number>`greatest(similarity(${nodes.name}, ${q}), (select coalesce(max(similarity(a, ${q})), 0) from unnest(${nodes.aliases}) a))`;
    const rows = await this.db
      .select()
      .from(nodes)
      .where(
        and(
          kind ? eq(nodes.kind, kind) : undefined,
          sql`(${nodes.name} ilike ${like} or exists (select 1 from unnest(${nodes.aliases}) a where a ilike ${like}) or ${score} > 0.3)`,
        ),
      )
      .orderBy(desc(score))
      .limit(limit);
    return rows.map(toNode);
  }

  async deleteNodes(ids: string[]): Promise<void> {
    if (!ids.length) return;
    await this.db.delete(nodes).where(inArray(nodes.id, ids));
  }

  async mergeNodes(intoId: string, fromIds: string[], aliases: string[]): Promise<void> {
    const others = fromIds.filter((id) => id !== intoId);
    await this.db.transaction(async (tx) => {
      if (others.length) {
        const absorbed = await tx.select().from(nodes).where(inArray(nodes.id, others));
        const extra = absorbed.flatMap((n) => [n.name, ...n.aliases]);
        // Move ligações; as que ficariam duplicadas são descartadas.
        for (const col of ['from_id', 'to_id'] as const) {
          await tx.execute(sql`
            update edges e set ${sql.raw(col)} = ${intoId}
            where e.${sql.raw(col)} in ${others}
              and not exists (
                select 1 from edges d
                where d.kind = e.kind and d.origin = e.origin
                  and d.from_id = ${col === 'from_id' ? sql`${intoId}::uuid` : sql`e.from_id`}
                  and d.to_id = ${col === 'to_id' ? sql`${intoId}::uuid` : sql`e.to_id`}
              )`);
        }
        await tx.update(snippets).set({ nodeId: intoId }).where(inArray(snippets.nodeId, others));
        await tx.delete(nodes).where(inArray(nodes.id, others));
        aliases = [...aliases, ...extra];
      }
      const [into] = await tx.select().from(nodes).where(eq(nodes.id, intoId));
      if (!into) return;
      const merged = uniq([...into.aliases, ...aliases]).filter(
        (a) => a.toLowerCase() !== into.name.toLowerCase(),
      );
      await tx
        .update(nodes)
        .set({ aliases: merged, updatedAt: new Date() })
        .where(eq(nodes.id, intoId));
      // Laços criados pela fusão (A pré-requisito de A) não fazem sentido.
      await tx.delete(edges).where(and(eq(edges.fromId, intoId), eq(edges.toId, intoId)));
    });
  }

  async nodeWithEdges(id: string): Promise<NodeWithEdges | null> {
    const node = await this.getNode(id);
    if (!node) return null;
    const load = async (dir: 'out' | 'in') => {
      const rows = await this.db
        .select({ edge: edges, node: nodes, snippet: snippetColumns })
        .from(edges)
        .innerJoin(nodes, eq(nodes.id, dir === 'out' ? edges.toId : edges.fromId))
        .leftJoin(snippets, eq(snippets.id, edges.snippetId))
        .where(eq(dir === 'out' ? edges.fromId : edges.toId, id))
        .orderBy(edges.kind, nodes.name)
        .limit(500);
      return rows.map((r) => ({
        edge: toEdge(r.edge),
        node: toNode(r.node),
        snippet: r.snippet?.id ? toSnippet(r.snippet as SnippetRow) : null,
      }));
    };
    return { node, outgoing: await load('out'), incoming: await load('in') };
  }

  // ---------------------------------------------------------------- Trechos

  async upsertSnippet(input: UpsertSnippet): Promise<SnippetUpsertOutcome> {
    const contentHash = sha256(input.text);
    const existing = await this.findSnippet(input.sourceId, input.locator);
    if (existing && existing.contentHash === contentHash) {
      if (
        existing.version !== input.version ||
        existing.nodeId !== input.nodeId ||
        existing.url !== input.url
      ) {
        await this.db
          .update(snippets)
          .set({ version: input.version, nodeId: input.nodeId, url: input.url })
          .where(eq(snippets.id, existing.id));
      }
      return {
        snippet: { ...existing, version: input.version, nodeId: input.nodeId, url: input.url },
        status: 'unchanged',
      };
    }
    const [row] = await this.db
      .insert(snippets)
      .values({ ...input, contentHash, embedding: null, embeddingModel: null })
      .onConflictDoUpdate({
        target: [snippets.sourceId, snippets.locator],
        set: {
          kind: input.kind,
          version: input.version,
          contentHash,
          text: input.text,
          url: input.url,
          nodeId: input.nodeId,
          isPublic: input.isPublic,
          // Texto mudou: o vetor antigo não vale mais.
          embedding: null,
          embeddingModel: null,
          updatedAt: new Date(),
        },
      })
      .returning(snippetColumns);
    return { snippet: toSnippet(row as SnippetRow), status: existing ? 'changed' : 'created' };
  }

  async getSnippet(id: string): Promise<Snippet | null> {
    const [row] = await this.db.select(snippetColumns).from(snippets).where(eq(snippets.id, id));
    return row ? toSnippet(row as SnippetRow) : null;
  }

  async findSnippet(sourceId: string, locator: string): Promise<Snippet | null> {
    const [row] = await this.db
      .select(snippetColumns)
      .from(snippets)
      .where(and(eq(snippets.sourceId, sourceId), eq(snippets.locator, locator)));
    return row ? toSnippet(row as SnippetRow) : null;
  }

  async snippetsOfNode(nodeId: string): Promise<Snippet[]> {
    const rows = await this.db
      .select(snippetColumns)
      .from(snippets)
      .where(eq(snippets.nodeId, nodeId))
      .orderBy(snippets.locator);
    return rows.map((r) => toSnippet(r as SnippetRow));
  }

  async pruneSnippetsOfNode(nodeId: string, keepLocators: string[]): Promise<number> {
    const rows = await this.db
      .delete(snippets)
      .where(
        and(
          eq(snippets.nodeId, nodeId),
          keepLocators.length ? notInArray(snippets.locator, keepLocators) : undefined,
        ),
      )
      .returning({ id: snippets.id });
    return rows.length;
  }

  async snippetsWithoutEmbedding(limit: number): Promise<Snippet[]> {
    const rows = await this.db
      .select(snippetColumns)
      .from(snippets)
      .where(isNull(snippets.embedding))
      .limit(limit);
    return rows.map((r) => toSnippet(r as SnippetRow));
  }

  async setEmbeddings(
    items: Array<{ snippetId: string; embedding: number[]; model: string }>,
  ): Promise<void> {
    if (!items.length) return;
    await this.db.transaction(async (tx) => {
      for (const it of items) {
        await tx
          .update(snippets)
          .set({ embedding: it.embedding, embeddingModel: it.model })
          .where(eq(snippets.id, it.snippetId));
      }
    });
  }

  /**
   * Busca híbrida: similaridade de vetores (pgvector) e texto (tsvector), combinadas por
   * Reciprocal Rank Fusion. Qualquer uma das duas pode faltar.
   */
  async searchSnippets(query: {
    embedding?: number[];
    text?: string;
    limit: number;
    sourceId?: string;
  }): Promise<SnippetSearchHit[]> {
    const k = 60;
    const pool = Math.max(query.limit * 4, 40);
    const sourceFilter = query.sourceId ? sql`and s.source_id = ${query.sourceId}` : sql``;
    const parts: SQL[] = [];
    if (query.embedding) {
      const vec = `[${query.embedding.join(',')}]`;
      parts.push(sql`
        select id, row_number() over (order by embedding <=> ${vec}::vector) as rnk
        from (select s.id, s.embedding from snippets s where s.embedding is not null ${sourceFilter}
              order by s.embedding <=> ${vec}::vector limit ${pool}) v`);
    }
    if (query.text?.trim()) {
      const text = query.text.trim();
      parts.push(sql`
        select id, row_number() over (order by rank desc) as rnk
        from (select s.id, ts_rank(s.tsv, websearch_to_tsquery('simple', ${text})) as rank
              from snippets s where s.tsv @@ websearch_to_tsquery('simple', ${text}) ${sourceFilter}
              order by rank desc limit ${pool}) t`);
    }
    if (!parts.length) return [];
    const unioned = sql.join(parts, sql` union all `);
    const result = await this.db.execute<{ id: string; score: number }>(sql`
      select id, sum(1.0 / (${k} + rnk))::float8 as score
      from (${unioned}) r group by id order by score desc limit ${query.limit}`);
    const rows = [...result] as Array<{ id: string; score: number }>;
    if (!rows.length) return [];
    const found = await this.db
      .select(snippetColumns)
      .from(snippets)
      .where(
        inArray(
          snippets.id,
          rows.map((r) => r.id),
        ),
      );
    const byId = new Map(found.map((r) => [r.id, toSnippet(r as SnippetRow)]));
    return rows.flatMap((r) => {
      const snippet = byId.get(r.id);
      return snippet ? [{ snippet, score: Number(r.score) }] : [];
    });
  }

  // ---------------------------------------------------------------- Ligações

  async upsertEdge(input: UpsertEdge): Promise<GraphEdge> {
    const [row] = await this.db
      .insert(edges)
      .values({ ...input, rationale: input.rationale ?? null })
      .onConflictDoUpdate({
        target: [edges.kind, edges.fromId, edges.toId, edges.origin],
        set: { snippetId: input.snippetId, rationale: input.rationale ?? null },
      })
      .returning();
    return toEdge(row!);
  }

  async deleteEdgesByOrigin(origin: string, fromId?: string): Promise<number> {
    const rows = await this.db
      .delete(edges)
      .where(and(eq(edges.origin, origin), fromId ? eq(edges.fromId, fromId) : undefined))
      .returning({ id: edges.id });
    return rows.length;
  }

  // ---------------------------------------------------------------- Estatísticas

  async stats(): Promise<GraphStats> {
    const nodeRows = await this.db
      .select({ kind: nodes.kind, n: sql<number>`count(*)::int` })
      .from(nodes)
      .groupBy(nodes.kind);
    const edgeRows = await this.db
      .select({ kind: edges.kind, n: sql<number>`count(*)::int` })
      .from(edges)
      .groupBy(edges.kind);
    const [snip] = await this.db
      .select({
        total: sql<number>`count(*)::int`,
        missing: sql<number>`count(*) filter (where embedding is null)::int`,
      })
      .from(snippets);
    const [src] = await this.db.select({ n: sql<number>`count(*)::int` }).from(sources);
    return {
      nodes: Object.fromEntries(nodeRows.map((r) => [r.kind, r.n])),
      edges: Object.fromEntries(edgeRows.map((r) => [r.kind, r.n])),
      snippets: snip?.total ?? 0,
      snippetsWithoutEmbedding: snip?.missing ?? 0,
      sources: src?.n ?? 0,
    };
  }

  // ---------------------------------------------------------------- Tarefas de LLM

  async recordLlmRun(run: {
    task: string;
    promptVersion: string;
    model: string;
    subjectKey: string;
    inputHash: string;
    output: unknown;
    durationMs: number;
    costUsd: number | null;
  }): Promise<void> {
    await this.db.insert(llmRuns).values({ ...run, output: run.output as object });
  }

  async lastLlmRun(
    task: string,
    subjectKey: string,
  ): Promise<{ promptVersion: string; inputHash: string; createdAt: Date } | null> {
    const [row] = await this.db
      .select({
        promptVersion: llmRuns.promptVersion,
        inputHash: llmRuns.inputHash,
        createdAt: llmRuns.createdAt,
      })
      .from(llmRuns)
      .where(and(eq(llmRuns.task, task), eq(llmRuns.subjectKey, subjectKey)))
      .orderBy(desc(llmRuns.createdAt))
      .limit(1);
    return row ?? null;
  }
}
