/**
 * Ponta a ponta do M3: Roteiro → Cenas → narração → render real com Remotion → montagem,
 * reaproveitamento de Cenas, e o vídeo pela API. Precisa de ffmpeg e de um Chrome/Chromium.
 */
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NarrationPort } from '@onboarded/domain';
import {
  embedPendingSnippets,
  extractConcepts,
  ingestSource,
  linkPrerequisites,
  mergeConcepts,
} from '@onboarded/fontes';
import { DrizzleVideoRepository } from '@onboarded/grafo';
import { planScenesTask } from '@onboarded/llm';
import { SCENES_VERSION, sceneCatalog, validateScene } from '@onboarded/cenas';
import { RemotionRender } from '@onboarded/cenas/render';
import { LocalStorage } from '@onboarded/container/storage';
import {
  generateChapter,
  planTrail,
  planVideo,
  produceVideo,
  trailProgress,
  type VideoDeps,
} from '@onboarded/pipeline';
import { buildServer } from '../src/server.js';
import { GraphQueries } from '../src/queries.js';
import { LearningApi } from '../src/learning.js';
import { createWorld, type World } from './fixtures.js';

const CHROME =
  process.env.CHROME_EXECUTABLE ??
  ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) =>
    existsSync(p),
  ) ??
  null;

/** Narração falsa: um tom com a duração da fala, em mp3 de verdade. */
class ToneNarration implements NarrationPort {
  calls = 0;
  async synthesize(input: { text: string }) {
    this.calls++;
    const seconds = Math.max(1, input.text.split(/\s+/).length * 0.3);
    const audio = execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      `sine=frequency=440:duration=${seconds}`,
      '-f',
      'mp3',
      '-',
    ]);
    return { audio, durationMs: Math.round(seconds * 1000) };
  }
}

let world: World;
let video: VideoDeps;
let narration: ToneNarration;
let work: string;
let chapterId: string;

beforeAll(async () => {
  world = await createWorld();
  const ingest = await ingestSource(world.deps, world.sourceId);
  if (!ingest.ok) throw new Error(ingest.error.message);
  await embedPendingSnippets(world.deps);
  await extractConcepts(world.deps, ingest.value.changedNodeIds);
  await mergeConcepts(world.deps);
  await linkPrerequisites(world.deps);

  work = mkdtempSync(join(tmpdir(), 'onboarded-video-'));
  narration = new ToneNarration();
  video = {
    videos: new DrizzleVideoRepository(world.db),
    narration,
    render: new RemotionRender({
      workDir: join(work, 'render'),
      browserExecutable: CHROME,
      concurrency: 4,
    }),
    storage: new LocalStorage(join(work, 'media'), 'http://127.0.0.1:3000'),
    planScenes: planScenesTask,
    library: { catalog: sceneCatalog(), validate: validateScene, version: SCENES_VERSION },
    brand: async () => ({
      theme: { organization: 'Acme', primary: '#FF3366' },
      voiceId: 'voz-teste',
    }),
    workDir: work,
  };

  const plan = await planTrail(world.pipeline, 'media plan');
  if (!plan.ok) throw new Error(plan.error.message);
  const target = plan.value.trail.items.find((i) => i.reason === 'target')!;
  chapterId = target.chapterId;
  const g = await generateChapter(world.pipeline, chapterId);
  if (!g.ok) throw new Error(g.error.message);
}, 120_000);

afterAll(async () => {
  await world?.close();
  if (work) rmSync(work, { recursive: true, force: true });
});

describe('Roteiro → Cenas (decisões 43, 50 e 75)', () => {
  it('valida cada Cena, troca a inválida por slide e não deixa afirmação de fora', async () => {
    const r = await planVideo(world.pipeline, video, chapterId);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const scenes = r.value.scenes;
    expect(scenes.map((s) => s.type)).toEqual([
      'title',
      'definition',
      'system',
      'slide',
      'checkpoint',
      'slide',
    ]);
    const version = (await world.learning.getVersion(
      (await world.learning.getChapter(chapterId))!.currentVersionId!,
    ))!;
    const claimIds = version.script.sections.flatMap((s) => s.claims.map((c) => c.id));
    expect(new Set(scenes.flatMap((s) => s.claimIds))).toEqual(new Set(claimIds));
    expect(scenes.filter((s) => s.claimIds.length).every((s) => s.snippetIds.length > 0)).toBe(
      true,
    );
    expect(new Set(scenes.map((s) => s.hash)).size).toBe(scenes.length);
  });
});

describe('narração, render e montagem', () => {
  it('produz o vídeo com áudio, Cena por Cena', async () => {
    const v = (await video.videos.latestVideoOfChapter(chapterId))!;
    const r = await produceVideo(world.pipeline, video, v.id);
    if (!r.ok) throw new Error(r.error.message);
    expect(r.value.status).toBe('ready');
    const file = await video.storage.getFile(r.value.videoKey!);
    const streams = execFileSync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'stream=codec_type,width,height',
      '-of',
      'csv=p=0',
      file,
    ]).toString();
    expect(streams).toContain('video,1920,1080');
    expect(streams).toContain('audio');
    const total = r.value.scenes.reduce((n, s) => n + (s.durationMs ?? 0), 0);
    expect(Math.abs((r.value.durationMs ?? 0) - total)).toBeLessThan(1500);
    expect(r.value.cost.narrationChars).toBeGreaterThan(0);
    expect((await world.learning.getChapter(chapterId))!.status).toBe('ready');
  }, 300_000);

  it('Cena igual é reaproveitada: nova versão do Roteiro não refaz narração nem render', async () => {
    const before = narration.calls;
    const g = await generateChapter(world.pipeline, chapterId);
    expect(g.ok).toBe(true);
    const planned = await planVideo(world.pipeline, video, chapterId);
    if (!planned.ok) throw new Error(planned.error.message);
    const r = await produceVideo(world.pipeline, video, planned.value.id);
    expect(r.ok && r.value.status).toBe('ready');
    expect(narration.calls).toBe(before);
  }, 300_000);

  it('com vídeo ligado, o Capítulo só fica pronto depois do vídeo', async () => {
    world.pipeline.video = { deps: video, inline: true };
    const trail = await planTrail(world.pipeline, 'Flight');
    if (!trail.ok) throw new Error(trail.error.message);
    const flight = trail.value.trail.items[0]!.chapterId;
    const g = await generateChapter(world.pipeline, flight);
    expect(g.ok).toBe(true);
    expect((await world.learning.getChapter(flight))!.status).toBe('ready');
    expect((await video.videos.latestVideoOfChapter(flight))!.status).toBe('ready');
    const p = await trailProgress(world.pipeline, trail.value.trail.id);
    expect(p!.done).toBe(1);
    world.pipeline.video = undefined;
  }, 300_000);
});

describe('vídeo pela API', () => {
  it('Capítulo traz o vídeo e as Cenas com o início de cada uma; /media serve com Range', async () => {
    const learning = new LearningApi(
      world.pipeline,
      { plan: async () => {}, generate: async () => {} },
      video,
    );
    const app = await buildServer(
      new GraphQueries(world.repo, world.pipeline.embeddings),
      {},
      { logger: false, learning, storage: video.storage },
    );
    const ch = (await app.inject(`/chapters/${chapterId}`)).json();
    expect(ch.video.status).toBe('ready');
    expect(ch.video.scenes[1].startMs).toBe(ch.video.scenes[0].durationMs);
    const path = new URL(ch.video.url).pathname;
    const part = await app.inject({ url: path, headers: { range: 'bytes=0-99' } });
    expect(part.statusCode).toBe(206);
    expect(part.rawPayload.length).toBe(100);
    expect((await app.inject('/media/../../etc/passwd')).statusCode).toBe(404);

    // Uso medido (decisão 42): somado por Cena, sem pessoa; vídeo de outro Capítulo é recusado.
    const usage = (videoId: string, events: unknown[]) =>
      app.inject({
        method: 'POST',
        url: `/chapters/${chapterId}/usage`,
        payload: { videoId, events },
      });
    const visit = (last: number) => [
      ...Array.from({ length: last + 1 }, (_, scene) => ({ scene, kind: 'reached' })),
      { scene: last, kind: 'pause' },
    ];
    expect((await usage(ch.video.id, visit(ch.video.scenes.length - 1))).statusCode).toBe(204);
    expect((await usage(ch.video.id, visit(0))).statusCode).toBe(204);
    expect((await usage(ch.video.id, [{ scene: 1, kind: 'rewind' }])).statusCode).toBe(204);
    expect((await usage(randomUUID(), [{ scene: 0, kind: 'pause' }])).statusCode).toBe(404);
    const after = (await app.inject(`/chapters/${chapterId}`)).json();
    expect(after.video.usage).toEqual({ visits: 2, finished: 1 });
    expect(after.video.scenes[0].usage).toMatchObject({ reached: 2, pause: 1 });
    expect(after.video.scenes[1].usage).toMatchObject({ reached: 1, rewind: 1 });
    await app.close();
  });
});
