import { Worker, type Job } from 'bullmq';
import {
  createContainer,
  redisConnection,
  RENDER_QUEUE_NAME,
  type RenderJobData,
} from '@onboarded/container';
import { produceVideo, refreshTrailStatus } from '@onboarded/pipeline';

/**
 * worker-render (decisão 59): narração (ElevenLabs), render das Cenas (Remotion) e montagem
 * (ffmpeg). Roda separado porque precisa de navegador headless e de CPU.
 */
const c = await createContainer({ name: 'worker-render' });
const log = c.deps.logger;
if (!c.video) {
  log.warn('vídeo desligado no onboarded.yaml (media.video: false); nada a fazer');
}

const worker = new Worker(
  RENDER_QUEUE_NAME,
  async (job: Job<RenderJobData['produce-video']>) => {
    if (!c.video) return null;
    log.info('render', { videoId: job.data.videoId });
    const r = await produceVideo(c.pipeline, c.video, job.data.videoId);
    const v = await c.video.videos.getVideo(job.data.videoId);
    if (v)
      for (const t of await c.learning.trailsWithChapter(v.chapterId))
        await refreshTrailStatus(c.pipeline, t.id);
    if (!r.ok) throw new Error(r.error.message);
    return { durationMs: r.value.durationMs };
  },
  // Um render por vez: cada um já usa todos os núcleos.
  { connection: redisConnection(c.env.REDIS_URL), concurrency: 1, lockDuration: 30 * 60_000 },
);

worker.on('failed', (job, e) => log.error('render falhou', { id: job?.id, error: e.message }));
log.info('worker-render pronto');

const shutdown = async () => {
  await worker.close();
  await c.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
