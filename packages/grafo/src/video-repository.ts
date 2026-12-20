import { asc, desc, eq, sql } from 'drizzle-orm';
import type {
  ChapterVideo,
  SceneAsset,
  SceneUsage,
  UsageKind,
  VideoRepository,
  VideoScene,
  VideoStatus,
} from '@onboarded/domain';
import type { Db } from './db.js';
import { chapterVideos, sceneAssets, sceneUsage } from './schema.js';

type Row = typeof chapterVideos.$inferSelect;

const toVideo = (r: Row): ChapterVideo => ({
  id: r.id,
  chapterId: r.chapterId,
  versionId: r.versionId,
  language: r.language,
  status: r.status as VideoStatus,
  statusReason: r.statusReason,
  scenes: r.scenes as VideoScene[],
  videoKey: r.videoKey,
  durationMs: r.durationMs,
  cost: r.cost as ChapterVideo['cost'],
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});

export class DrizzleVideoRepository implements VideoRepository {
  constructor(private readonly db: Db) {}

  async createVideo(input: {
    chapterId: string;
    versionId: string;
    language: string;
  }): Promise<ChapterVideo> {
    const [r] = await this.db
      .insert(chapterVideos)
      .values({ ...input, status: 'pending' })
      .onConflictDoUpdate({ target: chapterVideos.versionId, set: { updatedAt: new Date() } })
      .returning();
    return toVideo(r!);
  }

  async getVideo(id: string): Promise<ChapterVideo | null> {
    const [r] = await this.db.select().from(chapterVideos).where(eq(chapterVideos.id, id));
    return r ? toVideo(r) : null;
  }

  async videoOfVersion(versionId: string): Promise<ChapterVideo | null> {
    const [r] = await this.db
      .select()
      .from(chapterVideos)
      .where(eq(chapterVideos.versionId, versionId));
    return r ? toVideo(r) : null;
  }

  async latestVideoOfChapter(chapterId: string): Promise<ChapterVideo | null> {
    const [r] = await this.db
      .select()
      .from(chapterVideos)
      .where(eq(chapterVideos.chapterId, chapterId))
      .orderBy(desc(chapterVideos.createdAt))
      .limit(1);
    return r ? toVideo(r) : null;
  }

  async updateVideo(
    id: string,
    patch: Partial<
      Pick<ChapterVideo, 'status' | 'statusReason' | 'scenes' | 'videoKey' | 'durationMs' | 'cost'>
    >,
  ): Promise<void> {
    await this.db
      .update(chapterVideos)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(chapterVideos.id, id));
  }

  async findSceneAsset(hash: string): Promise<SceneAsset | null> {
    const [r] = await this.db.select().from(sceneAssets).where(eq(sceneAssets.hash, hash));
    return r
      ? { hash: r.hash, audioKey: r.audioKey, videoKey: r.videoKey, durationMs: r.durationMs }
      : null;
  }

  async addUsage(
    videoId: string,
    events: Array<{ scene: number; kind: UsageKind }>,
  ): Promise<void> {
    // Soma por Cena antes de gravar: uma linha por Cena, incremento atômico no banco.
    const byScene = new Map<number, Record<UsageKind, number>>();
    for (const e of events) {
      const row = byScene.get(e.scene) ?? {
        reached: 0,
        pause: 0,
        rewind: 0,
        question: 0,
        unsure: 0,
      };
      row[e.kind]++;
      byScene.set(e.scene, row);
    }
    for (const [sceneIndex, add] of byScene) {
      await this.db
        .insert(sceneUsage)
        .values({ videoId, sceneIndex, ...add })
        .onConflictDoUpdate({
          target: [sceneUsage.videoId, sceneUsage.sceneIndex],
          set: {
            reached: sql`${sceneUsage.reached} + ${add.reached}`,
            pause: sql`${sceneUsage.pause} + ${add.pause}`,
            rewind: sql`${sceneUsage.rewind} + ${add.rewind}`,
            question: sql`${sceneUsage.question} + ${add.question}`,
            unsure: sql`${sceneUsage.unsure} + ${add.unsure}`,
          },
        });
    }
  }

  async usageOfVideo(videoId: string): Promise<SceneUsage[]> {
    const rows = await this.db
      .select()
      .from(sceneUsage)
      .where(eq(sceneUsage.videoId, videoId))
      .orderBy(asc(sceneUsage.sceneIndex));
    return rows.map(({ videoId: _, ...r }) => r);
  }

  async saveSceneAsset(asset: SceneAsset): Promise<void> {
    await this.db
      .insert(sceneAssets)
      .values(asset)
      .onConflictDoUpdate({
        target: sceneAssets.hash,
        set: { audioKey: asset.audioKey, videoKey: asset.videoKey, durationMs: asset.durationMs },
      });
  }
}
