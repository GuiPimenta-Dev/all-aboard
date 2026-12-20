import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createContainer, createQueue, enqueue, syncSources } from '@onboarded/container';
import { buildServer } from './server.js';
import { GraphQueries } from './queries.js';
import { LearningApi } from './learning.js';

const c = await createContainer({ name: 'api', migrate: true });
await syncSources(c);
const queue = createQueue(c.env.REDIS_URL);

const learning = new LearningApi(
  c.pipeline,
  {
    plan: async (trailId) => void (await enqueue(queue, 'plan-trail', { trailId })),
    generate: async (trailId) =>
      void (await enqueue(queue, 'generate-trail', { trailId }, `trail:${trailId}`)),
  },
  c.video,
);

// Web app construído (pnpm --filter @onboarded/web build): a API serve a página também.
const web = fileURLToPath(new URL('../../web/dist', import.meta.url));
const webDir = existsSync(web) ? web : null;

const app = await buildServer(
  new GraphQueries(c.repo, c.embeddings),
  {
    scan: async (source) => {
      if (!source) return (await enqueue(queue, 'scan-all', {})).id ?? 'ok';
      const s = (await c.repo.listSources()).find((x) => x.name === source || x.id === source);
      if (!s) throw new Error(`Fonte "${source}" não existe`);
      return (await enqueue(queue, 'scan-source', { sourceId: s.id }, `scan:${s.id}`)).id ?? 'ok';
    },
    research: async () => (await enqueue(queue, 'research', {}, 'research')).id ?? 'ok',
  },
  { learning, storage: c.storage, webDir },
);

// Só na máquina local: a Instalação não recebe nada da internet (Grill 3 e 10).
const host = process.env.API_HOST ?? '127.0.0.1';
await app.listen({ port: c.env.API_PORT, host });
if (webDir) app.log.info(`web app em http://${host}:${c.env.API_PORT}/`);

const shutdown = async () => {
  await app.close();
  await queue.close();
  await c.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
