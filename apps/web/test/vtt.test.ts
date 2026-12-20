import { describe, expect, it } from 'vitest';
import { toVtt } from '../src/vtt.js';

describe('legendas', () => {
  it('uma deixa por frase, com o tempo da Cena repartido pelo tamanho', () => {
    const vtt = toVtt([
      { narration: 'Oi. Tudo bem com você?', startMs: 1000, durationMs: 2100 },
      { narration: 'Sem duração ainda.', startMs: 3300, durationMs: null },
    ]);
    expect(vtt).toBe(
      'WEBVTT\n\n00:00:01.000 --> 00:00:01.300\nOi.\n\n00:00:01.300 --> 00:00:03.100\nTudo bem com você?\n',
    );
  });
});
