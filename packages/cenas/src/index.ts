import { fileURLToPath } from 'node:url';

export * from './schemas.js';

/** Ponto de entrada do Remotion (registerRoot), para o bundler do worker-render. */
export const remotionEntryPoint = fileURLToPath(new URL('./remotion/index.ts', import.meta.url));
export * from './catalog.js';

/** Valida os dados de uma Cena (decisão 75), no formato que o pipeline espera. */
import { parseSceneData as _parse } from './schemas.js';
export const validateScene = (
  type: string,
  data: unknown,
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } => {
  const r = _parse(type, data);
  return r.ok ? { ok: true, data: r.scene.data as Record<string, unknown> } : r;
};
