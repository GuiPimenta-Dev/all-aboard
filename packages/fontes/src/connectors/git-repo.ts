import { join } from 'node:path';
import type { RawItem, RawLink, RawSnippet } from '@onboarded/domain';
import { teamKey } from '@onboarded/domain';
import { redactSecrets } from '@onboarded/shared';
import { checkout, listFiles, readTextFile } from '../util/git.js';
import { classifyFile, findModuleRoots, matchesAny, moduleOf } from '../util/files.js';
import { CODEOWNERS_PATHS, classifyOwner, ownersOf, parseCodeowners } from '../util/codeowners.js';
import { chunkCode, chunkMarkdown } from '../util/text.js';

export interface GitRepoScanInput {
  sourceName: string;
  cloneUrl: string;
  authHeader?: string;
  branch?: string;
  dataDir: string;
  maxFileBytes: number;
  include: string[];
  exclude: string[];
  /** Link para ver um arquivo no provedor. */
  blobUrl(path: string, sha: string, startLine?: number, endLine?: number): string;
  previousSha: string | null;
}

export interface GitRepoScanOutput {
  sha: string;
  items: RawItem[];
  keys: string[];
  /** Arquivos por Módulo, para ligar PRs aos Módulos que alteram. */
  moduleRoots: string[];
  unchanged: boolean;
}

export const moduleKey = (sourceName: string, root: string) =>
  `module:${sourceName}:${root || '/'}`;
export const documentKey = (sourceName: string, path: string) => `doc:${sourceName}:${path}`;

const isReadme = (path: string) => /(^|\/)readme(\.[a-z]+)?$/i.test(path);

/**
 * Varre um repositório git (GitHub, GitLab ou Azure Repos): Módulos com seus Trechos de código,
 * Documentos (Markdown) e Times do CODEOWNERS ligados aos Módulos que possuem.
 */
export const scanGitRepo = async (o: GitRepoScanInput): Promise<GitRepoScanOutput> => {
  const dir = join(o.dataDir, 'repos', o.sourceName.replace(/[^a-zA-Z0-9._-]+/g, '_'));
  const { sha } = await checkout({
    cloneUrl: o.cloneUrl,
    dir,
    branch: o.branch,
    authHeader: o.authHeader,
  });
  const allFiles = await listFiles(dir);
  const roots = findModuleRoots(allFiles);
  if (o.previousSha === sha)
    return { sha, items: [], keys: [], moduleRoots: roots, unchanged: true };

  const files = allFiles.filter(
    (f) =>
      (!o.include.length || matchesAny(f, o.include)) &&
      !matchesAny(f, o.exclude) &&
      classifyFile(f) !== null,
  );

  const modules = new Map<string, RawItem>();
  const moduleItem = (root: string): RawItem => {
    let m = modules.get(root);
    if (!m) {
      m = {
        nodeKind: 'module',
        key: moduleKey(o.sourceName, root),
        name: root ? `${o.sourceName}/${root}` : o.sourceName,
        summary: null,
        url: o.blobUrl(root, sha).replace('/blob/', '/tree/'),
        attributes: { path: root, repo: o.sourceName, commit: sha, files: 0 },
        snippets: [],
        links: [],
      };
      modules.set(root, m);
    }
    return m;
  };
  for (const r of roots) moduleItem(r);

  const documents: RawItem[] = [];

  for (const path of files) {
    const kind = classifyFile(path)!;
    const raw = await readTextFile(dir, path, o.maxFileBytes);
    if (raw === null) continue;
    const content = redactSecrets(raw);
    const root = moduleOf(path, roots);
    const mod = moduleItem(root);
    (mod.attributes.files as number)++;

    if (kind === 'doc' && !(isReadme(path) && path.replace(/\/?[^/]+$/, '') === root)) {
      const snippets: RawSnippet[] = chunkMarkdown(content).map((c) => ({
        kind: 'doc',
        locator: `${path}${c.anchor}`,
        version: sha,
        text: c.text,
        url: o.blobUrl(path, sha, c.startLine, c.endLine),
      }));
      if (!snippets.length) continue;
      const title = /^#\s+(.+)$/m.exec(content)?.[1]?.trim() ?? path.split('/').pop()!;
      documents.push({
        nodeKind: 'document',
        key: documentKey(o.sourceName, path),
        name: title,
        summary: null,
        url: o.blobUrl(path, sha),
        attributes: { path, repo: o.sourceName, commit: sha, module: root },
        snippets,
        links: [],
      });
      continue;
    }

    const chunks = kind === 'doc' ? chunkMarkdown(content) : chunkCode(content);
    for (const c of chunks) {
      mod.snippets.push({
        kind: kind === 'doc' ? 'doc' : kind === 'config' ? 'config' : 'code',
        locator: kind === 'doc' ? `${path}${c.anchor}` : `${path}${c.anchor}`,
        version: sha,
        text: kind === 'code' || kind === 'config' ? `// ${path}\n${c.text}` : c.text,
        url: o.blobUrl(path, sha, c.startLine, c.endLine),
      });
    }
    if (isReadme(path) && kind === 'doc') {
      mod.summary =
        content
          .replace(/^#.*$/m, '')
          .trim()
          .split(/\n{2,}/)[0]
          ?.slice(0, 500) ?? null;
    }
  }

  // CODEOWNERS → Time –dono de→ Módulo, com a linha do arquivo como prova.
  const coPath = CODEOWNERS_PATHS.find((p) => allFiles.includes(p));
  if (coPath) {
    const content = (await readTextFile(dir, coPath, o.maxFileBytes)) ?? '';
    const rules = parseCodeowners(content);
    const root = moduleItem('');
    for (const r of rules) {
      root.snippets.push({
        kind: 'config',
        locator: `${coPath}#L${r.line}`,
        version: sha,
        text: `${coPath}: ${r.pattern} ${r.owners.join(' ')}`,
        url: o.blobUrl(coPath, sha, r.line, r.line),
      });
    }
    for (const [rootPath, mod] of modules) {
      // O dono do Módulo é o dono de um arquivo dentro dele.
      const probe = rootPath ? `${rootPath}/__probe__` : '__probe__';
      const rule = ownersOf(probe, rules);
      if (!rule) continue;
      for (const owner of rule.owners) {
        const c = classifyOwner(owner);
        if (c.kind !== 'team') continue;
        const link: RawLink = {
          kind: 'owns',
          direction: 'in',
          targetKind: 'team',
          targetKey: teamKey(c.name),
          targetName: c.name,
          proofLocator: `${coPath}#L${rule.line}`,
          rationale: `CODEOWNERS: ${rule.pattern} → ${owner}`,
        };
        mod.links.push(link);
      }
    }
  }

  const moduleItems = [...modules.values()].filter(
    (m) => m.snippets.length || m.links.length || m.attributes.path === '',
  );
  const items = [...moduleItems, ...documents];
  return { sha, items, keys: items.map((i) => i.key), moduleRoots: roots, unchanged: false };
};
