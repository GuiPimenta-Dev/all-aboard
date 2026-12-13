import { Queue, type ConnectionOptions } from 'bullmq';

export const QUEUE_NAME = 'onboarded';

export type JobName =
  | 'scan-all'
  | 'scan-source'
  | 'embed'
  | 'extract-concepts'
  | 'merge-concepts'
  | 'link-prerequisites'
  | 'research'
  | 'plan-trail'
  | 'generate-trail'
  | 'generate-chapter'
  | 'detect-outdated'
  | 'plan-video';

export interface JobData {
  'scan-all': Record<string, never>;
  'scan-source': { sourceId: string };
  embed: Record<string, never>;
  'extract-concepts': { nodeIds: string[] } | { sourceId: string };
  'merge-concepts': Record<string, never>;
  'link-prerequisites': Record<string, never>;
  research: Record<string, never>;
  'plan-trail': { trailId: string };
  'generate-trail': { trailId: string };
  'generate-chapter': { chapterId: string };
  'detect-outdated': Record<string, never>;
  'plan-video': { chapterId: string };
}

/** Fila do worker-render (imagem própria, decisão 59): narração, render e montagem. */
export const RENDER_QUEUE_NAME = 'onboarded-render';
export interface RenderJobData {
  'produce-video': { videoId: string };
}
export const createRenderQueue = (redisUrl: string) =>
  new Queue(RENDER_QUEUE_NAME, { connection: redisConnection(redisUrl) });
export const enqueueRender = async (queue: Queue, data: RenderJobData['produce-video']) =>
  queue.add('produce-video', data, {
    attempts: 2,
    backoff: { type: 'exponential', delay: 60_000 },
    removeOnComplete: 200,
    removeOnFail: 500,
    deduplication: { id: `video:${data.videoId}` },
  });

export const redisConnection = (url: string): ConnectionOptions => {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    password: u.password || undefined,
    username: u.username || undefined,
    db: u.pathname.length > 1 ? Number(u.pathname.slice(1)) : undefined,
    maxRetriesPerRequest: null,
  };
};

export const createQueue = (redisUrl: string) =>
  new Queue(QUEUE_NAME, { connection: redisConnection(redisUrl) });

/** Enfileira um job. Jobs "globais" (embed, fusão, pré-requisitos) são deduplicados enquanto esperam. */
export const enqueue = async <N extends JobName>(
  queue: Queue,
  name: N,
  data: JobData[N],
  dedupe?: string,
) =>
  queue.add(name, data, {
    attempts: 3,
    backoff: { type: 'exponential', delay: 30_000 },
    removeOnComplete: 200,
    removeOnFail: 500,
    ...(dedupe ? { deduplication: { id: dedupe } } : {}),
  });
