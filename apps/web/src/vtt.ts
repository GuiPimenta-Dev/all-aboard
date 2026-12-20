/**
 * Legendas (decisão 40) a partir da narração de cada Cena: uma deixa por frase, com o tempo da Cena
 * repartido pelo tamanho de cada frase.
 */
export const toVtt = (
  scenes: Array<{ narration: string; startMs: number; durationMs: number | null }>,
): string => {
  const ts = (ms: number) => {
    const d = new Date(Math.round(ms));
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}.${String(d.getUTCMilliseconds()).padStart(3, '0')}`;
  };
  const cues: string[] = [];
  for (const s of scenes) {
    if (!s.durationMs) continue;
    const parts =
      s.narration
        .match(/[^.!?]+[.!?]*/g)
        ?.map((p) => p.trim())
        .filter(Boolean) ?? [];
    const total = parts.reduce((n, p) => n + p.length, 0);
    let at = s.startMs;
    for (const p of parts) {
      const len = (p.length / total) * s.durationMs;
      cues.push(`${ts(at)} --> ${ts(at + len)}\n${p}`);
      at += len;
    }
  }
  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
};
