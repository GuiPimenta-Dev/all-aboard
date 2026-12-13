import { Worker, type Job } from 'bullmq';
import {
  createContainer,
  createQueue,
  createRenderQueue,
  enqueue,
  enqueueRender,
  QUEUE_NAME,
  redisConnection,
  syncSources,
  type JobData,
  type JobName,
} from '@onboarded/container';
import {
  embedPendingSnippets,
  extractConcepts,
  ingestSource,
  linkPrerequisites,
  mergeConcepts,
  runResearcher,
} from '@onboarded/fontes';
import {
  completePlan,
  detectOutdatedChapters,
  generateChapter,
  pendingChapters,
  planVideo,
  refreshTrailStatus,
} from '@onboarded/pipeline';
import { allSourceNodeIds } from './pipeline.js';

/**
 * Worker: cada passo é um job com novas tentativas que agenda o próximo (decisão 60).
 * Varredura agendada a cada hora e Pesquisador toda semana (decisão 20), pelo onboarded.yaml.
 */
const c = await createContainer({ name: 'worker', migrate: true });
const queue = createQueue(c.env.REDIS_URL);
const renderQueue = createRenderQueue(c.env.REDIS_URL);
const log = c.deps.logger;

await syncSources(c);
await queue.upsertJobScheduler(
  'scan-all',
  { pattern: c.config.schedule.scan },
  { name: 'scan-all', data: {} },
);
await queue.upsertJobScheduler(
  'research',
  { pattern: c.config.schedule.research },
  { name: 'research', data: {} },
);

const fail = (msg: string): never => {
  throw new Error(msg);
};

const handlers: { [N in JobName]: (data: JobData[N]) => Promise<unknown> } = {
  'scan-all': async () => {
    await syncSources(c);
    for (const s of await c.repo.listSources())
      if (s.kind !== 'public')
        await enqueue(queue, 'scan-source', { sourceId: s.id }, `scan:${s.id}`);
  },
  'scan-source': async ({ sourceId }) => {
    const r = await ingestSource(c.deps, sourceId);
    if (!r.ok) fail(r.error.message);
    else {
      await enqueue(queue, 'embed', {}, 'embed');
      if (r.value.changedNodeIds.length)
        await enqueue(queue, 'extract-concepts', { nodeIds: r.value.changedNodeIds });
    }
    return r;
  },
  embed: async () => embedPendingSnippets(c.deps),
  'extract-concepts': async (data) => {
    const nodeIds = 'nodeIds' in data ? data.nodeIds : await allSourceNodeIds(c);
    const r = await extractConcepts(c.deps, nodeIds);
    if (r.ok && r.value.concepts) await enqueue(queue, 'merge-concepts', {}, 'merge');
    return r;
  },
  'merge-concepts': async () => {
    const r = await mergeConcepts(c.deps);
    await enqueue(queue, 'link-prerequisites', {}, 'prereq');
    return r;
  },
  'link-prerequisites': async () => linkPrerequisites(c.deps),
  'plan-trail': async ({ trailId }) => {
    const r = await completePlan(c.pipeline, trailId);
    if (!r.ok) fail(r.error.message);
    return r;
  },
  // A Trilha inteira é gerada antes de ser liberada (decisão 44): um job por Capítulo.
  'generate-trail': async ({ trailId }) => {
    await c.learning.updateTrail(trailId, { status: 'generating', statusReason: null });
    const pending = await pendingChapters(c.pipeline, trailId);
    for (const chapterId of pending)
      await enqueue(queue, 'generate-chapter', { chapterId }, `chapter:${chapterId}`);
    if (!pending.length) await refreshTrailStatus(c.pipeline, trailId);
    return { ok: true, value: { chapters: pending.length } };
  },
  'generate-chapter': async ({ chapterId }) => {
    const r = await generateChapter(c.pipeline, chapterId);
    // Vídeo ligado: Roteiro aprovado → Cenas (aqui) → narração e render (worker-render).
    if (r.ok && c.video)
      await enqueue(queue, 'plan-video', { chapterId }, `plan-video:${chapterId}`);
    for (const t of await c.learning.trailsWithChapter(chapterId))
      await refreshTrailStatus(c.pipeline, t.id);
    return r;
  },
  'plan-video': async ({ chapterId }) => {
    if (!c.video) return null;
    const r = await planVideo(c.pipeline, c.video, chapterId);
    if (r.ok) await enqueueRender(renderQueue, { videoId: r.value.id });
    return r;
  },
  'detect-outdated': async () => {
    const r = await detectOutdatedChapters(c.pipeline);
    // Mudança relevante → refaz na hora (decisão 51).
    if (r.ok)
      for (const chapterId of r.value.outdated)
        await enqueue(queue, 'generate-chapter', { chapterId }, `chapter:${chapterId}`);
    return r;
  },
  research: async () => {
    const r = await runResearcher(c.deps);
    if (!r.ok) fail(r.error.message);
    await enqueue(queue, 'embed', {}, 'embed');
    await enqueue(queue, 'merge-concepts', {}, 'merge');
    return r;
  },
};

// Concorrência 1: o `claude -p` usa a assinatura pessoal; chamadas em paralelo gastam o limite mais rápido.
const worker = new Worker(
  QUEUE_NAME,
  async (job: Job) => {
    log.info('job', { name: job.name, id: job.id });
    const handler = handlers[job.name as JobName] as (d: unknown) => Promise<unknown>;
    if (!handler) throw new Error(`job desconhecido: ${job.name}`);
    const r = await handler(job.data);
    return r && typeof r === 'object' && 'ok' in r ? r : null;
  },
  { connection: redisConnection(c.env.REDIS_URL), concurrency: 1, lockDuration: 15 * 60_000 },
);

worker.on('failed', (job, e) =>
  log.error('job falhou', { name: job?.name, id: job?.id, error: e.message }),
);
log.info('worker pronto', { scan: c.config.schedule.scan, research: c.config.schedule.research });

const shutdown = async () => {
  await worker.close();
  await queue.close();
  await renderQueue.close();
  await c.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
