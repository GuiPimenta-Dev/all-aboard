import {
  domainError,
  err,
  ok,
  SECTION_TITLES,
  type ChapterVideo,
  type LlmTask,
  type NarrationPort,
  type RenderPort,
  type Result,
  type ScriptSectionKind,
  type StoragePort,
  type VideoRepository,
  type VideoScene,
} from '@onboarded/domain';
import { sha256 } from '@onboarded/shared';
import type { PipelineDeps } from './types.js';

export interface PlanScenesIn {
  organization: string;
  language: string;
  catalog: string;
  script: string;
  snippets: Array<{ id: string; locator: string; text: string }>;
  previous?: string | null;
}
export interface PlanScenesOut {
  scenes: Array<{
    section: ScriptSectionKind;
    type: string;
    data: Record<string, unknown>;
    narration: string;
    claimIds: string[];
  }>;
}

/** O que o vídeo precisa além do M2: Biblioteca de cenas, narração, render e armazenamento. */
export interface VideoDeps {
  videos: VideoRepository;
  narration: NarrationPort;
  render: RenderPort;
  storage: StoragePort;
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  planScenes: LlmTask<PlanScenesIn, PlanScenesOut, any>;
  library: {
    catalog: string;
    /** Valida os dados de uma Cena contra o esquema do tipo (decisão 75). */
    validate(
      type: string,
      data: unknown,
    ): { ok: true; data: Record<string, unknown> } | { ok: false; error: string };
  };
  /** Identidade visual (decisão 36) e voz por idioma (decisão 48). */
  brand(language: string): Promise<{ theme: Record<string, unknown>; voiceId: string }>;
  /** Pasta para arquivos temporários. */
  workDir: string;
}

const PAUSE_MS = 700;

const sceneHash = (
  s: Pick<VideoScene, 'type' | 'data' | 'narration' | 'section'>,
  theme: unknown,
  voiceId: string,
  language: string,
) =>
  sha256(
    JSON.stringify({
      t: s.type,
      d: s.data,
      n: s.narration,
      s: s.section,
      theme,
      voiceId,
      language,
    }),
  );

/** Cena de reserva quando a LLM preenche um tipo errado: um slide com a própria narração. */
const fallbackSlide = (
  section: ScriptSectionKind,
  narration: string,
): { type: string; data: Record<string, unknown> } => {
  const points = narration
    .split(/(?<=[.!?])\s+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 4)
    .map((p) => (p.length > 118 ? `${p.slice(0, 115)}…` : p));
  return {
    type: 'slide',
    data: {
      heading: SECTION_TITLES[section],
      points: points.length ? points : [narration.slice(0, 118)],
    },
  };
};

const renderScriptForScenes = (
  sections: Array<{ kind: string; heading: string; claims: Array<{ id: string; text: string }> }>,
  title: string,
) =>
  [
    `# ${title}`,
    ...sections.map((s) =>
      [`## [${s.kind}] ${s.heading}`, ...s.claims.map((c) => `(${c.id}) ${c.text}`)].join('\n'),
    ),
  ].join('\n\n');

/**
 * Roteiro → Cenas (decisões 43 e 75): a LLM escolhe as Cenas da Biblioteca e preenche os dados,
 * que são validados aqui. Toda afirmação aparece em alguma Cena, e cada Cena sabe seus Trechos.
 */
export const planVideo = async (
  deps: PipelineDeps,
  video: VideoDeps,
  chapterId: string,
): Promise<Result<ChapterVideo>> => {
  const { learning, llm, organization, logger } = deps;
  const chapter = await learning.getChapter(chapterId);
  if (!chapter?.currentVersionId)
    return err(domainError('video.no_script', 'Capítulo sem Roteiro'));
  const version = (await learning.getVersion(chapter.currentVersionId))!;
  const existing = await video.videos.videoOfVersion(version.id);
  if (existing && existing.scenes.length && existing.status !== 'failed') return ok(existing);
  const record =
    existing ??
    (await video.videos.createVideo({
      chapterId,
      versionId: version.id,
      language: chapter.language,
    }));
  await video.videos.updateVideo(record.id, { status: 'scenes', statusReason: null });
  await learning.updateChapter(chapterId, { status: 'scenes' });

  // Ids curtos de afirmação (a1, a2...) já vêm do Roteiro.
  const claims = version.script.sections.flatMap((s) =>
    s.claims.map((c) => ({ ...c, section: s.kind })),
  );
  const claimById = new Map(claims.map((c) => [c.id, c]));
  const citations = await learning.citations(version.id);
  const code = citations.filter((c) => !c.isPublic && /#L\d+/.test(c.locator)).slice(0, 8);

  const previous = await video.videos.latestVideoOfChapter(chapterId);
  const previousText =
    previous && previous.id !== record.id && previous.scenes.length
      ? JSON.stringify(
          previous.scenes.map((s) => ({
            section: s.section,
            type: s.type,
            data: s.data,
            narration: s.narration,
          })),
        )
      : null;

  const { theme, voiceId } = await video.brand(chapter.language);
  const run = await llm.run(video.planScenes, {
    organization: organization.name,
    language: chapter.language,
    catalog: video.library.catalog,
    script: renderScriptForScenes(version.script.sections, version.script.title),
    snippets: code.map((c) => ({
      id: c.snippetId ?? c.locator,
      locator: c.locator,
      text: c.textAtCitation,
    })),
    previous: previousText,
  });
  if (!run.ok) {
    await video.videos.updateVideo(record.id, {
      status: 'failed',
      statusReason: run.error.message,
    });
    await learning.updateChapter(chapterId, {
      status: 'failed',
      statusReason: `Cenas: ${run.error.message}`,
    });
    return run;
  }

  const scenes: VideoScene[] = [];
  const covered = new Set<string>();
  let fallbacks = 0;
  for (const s of run.value.output.scenes) {
    const ids = s.claimIds.filter((id) => claimById.has(id));
    ids.forEach((id) => covered.add(id));
    const valid = video.library.validate(s.type, s.data);
    let type = s.type;
    let data = valid.ok ? valid.data : {};
    if (!valid.ok) {
      fallbacks++;
      ({ type, data } = fallbackSlide(s.section, s.narration));
      logger.warn('Cena inválida trocada por slide', { type: s.type, error: valid.error });
    }
    scenes.push({
      index: scenes.length,
      section: s.section,
      type,
      data,
      narration: s.narration,
      claimIds: ids,
      snippetIds: [...new Set(ids.flatMap((id) => claimById.get(id)!.snippetIds))],
      hash: '',
      audioKey: null,
      videoKey: null,
      durationMs: null,
    });
  }
  // Afirmação esquecida pela LLM ainda entra no vídeo: o vídeo é o Roteiro inteiro.
  for (const c of claims.filter((x) => !covered.has(x.id))) {
    const { type, data } = fallbackSlide(c.section, c.text);
    scenes.push({
      index: scenes.length,
      section: c.section,
      type,
      data,
      narration: c.text,
      claimIds: [c.id],
      snippetIds: c.snippetIds,
      hash: '',
      audioKey: null,
      videoKey: null,
      durationMs: null,
    });
  }
  for (const s of scenes) s.hash = sceneHash(s, theme, voiceId, chapter.language);

  await video.videos.updateVideo(record.id, {
    scenes,
    status: 'narrating',
    cost: { narrationChars: 0, llmUsd: run.value.costUsd ?? 0, renderSeconds: 0 },
  });
  logger.info('Cenas planejadas', { chapter: chapter.title, scenes: scenes.length, fallbacks });
  return ok((await video.videos.getVideo(record.id))!);
};

/**
 * Narração e render Cena por Cena, depois a montagem (decisão 50). Cena com hash já produzido
 * é reaproveitada: mudou um Trecho, só as Cenas afetadas são refeitas.
 */
export const produceVideo = async (
  deps: PipelineDeps,
  video: VideoDeps,
  videoId: string,
): Promise<Result<ChapterVideo>> => {
  const { learning, logger } = deps;
  const v = await video.videos.getVideo(videoId);
  if (!v) return err(domainError('video.not_found', 'vídeo não existe'));
  const chapter = (await learning.getChapter(v.chapterId))!;
  const { theme, voiceId } = await video.brand(v.language);
  const cost = { ...v.cost };
  const started = Date.now();
  const scenes = [...v.scenes];
  let reused = 0;

  const fail = async (message: string) => {
    await video.videos.updateVideo(v.id, { status: 'failed', statusReason: message, scenes });
    await learning.updateChapter(v.chapterId, {
      status: 'failed',
      statusReason: `vídeo: ${message}`,
    });
    return err(domainError('video.failed', message));
  };

  try {
    for (const [i, s] of scenes.entries()) {
      const asset = await video.videos.findSceneAsset(s.hash);
      if (asset && (await video.storage.exists(asset.videoKey))) {
        scenes[i] = {
          ...s,
          audioKey: asset.audioKey,
          videoKey: asset.videoKey,
          durationMs: asset.durationMs,
        };
        reused++;
        continue;
      }
      await video.videos.updateVideo(v.id, { status: 'narrating' });
      await learning.updateChapter(v.chapterId, { status: 'narrating' });
      const speech = await video.narration.synthesize({
        text: s.narration,
        language: v.language,
        voiceId,
      });
      cost.narrationChars += s.narration.length;
      let audioKey: string | null = null;
      let audioPath: string | null = null;
      if (speech.audio.length) {
        audioKey = `audio/${s.hash}.mp3`;
        audioPath = `${video.workDir}/${s.hash}.mp3`;
        const { writeFile } = await import('node:fs/promises');
        await writeFile(audioPath, speech.audio);
        await video.storage.put(audioKey, audioPath, 'audio/mpeg');
      }
      const durationMs = Math.max(2500, speech.durationMs + PAUSE_MS);

      await video.videos.updateVideo(v.id, { status: 'rendering' });
      await learning.updateChapter(v.chapterId, { status: 'rendering' });
      const rendered = await video.render.renderScene({
        scene: { type: s.type, data: s.data },
        section: SECTION_TITLES[s.section as ScriptSectionKind] ?? null,
        theme,
        audioPath,
        durationMs,
      });
      const videoKey = `scenes/${s.hash}.mp4`;
      await video.storage.put(videoKey, rendered.path, 'video/mp4');
      await video.videos.saveSceneAsset({ hash: s.hash, audioKey, videoKey, durationMs });
      scenes[i] = { ...s, audioKey, videoKey, durationMs };
      await video.videos.updateVideo(v.id, { scenes });
    }

    const files = [];
    for (const s of scenes) files.push(await video.storage.getFile(s.videoKey!));
    const joined = await video.render.concat(files);
    const videoKey = `videos/${v.chapterId}/${v.versionId}.mp4`;
    await video.storage.put(videoKey, joined.path, 'video/mp4');
    cost.renderSeconds += Math.round((Date.now() - started) / 1000);
    await video.videos.updateVideo(v.id, {
      status: 'ready',
      statusReason: null,
      scenes,
      videoKey,
      durationMs: joined.durationMs,
      cost,
    });
    await learning.updateChapter(v.chapterId, { status: 'ready', statusReason: null });
    logger.info('vídeo pronto', {
      chapter: chapter.title,
      scenes: scenes.length,
      reused,
      seconds: Math.round(joined.durationMs / 1000),
    });
    return ok((await video.videos.getVideo(v.id))!);
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e));
  }
};

/** Estimativa de custo por Capítulo (pendência do Grill 13), a partir dos vídeos já feitos. */
export const costReport = async (video: VideoDeps, chapterIds: string[]) => {
  const rows = [];
  for (const id of chapterIds) {
    const v = await video.videos.latestVideoOfChapter(id);
    if (v?.status === 'ready')
      rows.push({ chapterId: id, seconds: Math.round((v.durationMs ?? 0) / 1000), ...v.cost });
  }
  const n = rows.length || 1;
  return {
    chapters: rows.length,
    average: {
      narrationChars: Math.round(rows.reduce((a, r) => a + r.narrationChars, 0) / n),
      llmUsd: Number((rows.reduce((a, r) => a + r.llmUsd, 0) / n).toFixed(4)),
      renderSeconds: Math.round(rows.reduce((a, r) => a + r.renderSeconds, 0) / n),
      videoSeconds: Math.round(rows.reduce((a, r) => a + r.seconds, 0) / n),
    },
    rows,
  };
};
