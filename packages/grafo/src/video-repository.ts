import { desc, eq } from 'drizzle-orm';
import type {
  ChapterVideo,
  SceneAsset,
  VideoRepository,
  VideoScene,
  VideoStatus,
} from '@onboarded/domain';
import type { Db } from './db.js';
import { chapterVideos, sceneAssets } from './schema.js';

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
