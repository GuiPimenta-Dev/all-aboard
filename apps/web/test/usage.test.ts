import { expect, it } from 'vitest';
import { biggestDrop, sceneNotes } from '../src/usage.js';

const u = (reached: number, more: Partial<Record<string, number>> = {}) => ({
  reached,
  pause: 0,
  rewind: 0,
  question: 0,
  unsure: 0,
  ...more,
});

it('resume a Cena e acha onde mais gente para de assistir', () => {
  expect(sceneNotes(u(3))).toBe('');
  expect(sceneNotes(u(3, { pause: 1, rewind: 2 }))).toBe('1 pausa · 2 voltas');
  const scenes = [
    { index: 0, usage: u(10) },
    { index: 1, usage: u(9) },
    { index: 2, usage: u(4) },
    { index: 3, usage: u(4) },
  ];
  expect(biggestDrop(scenes)).toEqual({ scene: scenes[1], lost: 5 });
  expect(biggestDrop([{ index: 0, usage: u(2) }])).toBeNull();
});
