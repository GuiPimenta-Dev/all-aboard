import {
  chapterToMarkdown,
  editTrail,
  reportConfusion,
  startRequest,
  trailProgress,
  welcomeTrail,
  type PipelineDeps,
} from '@onboarded/pipeline';

export interface LearningJobs {
  plan(trailId: string): Promise<void>;
  generate(trailId: string): Promise<void>;
}

/** Casos de uso do M2 expostos igualmente pela API e pelo MCP (decisão 74). */
export class LearningApi {
  constructor(
    private readonly deps: PipelineDeps,
    private readonly jobs: LearningJobs,
  ) {}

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
      citations: citations.map((c) => ({
        snippetId: c.snippetId,
        locator: c.locator,
        url: c.url,
        public: c.isPublic,
      })),
    };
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
