import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const promptsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'prompts');

/**
 * Prompts versionados em arquivo (decisão 72). O arquivo começa com
 * `version: N` na primeira linha; o resto é o modelo, com {{variáveis}}.
 */
export const loadPrompt = (name: string): { version: string; template: string } => {
  const raw = readFileSync(join(promptsDir, `${name}.md`), 'utf8');
  const m = /^version:\s*(\S+)\s*\n/.exec(raw);
  if (!m) throw new Error(`prompt ${name}: falta "version:" na primeira linha`);
  return { version: `${name}@${m[1]}`, template: raw.slice(m[0].length).trim() };
};

export const fill = (template: string, vars: Record<string, string>): string =>
  template.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => {
    if (!(k in vars)) throw new Error(`variável {{${k}}} sem valor`);
    return vars[k]!;
  });

/** Material citável: cada Trecho com seu id, para a LLM citar a prova. */
export const renderSnippets = (
  items: Array<{ id: string; locator: string; text: string }>,
): string =>
  items.map((s) => `<trecho id="${s.id}" local="${s.locator}">\n${s.text}\n</trecho>`).join('\n\n');
