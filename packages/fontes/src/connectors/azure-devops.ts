import { z } from 'zod';
import {
  domainError,
  err,
  ok,
  type RawItem,
  type Result,
  type ScanResult,
  type Source,
  type SourceConnector,
} from '@onboarded/domain';
import { redactSecrets, truncate } from '@onboarded/shared';
import { basicAuth, fetchJson } from '../util/http.js';
import { htmlToText, ticketKey } from '../util/text.js';
import { scanGitRepo } from './git-repo.js';
import { parseRepoCursor, pullRequestItem, type NormalizedPullRequest } from './pull-requests.js';
import type { ConnectorContext } from './context.js';

const Config = z.object({
  organization: z.string(),
  project: z.string(),
  repo: z.string().optional(),
  branch: z.string().optional(),
  boards: z.boolean().default(true),
});

interface AzPr {
  pullRequestId: number;
  title: string;
  description?: string;
  createdBy?: { uniqueName?: string; displayName?: string };
  status: string;
  closedDate?: string;
  creationDate: string;
}

interface AzWorkItem {
  id: number;
  rev: number;
  fields: Record<string, unknown>;
  _links?: { html?: { href: string } };
}

const V = 'api-version=7.1';

/** Azure DevOps: código e PRs do Azure Repos e, se `boards`, work items do Azure Boards como Tickets. */
export class AzureDevOpsConnector implements SourceConnector {
  readonly kind = 'azure_devops' as const;
  constructor(private readonly ctx: ConnectorContext) {}

  async scan(source: Source): Promise<Result<ScanResult>> {
    const cfg = Config.parse(source.config);
    const token = this.ctx.env.AZURE_DEVOPS_TOKEN;
    if (!token) return err(domainError('azure.no_token', 'Falta AZURE_DEVOPS_TOKEN no .env'));
    const auth = basicAuth('', token);
    const headers = { authorization: auth };
    const base = `https://dev.azure.com/${encodeURIComponent(cfg.organization)}/${encodeURIComponent(cfg.project)}`;
    const cursor = parseRepoCursor(source.cursor);
    const items: RawItem[] = [];
    let complete: ScanResult['complete'] = null;
    let sha = cursor.sha;
    let newest = cursor.prsUpdatedAt;

    if (cfg.repo) {
      let repo;
      try {
        repo = await scanGitRepo({
          sourceName: source.name,
          cloneUrl: `${base}/_git/${encodeURIComponent(cfg.repo)}`,
          authHeader: auth,
          branch: cfg.branch,
          dataDir: this.ctx.env.DATA_DIR,
          maxFileBytes: this.ctx.config.ingest.maxFileBytes,
          include: this.ctx.config.ingest.include,
          exclude: this.ctx.config.ingest.exclude,
          previousSha: cursor.sha,
          blobUrl: (path, commit, a, b) =>
            `${base}/_git/${encodeURIComponent(cfg.repo!)}?path=/${encodeURIComponent(path)}&version=GC${commit}${a ? `&line=${a}&lineEnd=${(b ?? a) + 1}&lineStartColumn=1&lineEndColumn=1` : ''}`,
        });
      } catch (e) {
        return err(
          domainError(
            'azure.clone',
            `não consegui clonar ${cfg.repo}. Confira o AZURE_DEVOPS_TOKEN.`,
            e,
          ),
        );
      }
      sha = repo.sha;
      items.push(...repo.items);
      if (!repo.unchanged) complete = { kinds: ['module', 'document'], keys: repo.keys };

      const max = this.ctx.config.ingest.maxPullRequests;
      const prs: NormalizedPullRequest[] = [];
      for (let skip = 0; prs.length < max; skip += 50) {
        const res = await fetchJson<{ value: AzPr[] }>(
          `${base}/_apis/git/repositories/${encodeURIComponent(cfg.repo)}/pullrequests?searchCriteria.status=completed&$top=50&$skip=${skip}&${V}`,
          { headers },
        );
        if (!res.ok) {
          this.ctx.logger.warn('não consegui listar PRs', {
            source: source.name,
            error: res.error.message,
          });
          newest = cursor.prsUpdatedAt;
          prs.length = 0;
          break;
        }
        if (!res.value.value.length) break;
        let reachedOld = false;
        for (const pr of res.value.value) {
          const updated = pr.closedDate ?? pr.creationDate;
          if (cursor.prsUpdatedAt && updated <= cursor.prsUpdatedAt) {
            reachedOld = true;
            break;
          }
          if (!newest || updated > newest) newest = updated;
          prs.push({
            number: pr.pullRequestId,
            title: pr.title,
            body: pr.description ?? '',
            url: `${base}/_git/${encodeURIComponent(cfg.repo)}/pullrequest/${pr.pullRequestId}`,
            author: pr.createdBy?.uniqueName ?? null,
            state: pr.status,
            mergedAt: pr.closedDate ?? null,
            updatedAt: updated,
            files: await this.prFiles(base, cfg.repo, pr.pullRequestId, headers),
            azureProject: cfg.project,
          });
          if (prs.length >= max) break;
        }
        if (reachedOld) break;
      }
      items.push(...prs.map((p) => pullRequestItem(source.name, 'azure', p, repo.moduleRoots)));
    }

    if (cfg.boards) {
      const tickets = await this.workItems(base, cfg.project, headers);
      if (!tickets.ok) return tickets;
      items.push(...tickets.value);
    }

    return ok({ items, complete, cursor: JSON.stringify({ sha, prsUpdatedAt: newest }) });
  }

  private async prFiles(
    base: string,
    repo: string,
    id: number,
    headers: Record<string, string>,
  ): Promise<string[]> {
    const its = await fetchJson<{ value: Array<{ id: number }> }>(
      `${base}/_apis/git/repositories/${encodeURIComponent(repo)}/pullRequests/${id}/iterations?${V}`,
      { headers },
    );
    const last = its.ok ? its.value.value.at(-1)?.id : undefined;
    if (!last) return [];
    const ch = await fetchJson<{ changeEntries: Array<{ item?: { path?: string } }> }>(
      `${base}/_apis/git/repositories/${encodeURIComponent(repo)}/pullRequests/${id}/iterations/${last}/changes?$top=200&${V}`,
      { headers },
    );
    return ch.ok
      ? ch.value.changeEntries.flatMap((c) =>
          c.item?.path ? [c.item.path.replace(/^\//, '')] : [],
        )
      : [];
  }

  private async workItems(
    base: string,
    project: string,
    headers: Record<string, string>,
  ): Promise<Result<RawItem[]>> {
    const max = this.ctx.config.ingest.maxTickets;
    const wiql = await fetchJson<{ workItems: Array<{ id: number }> }>(
      `${base}/_apis/wit/wiql?$top=${max}&${V}`,
      {
        headers,
        body: {
          query: `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project ORDER BY [System.ChangedDate] DESC`,
        },
      },
    );
    if (!wiql.ok) return wiql;
    const ids = wiql.value.workItems.map((w) => w.id).slice(0, max);
    const out: RawItem[] = [];
    for (let i = 0; i < ids.length; i += 200) {
      const batch = await fetchJson<{ value: AzWorkItem[] }>(
        `${base}/_apis/wit/workitems?ids=${ids.slice(i, i + 200).join(',')}&fields=System.Title,System.Description,System.WorkItemType,System.State,System.ChangedDate,System.Tags,Microsoft.VSTS.Common.AcceptanceCriteria&${V}`,
        { headers },
      );
      if (!batch.ok) return batch;
      for (const w of batch.value.value) {
        const f = w.fields;
        const key = `${project}#${w.id}`;
        const title = String(f['System.Title'] ?? '');
        const desc = htmlToText(String(f['System.Description'] ?? ''));
        const ac = htmlToText(String(f['Microsoft.VSTS.Common.AcceptanceCriteria'] ?? ''));
        const url = w._links?.html?.href ?? `${base}/_workitems/edit/${w.id}`;
        out.push({
          nodeKind: 'ticket',
          key: ticketKey(key),
          name: `${key} ${title}`,
          summary: truncate(desc || title, 400),
          url,
          attributes: {
            type: f['System.WorkItemType'],
            state: f['System.State'],
            tags: f['System.Tags'] ?? null,
          },
          snippets: [
            {
              kind: 'ticket',
              locator: `${key}#description`,
              version: `${w.rev}`,
              text: redactSecrets(
                `${key}: ${title}\n\n${truncate(desc, 6000)}${ac ? `\n\nCritérios de aceite:\n${truncate(ac, 3000)}` : ''}`,
              ),
              url,
            },
          ],
          links: [],
        });
      }
    }
    return ok(out);
  }
}
