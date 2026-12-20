import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import type { RenderPort } from '@onboarded/domain';
import { remotionEntryPoint } from './index.js';
import { concatVideos, muxAudio, probeDurationMs } from './ffmpeg.js';
import { parseSceneData, Theme, VIDEO, type SceneCompositionProps } from './schemas.js';

export interface RemotionRenderOptions {
  workDir: string;
  /** Chrome/Chromium local; sem ele, o Remotion baixa o chrome-headless-shell. */
  browserExecutable?: string | null;
  concurrency?: number | null;
}

/** Adaptador de render (ADR 0015) com Remotion: uma Cena por vez, montagem com ffmpeg. */
export class RemotionRender implements RenderPort {
  private serveUrl: Promise<string> | null = null;
  constructor(private readonly opts: RemotionRenderOptions) {}

  private bundle() {
    this.serveUrl ??= bundle({
      entryPoint: remotionEntryPoint,
      // O código usa imports ".js" (NodeNext); o webpack precisa achar os .ts/.tsx.
      webpackOverride: (c) => ({
        ...c,
        resolve: { ...c.resolve, extensionAlias: { '.js': ['.tsx', '.ts', '.js'] } },
      }),
    });
    return this.serveUrl;
  }

  async renderScene(input: Parameters<RenderPort['renderScene']>[0]): Promise<{ path: string }> {
    const parsed = parseSceneData(input.scene.type, input.scene.data);
    if (!parsed.ok) throw new Error(parsed.error);
    await mkdir(this.opts.workDir, { recursive: true });
    const serveUrl = await this.bundle();
    const props: SceneCompositionProps = {
      scene: parsed.scene,
      theme: Theme.parse(input.theme),
      audioSrc: null,
      durationInFrames: Math.max(1, Math.ceil((input.durationMs / 1000) * VIDEO.fps)),
      section: input.section,
      checkpointLabel: input.checkpointLabel,
    };
    const composition = await selectComposition({
      serveUrl,
      id: 'Scene',
      inputProps: props,
      browserExecutable: this.opts.browserExecutable ?? null,
      logLevel: 'error',
    });
    const id = randomUUID();
    const silent = join(this.opts.workDir, `${id}.silent.mp4`);
    const out = join(this.opts.workDir, `${id}.mp4`);
    await renderMedia({
      composition,
      serveUrl,
      codec: 'h264',
      inputProps: props,
      outputLocation: silent,
      muted: true,
      browserExecutable: this.opts.browserExecutable ?? null,
      // A Remotion recusa mais que o número de núcleos (o runner do CI tem 2).
      concurrency: this.opts.concurrency
        ? Math.min(this.opts.concurrency, availableParallelism())
        : null,
      logLevel: 'error',
    });
    await muxAudio(silent, input.audioPath, out);
    return { path: out };
  }

  async concat(paths: string[]): Promise<{ path: string; durationMs: number }> {
    const id = randomUUID();
    const out = join(this.opts.workDir, `${id}.chapter.mp4`);
    await concatVideos(paths, join(this.opts.workDir, `${id}.txt`), out);
    return { path: out, durationMs: await probeDurationMs(out) };
  }
}

export { probeDurationMs };
