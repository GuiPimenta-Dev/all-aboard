import { isSecretFile } from '@onboarded/shared';

/** O que nunca entra: dependências, gerados, binários e segredos (decisão 80). */
const IGNORED_DIRS =
  /(^|\/)(node_modules|vendor|dist|build|out|target|\.next|\.nuxt|coverage|__pycache__|\.venv|venv|\.git|\.idea|\.vscode|bin|obj|Pods|\.gradle|\.terraform|third_party|generated|__generated__|__snapshots__|fixtures|testdata)\//i;
const IGNORED_FILES =
  /(\.lock|lock\.json|lock\.yaml|\.min\.(js|css)|\.map|\.snap|\.svg|\.png|\.jpe?g|\.gif|\.ico|\.webp|\.pdf|\.zip|\.gz|\.tar|\.jar|\.woff2?|\.ttf|\.eot|\.mp[34]|\.mov|\.wasm|\.so|\.dll|\.exe|\.bin|\.dat|\.db|\.sqlite|\.csv|\.parquet|\.pb\.go|_pb2\.py|\.d\.ts)$/i;
const LOCKFILES =
  /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Gemfile\.lock|poetry\.lock|Cargo\.lock|go\.sum|composer\.lock|Pipfile\.lock)$/;

const DOC = /\.(md|mdx|markdown|rst|adoc|txt)$/i;
const CONFIG =
  /(\.(ya?ml|toml|ini|cfg|conf|properties|json|xml|gradle|tf|hcl)$|(^|\/)(Dockerfile|Makefile|Procfile|Jenkinsfile|CODEOWNERS)$)/i;
const CODE =
  /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rb|java|kt|kts|scala|cs|fs|php|rs|swift|m|mm|c|h|cc|cpp|hpp|ex|exs|erl|clj|sql|graphql|gql|proto|sh|bash|ps1|lua|dart|vue|svelte|r|jl)$/i;

export type FileKind = 'code' | 'doc' | 'config';

export const classifyFile = (path: string): FileKind | null => {
  if (
    IGNORED_DIRS.test(`${path}`) ||
    IGNORED_FILES.test(path) ||
    LOCKFILES.test(path) ||
    isSecretFile(path)
  )
    return null;
  if (DOC.test(path)) return 'doc';
  if (CODE.test(path)) return 'code';
  if (CONFIG.test(path)) return 'config';
  return null;
};

/** Glob simples: `*` dentro de um segmento, `**` atravessa pastas. */
export const globToRegExp = (glob: string): RegExp => {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]!;
    if (c === '*' && glob[i + 1] === '*') {
      re += '.*';
      i++;
      if (glob[i + 1] === '/') i++;
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
};

export const matchesAny = (path: string, globs: string[]): boolean =>
  globs.some((g) => globToRegExp(g).test(path));

/** Arquivos que marcam a raiz de um Módulo (pacote, serviço). */
export const MODULE_MANIFESTS =
  /(^|\/)(package\.json|go\.mod|pyproject\.toml|setup\.py|Cargo\.toml|pom\.xml|build\.gradle(\.kts)?|[^/]+\.csproj|Gemfile|composer\.json|mix\.exs|pubspec\.yaml|Package\.swift)$/;

/** Raízes de Módulo: a raiz do repo e toda pasta com manifesto. */
export const findModuleRoots = (files: string[]): string[] => {
  const roots = new Set<string>(['']);
  for (const f of files) {
    if (
      MODULE_MANIFESTS.test(f) &&
      !/(^|\/)(node_modules|vendor|examples?|test|tests|fixtures)\//.test(f)
    ) {
      const dir = f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '';
      roots.add(dir);
    }
  }
  // Monorepos sem manifestos por pasta: apps/* e services/* viram Módulos.
  for (const f of files) {
    const m = /^(apps|services|packages|libs|modules|cmd|internal|src)\/([^/]+)\//.exec(f);
    if (m) roots.add(`${m[1]}/${m[2]}`);
  }
  return [...roots].sort((a, b) => b.length - a.length);
};

export const moduleOf = (path: string, rootsDeepestFirst: string[]): string =>
  rootsDeepestFirst.find((r) => r === '' || path === r || path.startsWith(`${r}/`)) ?? '';
