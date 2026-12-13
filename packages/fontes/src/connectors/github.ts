import { z } from 'zod';
import {
  domainError,
  err,
  ok,
  type Result,
  type ScanResult,
  type Source,
  type SourceConnector,
} from '@onboarded/domain';
import { basicAuth, fetchJson } from '../util/http.js';
import { scanGitRepo } from './git-repo.js';
import { parseRepoCursor, pullRequestItem, type NormalizedPullRequest } from './pull-requests.js';
import type { ConnectorContext } from './context.js';

const Config = z.object({
  repo: z.string(),
  branch: z.string().optional(),
  host: z.string().default('github.com'),
});

interface GhPull {
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  user: { login: string } | null;
  state: string;
  merged_at: string | null;
  updated_at: string;
}

export class GitHubConnector implements SourceConnector {
  readonly kind = 'github' as const;
  constructor(private readonly ctx: ConnectorContext) {}

  async scan(source: Source): Promise<Result<ScanResult>> {
    const cfg = Config.parse(source.config);
    const token = this.ctx.env.GITHUB_TOKEN;
    const api = cfg.host === 'github.com' ? 'https://api.github.com' : `https://${cfg.host}/api/v3`;
    const headers: Record<string, string> = {
      'x-github-api-version': '2022-11-28',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    };
    const cursor = parseRepoCursor(source.cursor);

    let repo;
    try {
      repo = await scanGitRepo({
        sourceName: source.name,
        cloneUrl: `https://${cfg.host}/${cfg.repo}.git`,
        authHeader: token ? basicAuth('x-access-token', token) : undefined,
        branch: cfg.branch,
        dataDir: this.ctx.env.DATA_DIR,
        maxFileBytes: this.ctx.config.ingest.maxFileBytes,
        include: this.ctx.config.ingest.include,
        exclude: this.ctx.config.ingest.exclude,
        previousSha: cursor.sha,
        blobUrl: (path, sha, a, b) =>
          `https://${cfg.host}/${cfg.repo}/blob/${sha}/${path}${a ? `#L${a}${b && b !== a ? `-L${b}` : ''}` : ''}`,
      });
    } catch (e) {
      return err(
        domainError('github.clone', `não consegui clonar ${cfg.repo}. Confira o GITHUB_TOKEN.`, e),
      );
    }

    // PRs fechados e mergeados, do mais recente para o mais antigo, até o último visto.
    const prs: NormalizedPullRequest[] = [];
    let newest = cursor.prsUpdatedAt;
    const max = this.ctx.config.ingest.maxPullRequests;
    outer: for (let page = 1; prs.length < max; page++) {
      const res = await fetchJson<GhPull[]>(
        `${api}/repos/${cfg.repo}/pulls?state=closed&sort=updated&direction=desc&per_page=50&page=${page}`,
        { headers },
      );
      if (!res.ok) {
        // Sem acesso à API de PRs, o código continua entrando; os PRs ficam para a próxima varredura.
        this.ctx.logger.warn('não consegui listar PRs', {
          source: source.name,
          error: res.error.message,
        });
        newest = cursor.prsUpdatedAt;
        prs.length = 0;
        break;
      }
      if (!res.value.length) break;
      for (const p of res.value) {
        if (cursor.prsUpdatedAt && p.updated_at <= cursor.prsUpdatedAt) break outer;
        if (!newest || p.updated_at > newest) newest = p.updated_at;
        if (!p.merged_at) continue;
        const files = await fetchJson<Array<{ filename: string }>>(
          `${api}/repos/${cfg.repo}/pulls/${p.number}/files?per_page=100`,
          { headers },
        );
        prs.push({
          number: p.number,
          title: p.title,
          body: p.body ?? '',
          url: p.html_url,
          author: p.user?.login ?? null,
          state: 'merged',
          mergedAt: p.merged_at,
          updatedAt: p.updated_at,
          files: files.ok ? files.value.map((f) => f.filename) : [],
        });
        if (prs.length >= max) break;
      }
    }

    return ok({
      items: [
        ...repo.items,
        ...prs.map((p) => pullRequestItem(source.name, 'github', p, repo.moduleRoots)),
      ],
      complete: repo.unchanged ? null : { kinds: ['module', 'document'], keys: repo.keys },
      cursor: JSON.stringify({ sha: repo.sha, prsUpdatedAt: newest }),
    });
  }
}
