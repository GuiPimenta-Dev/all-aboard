import { expect, it } from 'vitest';
import { dueCheckpoint } from '../src/checkpoint.js';

const scenes = [
  { index: 0, type: 'title', startMs: 0, durationMs: 3000 },
  { index: 1, type: 'checkpoint', startMs: 3000, durationMs: 2000 },
  { index: 2, type: 'slide', startMs: 5000, durationMs: 4000 },
];

it('para no fim da checagem, uma vez, e não quando o dev pula para longe', () => {
  expect(dueCheckpoint(scenes, 4000, new Set())).toBeUndefined();
  expect(dueCheckpoint(scenes, 4800, new Set())?.index).toBe(1);
  expect(dueCheckpoint(scenes, 4800, new Set([1]))).toBeUndefined();
  expect(dueCheckpoint(scenes, 8000, new Set())).toBeUndefined();
});
