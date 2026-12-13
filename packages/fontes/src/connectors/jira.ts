import { z } from 'zod';
import {
  domainError,
  err,
  ok,
  type RawItem,
  type RawLink,
  type Result,
  type ScanResult,
  type Source,
  type SourceConnector,
} from '@onboarded/domain';
import { redactSecrets, truncate } from '@onboarded/shared';
import { basicAuth, fetchJson } from '../util/http.js';
import { adfToText, ticketKey } from '../util/text.js';
import type { ConnectorContext } from './context.js';

const Config = z.object({ site: z.string(), project: z.string(), jql: z.string().optional() });

interface JiraIssue {
  key: string;
  fields: {
    summary: string;
    description: unknown;
    status?: { name: string };
    issuetype?: { name: string };
    labels?: string[];
    updated: string;
    parent?: { key: string };
    issuelinks?: Array<{
      type: { outward: string; inward: string };
      outwardIssue?: { key: string };
      inwardIssue?: { key: string };
    }>;
    comment?: { comments: Array<{ id: string; body: unknown; updated: string }> };
  };
}

/** Jira Cloud: tickets do projeto, com descrição e comentários como Trechos. */
export class JiraConnector implements SourceConnector {
  readonly kind = 'jira' as const;
  constructor(private readonly ctx: ConnectorContext) {}

  async scan(source: Source): Promise<Result<ScanResult>> {
    const cfg = Config.parse(source.config);
    const { JIRA_EMAIL: email, JIRA_TOKEN: token } = this.ctx.env;
    if (!email || !token)
      return err(domainError('jira.no_token', 'Falta JIRA_EMAIL ou JIRA_TOKEN no .env'));
    const site = cfg.site.replace(/\/$/, '').replace(/^(?!https?:\/\/)/, 'https://');
    const headers = { authorization: basicAuth(email, token) };
    const since = source.cursor ? ` AND updated >= "${source.cursor}"` : '';
    const jql = `${cfg.jql ?? `project = "${cfg.project}"`}${since} ORDER BY updated DESC`;

    const items: RawItem[] = [];
    let newest: string | null = null;
    let next: string | undefined;
    const max = this.ctx.config.ingest.maxTickets;
    do {
      const res = await fetchJson<{ issues: JiraIssue[]; nextPageToken?: string }>(
        `${site}/rest/api/3/search/jql`,
        {
          headers,
          body: {
            jql,
            maxResults: 100,
            nextPageToken: next,
            fields: [
              'summary',
              'description',
              'status',
              'issuetype',
              'labels',
              'updated',
              'parent',
              'issuelinks',
              'comment',
            ],
          },
        },
      );
      if (!res.ok) return res;
      for (const issue of res.value.issues) {
        if (!newest || issue.fields.updated > newest) newest = issue.fields.updated;
        items.push(this.toItem(site, issue));
      }
      next = res.value.nextPageToken;
    } while (next && items.length < max);

    // Jira aceita "yyyy-MM-dd HH:mm" no JQL.
    const cursor = newest ? newest.slice(0, 16).replace('T', ' ') : source.cursor;
    return ok({ items, complete: null, cursor });
  }

  private toItem(site: string, issue: JiraIssue): RawItem {
    const f = issue.fields;
    const url = `${site}/browse/${issue.key}`;
    const description = adfToText(f.description).trim();
    const snippets = [
      {
        kind: 'ticket' as const,
        locator: `${issue.key}#description`,
        version: f.updated,
        text: redactSecrets(`${issue.key}: ${f.summary}\n\n${truncate(description, 8000)}`),
        url,
      },
      ...(f.comment?.comments ?? []).slice(-10).flatMap((c) => {
        const body = adfToText(c.body).trim();
        return body.length > 40
          ? [
              {
                kind: 'ticket' as const,
                locator: `${issue.key}#comment-${c.id}`,
                version: c.updated,
                text: redactSecrets(`${issue.key} (comentário): ${truncate(body, 3000)}`),
                url: `${url}?focusedCommentId=${c.id}`,
              },
            ]
          : [];
      }),
    ];
    const links: RawLink[] = [];
    // Ligações entre tickets ficam como atributo: o Grafo não tem aresta Ticket→Ticket (Grill 4).
    const related = [
      ...(f.parent ? [{ rel: 'parent', key: f.parent.key }] : []),
      ...(f.issuelinks ?? []).flatMap((l) =>
        l.outwardIssue
          ? [{ rel: l.type.outward, key: l.outwardIssue.key }]
          : l.inwardIssue
            ? [{ rel: l.type.inward, key: l.inwardIssue.key }]
            : [],
      ),
    ];
    return {
      nodeKind: 'ticket',
      key: ticketKey(issue.key),
      name: `${issue.key} ${f.summary}`,
      summary: truncate(description || f.summary, 400),
      url,
      attributes: {
        type: f.issuetype?.name,
        status: f.status?.name,
        labels: f.labels ?? [],
        related,
      },
      snippets,
      links,
    };
  }
}
