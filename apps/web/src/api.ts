import type { AnswerView, ChapterView, TrailSummary, TrailView } from '@onboarded/api/views';

export type { AnswerView, ChapterView, TrailSummary, TrailView };
export type SceneView = NonNullable<ChapterView['video']>['scenes'][number];

/** Cliente da API (decisão 74): os tipos vêm das próprias respostas da API. */
const call = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: init?.body ? { 'content-type': 'application/json' } : undefined,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: string;
      message?: string;
    } | null;
    throw new Error(body?.error ?? body?.message ?? `${res.status} em ${path}`);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
};

const post = <T>(path: string, body: unknown) =>
  call<T>(path, { method: 'POST', body: JSON.stringify(body) });

export const api = {
  trails: () => call<TrailSummary[]>('/trails'),
  trail: (id: string) => call<TrailView>(`/trails/${id}`),
  request: (text: string, language: string) =>
    post<{ trailId: string; status: string }>('/requests', { text, language }),
  welcome: (language: string) => post<TrailView>('/trails/welcome', { language }),
  generate: (id: string) => post<TrailView>(`/trails/${id}/generate`, {}),
  removeChapter: (trailId: string, chapterId: string) =>
    call<TrailView>(`/trails/${trailId}`, {
      method: 'PATCH',
      body: JSON.stringify({ remove: [chapterId] }),
    }),
  chapter: (id: string) => call<ChapterView>(`/chapters/${id}?seen=true`),
  usage: (
    chapterId: string,
    videoId: string,
    events: Array<{ scene: number; kind: 'reached' | 'pause' | 'rewind' | 'question' | 'unsure' }>,
  ) =>
    call<void>(`/chapters/${chapterId}/usage`, {
      method: 'POST',
      body: JSON.stringify({ videoId, events }),
    }),
  ask: (chapterId: string, question: string, section: string | null) =>
    post<AnswerView>(`/chapters/${chapterId}/questions`, { question, section }),
  feedback: (
    chapterId: string,
    body: { kind: 'understood' | 'confused'; note?: string; trailId?: string },
  ) => post<unknown>(`/chapters/${chapterId}/feedback`, body),
};
