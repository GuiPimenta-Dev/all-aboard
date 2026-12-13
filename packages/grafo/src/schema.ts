import { sql } from 'drizzle-orm';
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from 'drizzle-orm/pg-core';

/** Dimensão dos embeddings (multilingual-e5-small). Trocar de modelo exige migração e reindexação. */
export const EMBEDDING_DIMENSIONS = 384;

const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });

export const sources = pgTable(
  'sources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind').notNull(),
    name: text('name').notNull(),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    lastScannedAt: timestamp('last_scanned_at', { withTimezone: true }),
    cursor: text('cursor'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('sources_kind_name_uq').on(t.kind, t.name)],
);

export const nodes = pgTable(
  'nodes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind').notNull(),
    key: text('key').notNull(),
    name: text('name').notNull(),
    summary: text('summary'),
    aliases: text('aliases')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    sourceId: uuid('source_id').references(() => sources.id, { onDelete: 'cascade' }),
    url: text('url'),
    attributes: jsonb('attributes').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('nodes_kind_key_uq').on(t.kind, t.key),
    index('nodes_source_idx').on(t.sourceId),
    index('nodes_name_trgm_idx').using('gin', sql`${t.name} gin_trgm_ops`),
  ],
);

export const snippets = pgTable(
  'snippets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => sources.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    locator: text('locator').notNull(),
    version: text('version').notNull(),
    contentHash: text('content_hash').notNull(),
    text: text('text').notNull(),
    url: text('url'),
    nodeId: uuid('node_id').references(() => nodes.id, { onDelete: 'cascade' }),
    isPublic: boolean('is_public').notNull().default(false),
    embedding: vector('embedding', { dimensions: EMBEDDING_DIMENSIONS }),
    embeddingModel: text('embedding_model'),
    tsv: tsvector('tsv').generatedAlwaysAs(
      sql`to_tsvector('simple', coalesce(locator, '') || ' ' || text)`,
    ),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('snippets_source_locator_uq').on(t.sourceId, t.locator),
    index('snippets_node_idx').on(t.nodeId),
    index('snippets_tsv_idx').using('gin', t.tsv),
    index('snippets_embedding_idx').using('hnsw', t.embedding.op('vector_cosine_ops')),
  ],
);

export const edges = pgTable(
  'edges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind').notNull(),
    fromId: uuid('from_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    toId: uuid('to_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    /** Trecho que prova a ligação. Se o Trecho some (decisão 83), a prova vira null e a ligação é revista. */
    snippetId: uuid('snippet_id').references(() => snippets.id, { onDelete: 'set null' }),
    rationale: text('rationale'),
    origin: text('origin').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('edges_kind_from_to_origin_uq').on(t.kind, t.fromId, t.toId, t.origin),
    index('edges_from_idx').on(t.fromId),
    index('edges_to_idx').on(t.toId),
  ],
);

/** Toda tarefa de LLM grava a versão do prompt junto do resultado (decisão 72). */
export const llmRuns = pgTable(
  'llm_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    task: text('task').notNull(),
    promptVersion: text('prompt_version').notNull(),
    model: text('model').notNull(),
    subjectKey: text('subject_key').notNull(),
    inputHash: text('input_hash').notNull(),
    output: jsonb('output').notNull(),
    durationMs: integer('duration_ms').notNull(),
    costUsd: real('cost_usd'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('llm_runs_task_subject_idx').on(t.task, t.subjectKey, t.createdAt)],
);
