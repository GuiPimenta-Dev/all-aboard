import { and, asc, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import {
  subjectKey,
  type Chapter,
  type ChapterCitation,
  type ChapterPatch,
  type ChapterStatus,
  type ChapterSubject,
  type ChapterVersion,
  type LearningRepository,
  type Request,
  type Review,
  type Script,
  type ScriptGap,
  type StaleCitation,
  type Trail,
  type TrailItem,
  type TrailKind,
  type TrailStatus,
} from '@onboarded/domain';
import type { Db } from './db.js';
import {
  chapterCitations,
  chapterFeedback,
  chapters,
  chapterVersions,
  requests,
  snippets,
  trailItems,
  trails,
} from './schema.js';

type ChapterRow = typeof chapters.$inferSelect;
type TrailRow = typeof trails.$inferSelect;

const parseSubject = (key: string): ChapterSubject =>
  key.startsWith('concept:')
    ? { kind: 'concept', conceptId: key.slice('concept:'.length) }
    : { kind: key as 'company' | 'product' };

const toChapter = (r: ChapterRow): Chapter => ({
  id: r.id,
  nodeId: r.nodeId,
  subject: parseSubject(r.subjectKey),
  language: r.language,
  title: r.title,
  status: r.status as ChapterStatus,
  currentVersionId: r.currentVersionId,
  statusReason: r.statusReason,
  rejections: r.rejections,
  confusedCount: r.confusedCount,
  understoodCount: r.understoodCount,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});

export class DrizzleLearningRepository implements LearningRepository {
  constructor(private readonly db: Db) {}

  // ---------------------------------------------------------------- Pedidos

  async createRequest(input: { text: string; language: string }): Promise<Request> {
    const [r] = await this.db.insert(requests).values(input).returning();
    return r!;
  }

  async getRequest(id: string): Promise<Request | null> {
    const [r] = await this.db.select().from(requests).where(eq(requests.id, id));
    return r ?? null;
  }

  async setRequestTrail(requestId: string, trailId: string): Promise<void> {
    await this.db.update(requests).set({ trailId }).where(eq(requests.id, requestId));
  }

  // ---------------------------------------------------------------- Trilhas

  private async toTrail(r: TrailRow): Promise<Trail> {
    const items = await this.db
      .select()
      .from(trailItems)
      .where(eq(trailItems.trailId, r.id))
      .orderBy(asc(trailItems.position));
    return {
      id: r.id,
      kind: r.kind as TrailKind,
      requestId: r.requestId,
      language: r.language,
      title: r.title,
      status: r.status as TrailStatus,
      statusReason: r.statusReason,
      gaps: r.gaps,
      items: items.map((i) => ({
        chapterId: i.chapterId,
        position: i.position,
        reused: i.reused,
        reason: i.reason as TrailItem['reason'],
      })),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  }

  async createTrail(input: {
    kind: TrailKind;
    requestId: string | null;
    language: string;
    title: string;
    status: TrailStatus;
  }): Promise<Trail> {
    const [r] = await this.db.insert(trails).values(input).returning();
    return this.toTrail(r!);
  }

  async getTrail(id: string): Promise<Trail | null> {
    const [r] = await this.db.select().from(trails).where(eq(trails.id, id));
    return r ? this.toTrail(r) : null;
  }

  async listTrails(limit = 50): Promise<Trail[]> {
    const rows = await this.db.select().from(trails).orderBy(desc(trails.createdAt)).limit(limit);
    return Promise.all(rows.map((r) => this.toTrail(r)));
  }

  async updateTrail(
    id: string,
    patch: {
      status?: TrailStatus;
      statusReason?: string | null;
      title?: string;
      gaps?: ScriptGap[];
    },
  ): Promise<void> {
    await this.db
      .update(trails)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(trails.id, id));
  }

  async setTrailItems(trailId: string, items: TrailItem[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(trailItems).where(eq(trailItems.trailId, trailId));
      if (items.length)
        await tx.insert(trailItems).values(items.map((i, n) => ({ ...i, position: n, trailId })));
      await tx.update(trails).set({ updatedAt: new Date() }).where(eq(trails.id, trailId));
    });
  }

  async trailsWithChapter(chapterId: string): Promise<Trail[]> {
    const rows = await this.db
      .select({ t: trails })
      .from(trails)
      .innerJoin(trailItems, eq(trailItems.trailId, trails.id))
      .where(eq(trailItems.chapterId, chapterId));
    return Promise.all(rows.map((r) => this.toTrail(r.t)));
  }

  // ---------------------------------------------------------------- Capítulos

  async findChapter(subject: ChapterSubject, language: string): Promise<Chapter | null> {
    const [r] = await this.db
      .select()
      .from(chapters)
      .where(and(eq(chapters.subjectKey, subjectKey(subject)), eq(chapters.language, language)));
    return r ? toChapter(r) : null;
  }

  async createChapter(input: {
    nodeId: string;
    subject: ChapterSubject;
    language: string;
    title: string;
  }): Promise<Chapter> {
    const [r] = await this.db
      .insert(chapters)
      .values({
        nodeId: input.nodeId,
        subjectKey: subjectKey(input.subject),
        language: input.language,
        title: input.title,
        status: 'pending',
      })
      .onConflictDoUpdate({
        target: [chapters.subjectKey, chapters.language],
        set: { updatedAt: new Date() },
      })
      .returning();
    return toChapter(r!);
  }

  async getChapter(id: string): Promise<Chapter | null> {
    const [r] = await this.db.select().from(chapters).where(eq(chapters.id, id));
    return r ? toChapter(r) : null;
  }

  async listChapters(
    filter: { status?: ChapterStatus; subject?: ChapterSubject; limit?: number } = {},
  ): Promise<Chapter[]> {
    const rows = await this.db
      .select()
      .from(chapters)
      .where(
        and(
          filter.status ? eq(chapters.status, filter.status) : undefined,
          filter.subject ? eq(chapters.subjectKey, subjectKey(filter.subject)) : undefined,
        ),
      )
      .orderBy(asc(chapters.title))
      .limit(filter.limit ?? 500);
    return rows.map(toChapter);
  }

  async updateChapter(id: string, patch: ChapterPatch): Promise<void> {
    await this.db
      .update(chapters)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(chapters.id, id));
  }

  async addRejections(id: string, n: number): Promise<void> {
    if (!n) return;
    await this.db
      .update(chapters)
      .set({ rejections: sql`${chapters.rejections} + ${n}` })
      .where(eq(chapters.id, id));
  }

  // ---------------------------------------------------------------- Versões

  async saveVersion(input: {
    chapterId: string;
    script: Script;
    reviews: Review[];
    attempts: number;
    citations: Omit<ChapterCitation, 'versionId'>[];
  }): Promise<ChapterVersion> {
    return this.db.transaction(async (tx) => {
      const [{ next } = { next: 1 }] = await tx
        .select({ next: sql<number>`coalesce(max(${chapterVersions.number}), 0)::int + 1` })
        .from(chapterVersions)
        .where(eq(chapterVersions.chapterId, input.chapterId));
      const [v] = await tx
        .insert(chapterVersions)
        .values({
          chapterId: input.chapterId,
          number: next,
          script: input.script,
          reviews: input.reviews,
          attempts: input.attempts,
        })
        .returning();
      const uniqueCitations = [
        ...new Map(input.citations.map((c) => [c.snippetId ?? c.locator, c])).values(),
      ];
      if (uniqueCitations.length)
        await tx
          .insert(chapterCitations)
          .values(uniqueCitations.map((c) => ({ ...c, versionId: v!.id })));
      await tx
        .update(chapters)
        .set({ currentVersionId: v!.id, title: input.script.title, updatedAt: new Date() })
        .where(eq(chapters.id, input.chapterId));
      return {
        id: v!.id,
        chapterId: v!.chapterId,
        number: v!.number,
        script: v!.script as Script,
        reviews: v!.reviews as Review[],
        attempts: v!.attempts,
        createdAt: v!.createdAt,
      };
    });
  }

  async getVersion(id: string): Promise<ChapterVersion | null> {
    const [v] = await this.db.select().from(chapterVersions).where(eq(chapterVersions.id, id));
    return v
      ? {
          id: v.id,
          chapterId: v.chapterId,
          number: v.number,
          script: v.script as Script,
          reviews: v.reviews as Review[],
          attempts: v.attempts,
          createdAt: v.createdAt,
        }
      : null;
  }

  async citations(versionId: string): Promise<ChapterCitation[]> {
    return this.db.select().from(chapterCitations).where(eq(chapterCitations.versionId, versionId));
  }

  // ---------------------------------------------------------------- Frescor

  async staleCitations(): Promise<StaleCitation[]> {
    const rows = await this.db
      .select({
        chapterId: chapters.id,
        citation: chapterCitations,
        currentText: snippets.text,
        currentHash: snippets.contentHash,
        currentVersion: snippets.version,
      })
      .from(chapters)
      .innerJoin(chapterCitations, eq(chapterCitations.versionId, chapters.currentVersionId))
      .leftJoin(snippets, eq(snippets.id, chapterCitations.snippetId))
      .where(
        and(
          inArray(chapters.status, ['ready', 'outdated']),
          isNotNull(chapters.currentVersionId),
          sql`(${chapterCitations.snippetId} is null or ${snippets.contentHash} <> ${chapterCitations.contentHash})`,
        ),
      );
    return rows.map((r) => ({
      chapterId: r.chapterId,
      versionId: r.citation.versionId,
      citation: r.citation,
      currentText: r.currentText,
      currentHash: r.currentHash,
      currentVersion: r.currentVersion,
    }));
  }

  async acceptCurrentSnippets(versionId: string, snippetIds: string[]): Promise<void> {
    if (!snippetIds.length) return;
    await this.db.execute(sql`
      update chapter_citations c set content_hash = s.content_hash, text_at_citation = s.text
      from snippets s
      where c.snippet_id = s.id and c.version_id = ${versionId} and c.snippet_id in ${snippetIds}`);
  }

  // ---------------------------------------------------------------- Uso

  async markSeen(chapterId: string): Promise<void> {
    await this.db.update(chapters).set({ seenAt: new Date() }).where(eq(chapters.id, chapterId));
  }

  async seenChapterIds(): Promise<string[]> {
    const rows = await this.db
      .select({ id: chapters.id })
      .from(chapters)
      .where(isNotNull(chapters.seenAt));
    return rows.map((r) => r.id);
  }

  async addFeedback(input: {
    chapterId: string;
    kind: 'understood' | 'confused' | 'question';
    note: string | null;
  }): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.insert(chapterFeedback).values(input);
      // Dúvida só fica guardada (decisão 42); os contadores são de "entendi" e "não entendi".
      if (input.kind === 'question') return;
      const col = input.kind === 'confused' ? chapters.confusedCount : chapters.understoodCount;
      await tx
        .update(chapters)
        .set(
          input.kind === 'confused'
            ? { confusedCount: sql`${col} + 1` }
            : { understoodCount: sql`${col} + 1` },
        )
        .where(eq(chapters.id, input.chapterId));
    });
  }
}
