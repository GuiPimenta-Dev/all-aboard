import { domainError, err, ok, type Result } from '@onboarded/domain';

/**
 * Sinais da Identidade visual (decisão 36) lidos do site, sem LLM: o WebFetch do `claude -p` entrega
 * só o texto da página e perde o CSS, então as cores precisam vir daqui.
 */
export interface BrandSignals {
  themeColor: string | null;
  /** Cores do CSS da página, das mais usadas para as menos (hex, vezes). */
  colors: Array<[string, number]>;
  /** Variáveis CSS com cor (nome, hex), das mais usadas para as menos. */
  variables: Array<[string, string]>;
  /** Primeira família de cada font-family, das mais usadas para as menos. */
  fonts: Array<[string, number]>;
  /** Candidatos a logo: URL absoluta e de onde veio. */
  logos: Array<{ url: string; from: string }>;
  /** Cores que aparecem nos SVGs dos logos e ícones. */
  logoColors: string[];
}

const UA = 'Mozilla/5.0 (compatible; Onboarded/1.0; +onboarding)';
// As últimas: o CSS do tema costuma vir depois do genérico (é ele que sobrescreve).
const MAX_SHEETS = 60;
const MAX_BYTES = 3_000_000;

const toHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => Math.min(255, v).toString(16).padStart(2, '0')).join('')}`;

/** Cor CSS (#rgb, #rrggbb, rgb()/rgba()) em #rrggbb minúsculo; o resto vira null. */
const normalizeColor = (c: string): string | null => {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (hex) {
    const h = hex[1]!.toLowerCase();
    return h.length === 3 ? `#${[...h].map((x) => x + x).join('')}` : `#${h}`;
  }
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(c.trim());
  return rgb ? toHex(Number(rgb[1]), Number(rgb[2]), Number(rgb[3])) : null;
};

const COLOR = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b|rgba?\(\s*\d+[\s,]+\d+[\s,]+\d+[^)]*\)/gi;

const top = <K>(counts: Map<K, number>, n: number): Array<[K, number]> =>
  [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);

const bump = <K>(m: Map<K, number>, k: K) => m.set(k, (m.get(k) ?? 0) + 1);

/** Atributos de cada tag `name` do HTML. */
const tags = (html: string, name: string): Array<Record<string, string>> =>
  [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map((m) =>
    Object.fromEntries(
      [...m[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map((a) => [
        a[1]!.toLowerCase(),
        a[2] ?? a[3] ?? a[4] ?? '',
      ]),
    ),
  );

const absolute = (href: string, base: string): string | null => {
  try {
    return new URL(href.replace(/&amp;/g, '&'), base).toString();
  } catch {
    return null;
  }
};

/** O que buscar além do HTML: folhas de estilo e candidatos a logo. */
export const pageAssets = (html: string, base: string) => {
  const links = tags(html, 'link');
  const stylesheets = links
    .filter((l) => /\bstylesheet\b/i.test(l.rel ?? '') && l.href)
    .map((l) => absolute(l.href!, base))
    .filter((u): u is string => !!u)
    .slice(-MAX_SHEETS);
  const logos: Array<{ url: string; from: string }> = [];
  for (const l of links) {
    const rel = (l.rel ?? '').toLowerCase();
    if (/icon/.test(rel) && l.href) {
      const url = absolute(l.href, base);
      if (url) logos.push({ url, from: `<link rel="${rel}">` });
    }
  }
  for (const img of tags(html, 'img')) {
    const src = img.src || img['data-src'];
    const hint = [src, img.alt, img.class, img.id].join(' ');
    if (src && /logo/i.test(hint)) {
      const url = absolute(src, base);
      if (url) logos.push({ url, from: `<img alt="${(img.alt ?? '').slice(0, 60)}">` });
    }
  }
  const seen = new Set<string>();
  return {
    stylesheets,
    logos: logos.filter((l) => !seen.has(l.url) && seen.add(l.url)).slice(0, 8),
  };
};

/** Junta os sinais do HTML, do CSS (folhas e inline) e dos SVGs dos logos. */
export const brandSignals = (
  html: string,
  base: string,
  css: string[],
  svgs: string[],
): BrandSignals => {
  const inline = [
    ...[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]!),
    ...tags(html, '[a-z][a-z0-9-]*')
      .map((t) => t.style)
      .filter((s): s is string => !!s),
  ];
  const all = [...css, ...inline].join('\n');

  const colors = new Map<string, number>();
  for (const m of all.matchAll(COLOR)) {
    const c = normalizeColor(m[0]);
    if (c) bump(colors, c);
  }

  const variables = new Map<string, number>();
  for (const m of all.matchAll(
    /--([\w-]+)\s*:\s*(#(?:[0-9a-f]{6}|[0-9a-f]{3})\b|rgba?\([^)]*\))/gi,
  )) {
    const c = normalizeColor(m[2]!);
    if (c) bump(variables, `--${m[1]}: ${c}`);
  }

  const fonts = new Map<string, number>();
  for (const m of all.matchAll(/font-family\s*:\s*([^;}]+)/gi)) {
    const first = m[1]!
      .split(',')[0]!
      .trim()
      .replace(/^["']|["']$/g, '');
    if (first && !/^(inherit|initial|unset|var\(|.*:)/i.test(first)) bump(fonts, first);
  }

  const logoColors = new Set<string>();
  for (const svg of svgs)
    for (const m of svg.matchAll(/(?:fill|stroke|stop-color)\s*[=:]\s*["']?([^"';\s>)]+\)?)/gi)) {
      const c = normalizeColor(m[1]!);
      if (c) logoColors.add(c);
    }

  const themeColor = tags(html, 'meta').find((m) => /theme-color/i.test(m.name ?? ''))?.content;
  return {
    themeColor: themeColor ? normalizeColor(themeColor) : null,
    colors: top(colors, 15),
    variables: top(variables, 25).map(([k]) => {
      const [name, value] = k.split(': ');
      return [name!, value!];
    }),
    fonts: top(fonts, 6),
    logos: pageAssets(html, base).logos,
    logoColors: [...logoColors].slice(0, 12),
  };
};

const get = async (url: string): Promise<string | null> => {
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': UA },
      signal: AbortSignal.timeout(15_000),
    });
    return res.ok ? (await res.text()).slice(0, MAX_BYTES) : null;
  } catch {
    return null;
  }
};

/** Baixa a página, as folhas de estilo e os SVGs dos logos, e extrai os sinais. */
export const readBrandSignals = async (website: string): Promise<Result<BrandSignals>> => {
  const html = await get(website);
  if (!html) return err(domainError('brand.unreachable', `não consegui abrir ${website}`));
  const { stylesheets, logos } = pageAssets(html, website);
  // Folhas e SVGs que falham ficam de fora: os sinais que sobram ainda servem.
  const css = (await Promise.all(stylesheets.map(get))).filter((t): t is string => !!t);
  const svgs = (
    await Promise.all(logos.filter((l) => /\.svg(\?|$)/i.test(l.url)).map((l) => get(l.url)))
  ).filter((t): t is string => !!t);
  return ok(brandSignals(html, website, css, svgs));
};
