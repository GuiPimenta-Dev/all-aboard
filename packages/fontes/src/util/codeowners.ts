import { globToRegExp } from './files.js';

export interface CodeownersRule {
  line: number;
  pattern: string;
  owners: string[];
}

export const CODEOWNERS_PATHS = [
  'CODEOWNERS',
  '.github/CODEOWNERS',
  'docs/CODEOWNERS',
  '.gitlab/CODEOWNERS',
];

export const parseCodeowners = (content: string): CodeownersRule[] =>
  content.split('\n').flatMap((raw, i) => {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line || line.startsWith('[') || line.startsWith('^[')) return []; // seções do GitLab
    const [pattern, ...owners] = line.split(/\s+/);
    return pattern && owners.length ? [{ line: i + 1, pattern, owners }] : [];
  });

/** Converte um padrão do CODEOWNERS (semântica de .gitignore) em teste de caminho. */
const matcher = (pattern: string): ((path: string) => boolean) => {
  let p = pattern;
  const anchored = p.startsWith('/') || p.slice(0, -1).includes('/');
  p = p.replace(/^\//, '');
  const dirOnly = p.endsWith('/');
  p = p.replace(/\/$/, '');
  const re = globToRegExp(anchored ? p : `**/${p}`);
  return (path) => {
    if (re.test(path)) return !dirOnly;
    // Padrão casa uma pasta ancestral.
    const parts = path.split('/');
    for (let i = parts.length - 1; i > 0; i--)
      if (re.test(parts.slice(0, i).join('/'))) return true;
    return false;
  };
};

/** Donos de um caminho: a última regra que casa vence, como no GitHub. */
export const ownersOf = (path: string, rules: CodeownersRule[]): CodeownersRule | null => {
  let found: CodeownersRule | null = null;
  for (const r of rules) if (r.pattern === '*' || matcher(r.pattern)(path)) found = r;
  return found;
};

/** "@org/time" é Time; "@pessoa" e e-mails são Pessoas (só por dentro). */
export const classifyOwner = (owner: string): { kind: 'team' | 'person'; name: string } =>
  owner.startsWith('@') && owner.includes('/')
    ? { kind: 'team', name: owner.slice(1) }
    : { kind: 'person', name: owner.replace(/^@/, '') };
