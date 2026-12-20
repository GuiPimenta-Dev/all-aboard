import type { UsageKind } from '@onboarded/domain';

type Counts = Record<UsageKind, number>;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** O que aconteceu numa Cena, em texto curto; vazio se nada (decisão 42). */
export const sceneNotes = (u: Counts): string =>
  [
    u.pause ? plural(u.pause, 'pausa', 'pausas') : null,
    u.rewind ? plural(u.rewind, 'volta', 'voltas') : null,
    u.question ? plural(u.question, 'dúvida', 'dúvidas') : null,
    u.unsure ? plural(u.unsure, '"ainda não"', '"ainda não"') : null,
  ]
    .filter(Boolean)
    .join(' · ');

/** A Cena depois da qual mais visitas param de assistir, se alguma parou. */
export const biggestDrop = <T extends { index: number; usage: Counts }>(
  scenes: T[],
): { scene: T; lost: number } | null => {
  let best: { scene: T; lost: number } | null = null;
  scenes.forEach((s, i) => {
    const next = scenes[i + 1];
    if (!next) return;
    const lost = s.usage.reached - next.usage.reached;
    if (lost > 0 && (!best || lost > best.lost)) best = { scene: s, lost };
  });
  return best;
};
