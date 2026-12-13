import type { RawItem, RawLink } from '@onboarded/domain';
import { personKey } from '@onboarded/domain';
import { redactSecrets, truncate } from '@onboarded/shared';
import { moduleOf } from '../util/files.js';
import { findAzureWorkItems, findTicketKeys, ticketKey } from '../util/text.js';
import { moduleKey } from './git-repo.js';

export interface NormalizedPullRequest {
  number: number | string;
  title: string;
  body: string;
  url: string;
  author: string | null;
  state: string;
  mergedAt: string | null;
  updatedAt: string;
  files: string[];
  /** Prefixo da chave de ticket para work items do Azure Boards. */
  azureProject?: string;
}

/** PR → nó com um Trecho (título e descrição) e ligações: altera Módulos, resolve Tickets, autor (por dentro). */
export const pullRequestItem = (
  sourceName: string,
  provider: string,
  pr: NormalizedPullRequest,
  moduleRoots: string[],
): RawItem => {
  const locator = `pr/${pr.number}`;
  const text = redactSecrets(`PR #${pr.number}: ${pr.title}\n\n${truncate(pr.body ?? '', 6000)}`);
  const changedModules = [...new Set(pr.files.map((f) => moduleOf(f, moduleRoots)))];
  const links: RawLink[] = changedModules.map((root) => ({
    kind: 'changes',
    direction: 'out',
    targetKind: 'module',
    targetKey: moduleKey(sourceName, root),
    proofLocator: locator,
    rationale: `altera ${pr.files.filter((f) => moduleOf(f, moduleRoots) === root).length} arquivo(s)`,
  }));
  for (const key of findTicketKeys(`${pr.title}\n${pr.body}`)) {
    links.push({
      kind: 'resolves',
      direction: 'out',
      targetKind: 'ticket',
      targetKey: ticketKey(key),
      targetName: key,
      proofLocator: locator,
    });
  }
  if (pr.azureProject) {
    for (const id of findAzureWorkItems(`${pr.title}\n${pr.body}`)) {
      const key = `${pr.azureProject}#${id}`;
      links.push({
        kind: 'resolves',
        direction: 'out',
        targetKind: 'ticket',
        targetKey: ticketKey(key),
        targetName: key,
        proofLocator: locator,
      });
    }
  }
  if (pr.author) {
    links.push({
      kind: 'authored',
      direction: 'in',
      targetKind: 'person',
      targetKey: personKey(pr.author),
      targetName: pr.author,
      proofLocator: locator,
    });
  }
  return {
    nodeKind: 'pull_request',
    key: `pr:${provider}:${sourceName}#${pr.number}`,
    name: `#${pr.number} ${pr.title}`,
    summary: truncate(pr.body?.trim() || pr.title, 400),
    url: pr.url,
    attributes: {
      number: pr.number,
      state: pr.state,
      mergedAt: pr.mergedAt,
      files: pr.files.length,
    },
    snippets: [{ kind: 'pull_request', locator, version: pr.updatedAt, text, url: pr.url }],
    links,
  };
};

export interface RepoCursor {
  sha: string | null;
  prsUpdatedAt: string | null;
}

export const parseRepoCursor = (c: string | null): RepoCursor => {
  try {
    const v = JSON.parse(c ?? '{}') as Partial<RepoCursor>;
    return { sha: v.sha ?? null, prsUpdatedAt: v.prsUpdatedAt ?? null };
  } catch {
    return { sha: null, prsUpdatedAt: null };
  }
};
