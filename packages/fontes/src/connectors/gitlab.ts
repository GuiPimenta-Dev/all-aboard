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
  project: z.string(),
  branch: z.string().optional(),
  host: z.string().default('gitlab.com'),
});

interface GlMr {
  iid: number;
  title: string;
  description: string | null;
  web_url: string;
  author: { username: string } | null;
  state: string;
  merged_at: string | null;
  updated_at: string;
}

export class GitLabConnector implements SourceConnector {
  readonly kind = 'gitlab' as const;
  constructor(private readonly ctx: ConnectorContext) {}

  async scan(source: Source): Promise<Result<ScanResult>> {
    const cfg = Config.parse(source.config);
    const token = this.ctx.env.GITLAB_TOKEN;
    const api = `https://${cfg.host}/api/v4/projects/${encodeURIComponent(cfg.project)}`;
    const headers: Record<string, string> = token ? { 'private-token': token } : {};
    const cursor = parseRepoCursor(source.cursor);

    let repo;
    try {
      repo = await scanGitRepo({
        sourceName: source.name,
        cloneUrl: `https://${cfg.host}/${cfg.project}.git`,
        authHeader: token ? basicAuth('oauth2', token) : undefined,
        branch: cfg.branch,
        dataDir: this.ctx.env.DATA_DIR,
        maxFileBytes: this.ctx.config.ingest.maxFileBytes,
        include: this.ctx.config.ingest.include,
        exclude: this.ctx.config.ingest.exclude,
        previousSha: cursor.sha,
        blobUrl: (path, sha, a, b) =>
          `https://${cfg.host}/${cfg.project}/-/blob/${sha}/${path}${a ? `#L${a}${b && b !== a ? `-${b}` : ''}` : ''}`,
      });
    } catch (e) {
      return err(
        domainError(
          'gitlab.clone',
          `não consegui clonar ${cfg.project}. Confira o GITLAB_TOKEN.`,
          e,
        ),
      );
    }

    const prs: NormalizedPullRequest[] = [];
    let newest = cursor.prsUpdatedAt;
    const max = this.ctx.config.ingest.maxPullRequests;
    const since = cursor.prsUpdatedAt
      ? `&updated_after=${encodeURIComponent(cursor.prsUpdatedAt)}`
      : '';
    for (let page = 1; prs.length < max; page++) {
      const res = await fetchJson<GlMr[]>(
        `${api}/merge_requests?state=merged&order_by=updated_at&sort=desc&per_page=50&page=${page}${since}`,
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
      for (const mr of res.value) {
        if (!newest || mr.updated_at > newest) newest = mr.updated_at;
        const diffs = await fetchJson<Array<{ new_path: string }>>(
          `${api}/merge_requests/${mr.iid}/diffs?per_page=100`,
          { headers },
        );
        prs.push({
          number: mr.iid,
          title: mr.title,
          body: mr.description ?? '',
          url: mr.web_url,
          author: mr.author?.username ?? null,
          state: mr.state,
          mergedAt: mr.merged_at,
          updatedAt: mr.updated_at,
          files: diffs.ok ? diffs.value.map((d) => d.new_path) : [],
        });
        if (prs.length >= max) break;
      }
    }

    return ok({
      items: [
        ...repo.items,
        ...prs.map((p) => pullRequestItem(source.name, 'gitlab', p, repo.moduleRoots)),
      ],
      complete: repo.unchanged ? null : { kinds: ['module', 'document'], keys: repo.keys },
      cursor: JSON.stringify({ sha: repo.sha, prsUpdatedAt: newest }),
    });
  }
}
