import {
  answerQuestion,
  chapterToMarkdown,
  editTrail,
  reportConfusion,
  startRequest,
  trailProgress,
  welcomeTrail,
  type PipelineDeps,
  type VideoDeps,
} from '@onboarded/pipeline';
import type { SceneUsage, UsageKind } from '@onboarded/domain';

export interface LearningJobs {
  plan(trailId: string): Promise<void>;
  generate(trailId: string): Promise<void>;
}

/** Casos de uso do M2 expostos igualmente pela API e pelo MCP (decisão 74). */
export class LearningApi {
  constructor(
    private readonly deps: PipelineDeps,
    private readonly jobs: LearningJobs,
    private readonly video: VideoDeps | null = null,
  ) {}

  private async videoView(chapterId: string, versionId: string | null) {
    if (!this.video || !versionId) return null;
    const v =
      (await this.video.videos.videoOfVersion(versionId)) ??
      (await this.video.videos.latestVideoOfChapter(chapterId));
    if (!v) return null;
    // Tema da Identidade visual: a página interativa desenha as mesmas Cenas do vídeo (decisão 75).
    const { theme } = await this.video.brand(v.language);
    const usage = new Map(
      (await this.video.videos.usageOfVideo(v.id)).map((u) => [u.sceneIndex, u]),
    );
    const visits = usage.get(0)?.reached ?? 0;
    const last = usage.get(v.scenes.length - 1)?.reached ?? 0;
    return {
      id: v.id,
      theme,
      // Uso medido (decisão 42): somas por Cena, nunca por pessoa.
      usage: { visits, finished: last },
      status: v.status,
      statusReason: v.statusReason,
      url: v.videoKey ? await this.video.storage.url(v.videoKey) : null,
      durationMs: v.durationMs,
      // Cada Cena com o início no vídeo e os Trechos que usa: base das checagens e da página do M4.
      scenes: v.scenes.reduce<
        Array<{
          index: number;
          type: string;
          section: string;
          data: Record<string, unknown>;
          narration: string;
          claimIds: string[];
          startMs: number;
          durationMs: number | null;
          snippetIds: string[];
          usage: Omit<SceneUsage, 'sceneIndex'>;
        }>
      >((acc, s) => {
        const prev = acc.at(-1);
        acc.push({
          index: s.index,
          type: s.type,
          section: s.section,
          data: s.data,
          narration: s.narration,
          claimIds: s.claimIds,
          startMs: prev ? prev.startMs + (prev.durationMs ?? 0) : 0,
          durationMs: s.durationMs,
          snippetIds: s.snippetIds,
          usage: {
            reached: usage.get(s.index)?.reached ?? 0,
            pause: usage.get(s.index)?.pause ?? 0,
            rewind: usage.get(s.index)?.rewind ?? 0,
            question: usage.get(s.index)?.question ?? 0,
            unsure: usage.get(s.index)?.unsure ?? 0,
          },
        });
        return acc;
      }, []),
    };
  }

  async trails() {
    return (await this.deps.learning.listTrails()).map((t) => ({
      id: t.id,
      kind: t.kind,
      title: t.title,
      status: t.status,
      chapters: t.items.length,
      createdAt: t.createdAt,
    }));
  }

  trail(id: string) {
    return trailProgress(this.deps, id);
  }

  /** Pedido → Trilha: grava e planeja em segundo plano; acompanhe pelo status da Trilha. */
  async request(text: string, language: string) {
    const trail = await startRequest(this.deps, text, language);
    await this.jobs.plan(trail.id);
    return { trailId: trail.id, status: trail.status };
  }

  async welcome(language: string) {
    const r = await welcomeTrail(this.deps, language);
    if (!r.ok) throw new Error(r.error.message);
    return this.trail(r.value.id);
  }

  async edit(id: string, edit: { remove?: string[]; addConcepts?: string[] }) {
    const r = await editTrail(this.deps, id, edit);
    if (!r.ok) throw new Error(r.error.message);
    return this.trail(id);
  }

  async generate(id: string) {
    const t = await this.deps.learning.getTrail(id);
    if (!t) return null;
    if (t.status === 'planning') throw new Error('a Trilha ainda está sendo planejada');
    await this.deps.learning.updateTrail(id, { status: 'generating', statusReason: null });
    await this.jobs.generate(id);
    return this.trail(id);
  }

  async chapter(id: string, opts: { markSeen?: boolean } = {}) {
    const ch = await this.deps.learning.getChapter(id);
    if (!ch) return null;
    const version = ch.currentVersionId
      ? await this.deps.learning.getVersion(ch.currentVersionId)
      : null;
    const citations = version ? await this.deps.learning.citations(version.id) : [];
    if (version && opts.markSeen) await this.deps.learning.markSeen(id);
    return {
      id: ch.id,
      title: ch.title,
      status: ch.status,
      statusReason: ch.statusReason,
      language: ch.language,
      quality: {
        rejections: ch.rejections,
        confused: ch.confusedCount,
        understood: ch.understoodCount,
      },
      markdown: version ? chapterToMarkdown(ch, version, citations) : null,
      script: version?.script ?? null,
      video: await this.videoView(ch.id, ch.currentVersionId),
      citations: citations.map((c) => ({
        snippetId: c.snippetId,
        locator: c.locator,
        url: c.url,
        public: c.isPublic,
      })),
    };
  }

  /** Botão perguntar (decisões 38 e 47). */
  async ask(chapterId: string, input: { question: string; section?: string | null }) {
    const r = await answerQuestion(this.deps, chapterId, input);
    if (!r.ok) throw new Error(r.error.message);
    // A Dúvida fica guardada no Capítulo, sem quem perguntou (decisão 42).
    await this.deps.learning.addFeedback({ chapterId, kind: 'question', note: input.question });
    return r.value;
  }

  /** Eventos do player somados por Cena (decisão 42). Falso se o vídeo não é deste Capítulo. */
  async usage(
    chapterId: string,
    input: { videoId: string; events: Array<{ scene: number; kind: UsageKind }> },
  ) {
    const v = await this.video?.videos.getVideo(input.videoId);
    if (!v || v.chapterId !== chapterId) return false;
    const events = input.events.filter((e) => e.scene >= 0 && e.scene < v.scenes.length);
    await this.video!.videos.addUsage(v.id, events);
    return true;
  }

  async feedback(
    chapterId: string,
    input: { kind: 'understood' | 'confused'; note?: string; trailId?: string },
  ) {
    if (input.kind === 'confused' && input.trailId && input.note) {
      const r = await reportConfusion(this.deps, input.trailId, chapterId, input.note);
      if (!r.ok) throw new Error(r.error.message);
      return this.trail(input.trailId);
    }
    await this.deps.learning.addFeedback({ chapterId, kind: input.kind, note: input.note ?? null });
    return { ok: true };
  }
}

/** Formatos das respostas, para o web app tipar o que recebe (decisão 74). */
export type TrailSummary = Awaited<ReturnType<LearningApi['trails']>>[number];
export type TrailView = NonNullable<Awaited<ReturnType<LearningApi['trail']>>>;
export type AnswerView = Awaited<ReturnType<LearningApi['ask']>>;
export type ChapterView = NonNullable<Awaited<ReturnType<LearningApi['chapter']>>>;
