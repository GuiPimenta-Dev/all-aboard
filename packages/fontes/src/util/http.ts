import { domainError, err, ok, type Result } from '@onboarded/domain';

export interface HttpOptions {
  headers?: Record<string, string>;
  method?: string;
  body?: unknown;
  retries?: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET/POST JSON com novas tentativas para 429 e 5xx. */
export const fetchJson = async <T>(url: string, opts: HttpOptions = {}): Promise<Result<T>> => {
  const retries = opts.retries ?? 3;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, {
        method: opts.method ?? (opts.body ? 'POST' : 'GET'),
        headers: {
          accept: 'application/json',
          ...(opts.body ? { 'content-type': 'application/json' } : {}),
          ...opts.headers,
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
    } catch (e) {
      if (attempt < retries) {
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      return err(domainError('http.network', `falha de rede em ${new URL(url).host}`, e));
    }
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      const retryAfter = Number(res.headers.get('retry-after'));
      await sleep(
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt,
      );
      continue;
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return err(
        domainError(
          `http.${res.status}`,
          `${res.status} em ${new URL(url).host}${new URL(url).pathname}: ${text.slice(0, 300)}`,
        ),
      );
    }
    return ok((await res.json()) as T);
  }
};

export const basicAuth = (user: string, password: string): string =>
  `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;
