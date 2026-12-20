import { sql } from 'drizzle-orm';
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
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

// ---------------------------------------------------------------- M2: Pedido, Trilha, Capítulo, Roteiro

export const requests = pgTable('requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  text: text('text').notNull(),
  language: text('language').notNull(),
  trailId: uuid('trail_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const trails = pgTable('trails', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: text('kind').notNull(),
  requestId: uuid('request_id').references(() => requests.id, { onDelete: 'set null' }),
  language: text('language').notNull(),
  title: text('title').notNull(),
  status: text('status').notNull(),
  statusReason: text('status_reason'),
  gaps: jsonb('gaps').$type<Array<{ topic: string; reason: string }>>().notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const chapters = pgTable(
  'chapters',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    nodeId: uuid('node_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    /** "concept:<id>", "company" ou "product". */
    subjectKey: text('subject_key').notNull(),
    language: text('language').notNull(),
    title: text('title').notNull(),
    status: text('status').notNull(),
    statusReason: text('status_reason'),
    currentVersionId: uuid('current_version_id'),
    rejections: integer('rejections').notNull().default(0),
    confusedCount: integer('confused_count').notNull().default(0),
    understoodCount: integer('understood_count').notNull().default(0),
    seenAt: timestamp('seen_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('chapters_subject_language_uq').on(t.subjectKey, t.language)],
);

export const trailItems = pgTable(
  'trail_items',
  {
    trailId: uuid('trail_id')
      .notNull()
      .references(() => trails.id, { onDelete: 'cascade' }),
    chapterId: uuid('chapter_id')
      .notNull()
      .references(() => chapters.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    reused: boolean('reused').notNull(),
    reason: text('reason').notNull(),
  },
  (t) => [
    uniqueIndex('trail_items_trail_chapter_uq').on(t.trailId, t.chapterId),
    index('trail_items_chapter_idx').on(t.chapterId),
  ],
);

export const chapterVersions = pgTable(
  'chapter_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    chapterId: uuid('chapter_id')
      .notNull()
      .references(() => chapters.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    script: jsonb('script').notNull(),
    reviews: jsonb('reviews').notNull(),
    attempts: integer('attempts').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('chapter_versions_chapter_number_uq').on(t.chapterId, t.number)],
);

/** Capítulo –cita→ Trecho (Grill 4), com a foto do texto citado para a triagem (ADR 0008). */
export const chapterCitations = pgTable(
  'chapter_citations',
  {
    versionId: uuid('version_id')
      .notNull()
      .references(() => chapterVersions.id, { onDelete: 'cascade' }),
    /** Null quando o Trecho sumiu da Fonte (decisão 83). */
    snippetId: uuid('snippet_id').references(() => snippets.id, { onDelete: 'set null' }),
    locator: text('locator').notNull(),
    url: text('url'),
    contentHash: text('content_hash').notNull(),
    textAtCitation: text('text_at_citation').notNull(),
    isPublic: boolean('is_public').notNull(),
  },
  (t) => [
    index('chapter_citations_version_idx').on(t.versionId),
    index('chapter_citations_snippet_idx').on(t.snippetId),
  ],
);

export const chapterFeedback = pgTable('chapter_feedback', {
  id: uuid('id').primaryKey().defaultRandom(),
  chapterId: uuid('chapter_id')
    .notNull()
    .references(() => chapters.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------- M3: vídeo

export const chapterVideos = pgTable(
  'chapter_videos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    chapterId: uuid('chapter_id')
      .notNull()
      .references(() => chapters.id, { onDelete: 'cascade' }),
    versionId: uuid('version_id')
      .notNull()
      .references(() => chapterVersions.id, { onDelete: 'cascade' }),
    language: text('language').notNull(),
    status: text('status').notNull(),
    statusReason: text('status_reason'),
    scenes: jsonb('scenes').notNull().default([]),
    videoKey: text('video_key'),
    durationMs: integer('duration_ms'),
    cost: jsonb('cost').notNull().default({ narrationChars: 0, llmUsd: 0, renderSeconds: 0 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('chapter_videos_version_uq').on(t.versionId),
    index('chapter_videos_chapter_idx').on(t.chapterId),
  ],
);

/** Uso medido por Cena (decisão 42): só somas, sem pessoa. */
export const sceneUsage = pgTable(
  'scene_usage',
  {
    videoId: uuid('video_id')
      .notNull()
      .references(() => chapterVideos.id, { onDelete: 'cascade' }),
    sceneIndex: integer('scene_index').notNull(),
    reached: integer('reached').notNull().default(0),
    pause: integer('pause').notNull().default(0),
    rewind: integer('rewind').notNull().default(0),
    question: integer('question').notNull().default(0),
    unsure: integer('unsure').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.videoId, t.sceneIndex] })],
);

/** Cena já produzida, pelo hash do que a define: reaproveitada entre versões e Capítulos (decisão 50). */
export const sceneAssets = pgTable('scene_assets', {
  hash: text('hash').primaryKey(),
  audioKey: text('audio_key'),
  videoKey: text('video_key').notNull(),
  durationMs: integer('duration_ms').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
