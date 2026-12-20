interface Timed {
  index: number;
  type: string;
  startMs: number;
  durationMs: number | null;
}

/**
 * A checagem (decisão 39) cujo fim o vídeo acabou de passar e que ainda não apareceu. A janela
 * de 1,5 s depois do fim evita parar quando o dev pula para bem depois dela.
 */
export const dueCheckpoint = <T extends Timed>(
  scenes: T[],
  ms: number,
  shown: Set<number>,
): T | undefined =>
  scenes.find((s) => {
    if (s.type !== 'checkpoint' || shown.has(s.index)) return false;
    const end = s.startMs + (s.durationMs ?? 0);
    return ms >= end - 300 && ms < end + 1500;
  });
