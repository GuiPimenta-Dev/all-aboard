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
import { chunkMarkdown, htmlToText } from '../util/text.js';
import type { ConnectorContext } from './context.js';

const Config = z.object({ site: z.string(), space: z.string() });

interface Page {
  id: string;
  title: string;
  parentId?: string | null;
  version: { number: number; createdAt: string };
  body?: { storage?: { value: string } };
  _links: { webui: string };
}

/** Confluence Cloud (API v2): todas as páginas do espaço viram Documentos. */
export class ConfluenceConnector implements SourceConnector {
  readonly kind = 'confluence' as const;
  constructor(private readonly ctx: ConnectorContext) {}

  async scan(source: Source): Promise<Result<ScanResult>> {
    const cfg = Config.parse(source.config);
    const { CONFLUENCE_EMAIL: email, CONFLUENCE_TOKEN: token } = this.ctx.env;
    if (!email || !token)
      return err(
        domainError('confluence.no_token', 'Falta CONFLUENCE_EMAIL ou CONFLUENCE_TOKEN no .env'),
      );
    const site = cfg.site.replace(/\/$/, '').replace(/^(?!https?:\/\/)/, 'https://');
    const headers = { authorization: basicAuth(email, token) };

    const spaces = await fetchJson<{ results: Array<{ id: string; key: string }> }>(
      `${site}/wiki/api/v2/spaces?keys=${encodeURIComponent(cfg.space)}`,
      { headers },
    );
    if (!spaces.ok) return spaces;
    const space = spaces.value.results[0];
    if (!space) return err(domainError('confluence.space', `espaço ${cfg.space} não encontrado`));

    const items: RawItem[] = [];
    let url: string | null =
      `${site}/wiki/api/v2/spaces/${space.id}/pages?body-format=storage&limit=50&status=current`;
    while (url) {
      const res: Result<{ results: Page[]; _links?: { next?: string } }> = await fetchJson(url, {
        headers,
      });
      if (!res.ok) return res;
      for (const p of res.value.results) {
        const pageUrl = `${site}/wiki${p._links.webui}`;
        const text = redactSecrets(htmlToText(p.body?.storage?.value ?? ''));
        const snippets = chunkMarkdown(`# ${p.title}\n\n${text}`).map((c) => ({
          kind: 'doc' as const,
          locator: `page/${p.id}${c.anchor}`,
          version: String(p.version.number),
          text: c.text,
          url: pageUrl,
        }));
        if (!snippets.length) continue;
        items.push({
          nodeKind: 'document',
          key: `doc:confluence:${site.replace(/^https?:\/\//, '')}:${p.id}`,
          name: p.title,
          summary:
            truncate(text.split(/\n{2,}/).find((x) => x.trim() && !x.startsWith('#')) ?? '', 400) ||
            null,
          url: pageUrl,
          attributes: {
            space: cfg.space,
            version: p.version.number,
            updatedAt: p.version.createdAt,
            parentId: p.parentId ?? null,
          },
          snippets,
          links: [],
        });
      }
      const next: string | undefined = res.value._links?.next;
      url = next ? `${site}${next.startsWith('/wiki') ? '' : '/wiki'}${next}` : null;
    }
    return ok({
      items,
      complete: { kinds: ['document'], keys: items.map((i) => i.key) },
      cursor: new Date().toISOString(),
    });
  }
}
