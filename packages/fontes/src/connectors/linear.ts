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
import { fetchJson } from '../util/http.js';
import { ticketKey } from '../util/text.js';
import type { ConnectorContext } from './context.js';

const Config = z.object({ team: z.string() });

interface LinearIssue {
  identifier: string;
  title: string;
  description: string | null;
  url: string;
  updatedAt: string;
  state: { name: string } | null;
  labels: { nodes: Array<{ name: string }> };
  parent: { identifier: string } | null;
  comments: { nodes: Array<{ id: string; body: string; updatedAt: string }> };
}

const QUERY = `query Issues($team: String!, $after: String, $since: DateTimeOrDuration) {
  issues(first: 50, after: $after, orderBy: updatedAt,
         filter: { team: { key: { eq: $team } }, updatedAt: { gte: $since } }) {
    nodes {
      identifier title description url updatedAt
      state { name }
      labels { nodes { name } }
      parent { identifier }
      comments(first: 10) { nodes { id body updatedAt } }
    }
    pageInfo { hasNextPage endCursor }
  }
}`;

export class LinearConnector implements SourceConnector {
  readonly kind = 'linear' as const;
  constructor(private readonly ctx: ConnectorContext) {}

  async scan(source: Source): Promise<Result<ScanResult>> {
    const cfg = Config.parse(source.config);
    const token = this.ctx.env.LINEAR_TOKEN;
    if (!token) return err(domainError('linear.no_token', 'Falta LINEAR_TOKEN no .env'));
    const items: RawItem[] = [];
    let after: string | null = null;
    let newest = source.cursor;
    const max = this.ctx.config.ingest.maxTickets;
    do {
      const res: Result<{
        data?: {
          issues: { nodes: LinearIssue[]; pageInfo: { hasNextPage: boolean; endCursor: string } };
        };
        errors?: unknown;
      }> = await fetchJson('https://api.linear.app/graphql', {
        headers: { authorization: token },
        body: {
          query: QUERY,
          variables: { team: cfg.team, after, since: source.cursor ?? '1970-01-01T00:00:00Z' },
        },
      });
      if (!res.ok) return res;
      if (!res.value.data)
        return err(domainError('linear.graphql', 'erro na API do Linear', res.value.errors));
      const page: { nodes: LinearIssue[]; pageInfo: { hasNextPage: boolean; endCursor: string } } =
        res.value.data.issues;
      for (const i of page.nodes) {
        if (!newest || i.updatedAt > newest) newest = i.updatedAt;
        items.push({
          nodeKind: 'ticket',
          key: ticketKey(i.identifier),
          name: `${i.identifier} ${i.title}`,
          summary: truncate(i.description?.trim() || i.title, 400),
          url: i.url,
          attributes: {
            status: i.state?.name,
            labels: i.labels.nodes.map((l) => l.name),
            parent: i.parent?.identifier ?? null,
          },
          snippets: [
            {
              kind: 'ticket',
              locator: `${i.identifier}#description`,
              version: i.updatedAt,
              text: redactSecrets(
                `${i.identifier}: ${i.title}\n\n${truncate(i.description ?? '', 8000)}`,
              ),
              url: i.url,
            },
            ...i.comments.nodes
              .filter((c) => c.body.length > 40)
              .map((c) => ({
                kind: 'ticket' as const,
                locator: `${i.identifier}#comment-${c.id}`,
                version: c.updatedAt,
                text: redactSecrets(`${i.identifier} (comentário): ${truncate(c.body, 3000)}`),
                url: `${i.url}#comment-${c.id}`,
              })),
          ],
          links: [],
        });
      }
      after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
    } while (after && items.length < max);
    return ok({ items, complete: null, cursor: newest });
  }
}
