/** Utilitários de texto para transformar conteúdo das Fontes em Trechos. */

export interface Chunk {
  /** Sufixo do locator, ex. "#L1-L60" ou "#intro". */
  anchor: string;
  text: string;
  startLine?: number;
  endLine?: number;
}

const MAX_CHARS = 2400;

/** Código: blocos de até ~60 linhas, cortando em linhas em branco quando possível. */
export const chunkCode = (content: string, maxLines = 60): Chunk[] => {
  const lines = content.split('\n');
  const chunks: Chunk[] = [];
  let start = 0;
  while (start < lines.length) {
    let end = Math.min(start + maxLines, lines.length);
    if (end < lines.length) {
      for (let i = end; i > start + maxLines / 2; i--) {
        if (lines[i - 1]!.trim() === '') {
          end = i;
          break;
        }
      }
    }
    let text = lines.slice(start, end).join('\n');
    if (text.length > MAX_CHARS * 2) text = text.slice(0, MAX_CHARS * 2);
    if (text.trim())
      chunks.push({ anchor: `#L${start + 1}-L${end}`, text, startLine: start + 1, endLine: end });
    start = end;
  }
  return chunks;
};

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'secao';

/** Markdown/texto: uma seção por título; seções grandes viram partes. Âncoras estáveis pelo título. */
export const chunkMarkdown = (content: string): Chunk[] => {
  const lines = content.split('\n');
  const sections: Array<{ title: string; start: number; lines: string[] }> = [];
  let current = { title: 'inicio', start: 1, lines: [] as string[] };
  let inFence = false;
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) inFence = !inFence;
    const h = !inFence && /^#{1,4}\s+(.+)/.exec(line);
    if (h && current.lines.some((l) => l.trim())) {
      sections.push(current);
      current = { title: h[1]!.trim(), start: i + 1, lines: [line] };
    } else {
      if (h) current.title = h[1]!.trim();
      current.lines.push(line);
    }
  });
  sections.push(current);

  const seen = new Map<string, number>();
  const chunks: Chunk[] = [];
  for (const s of sections) {
    const text = s.lines.join('\n').trim();
    if (!text) continue;
    let base = slug(s.title);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    if (n) base = `${base}-${n + 1}`;
    if (text.length <= MAX_CHARS) {
      chunks.push({
        anchor: `#${base}`,
        text,
        startLine: s.start,
        endLine: s.start + s.lines.length - 1,
      });
    } else {
      const paras = text.split(/\n{2,}/);
      let buf = '';
      let part = 1;
      for (const p of paras) {
        if (buf && buf.length + p.length > MAX_CHARS) {
          chunks.push({ anchor: `#${base}-${part++}`, text: buf.trim() });
          buf = '';
        }
        buf += `${p.slice(0, MAX_CHARS * 2)}\n\n`;
      }
      if (buf.trim()) chunks.push({ anchor: `#${base}-${part}`, text: buf.trim() });
    }
  }
  return chunks;
};

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** HTML (ex.: Confluence storage) para texto com títulos em Markdown. */
export const htmlToText = (html: string): string =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(
      /<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi,
      (_m, n: string, t: string) => `\n\n${'#'.repeat(Number(n))} ${t}\n\n`,
    )
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/(p|div|tr|li|ul|ol|table|blockquote|pre)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e: string) =>
      e.startsWith('#x')
        ? String.fromCodePoint(parseInt(e.slice(2), 16))
        : e.startsWith('#')
          ? String.fromCodePoint(Number(e.slice(1)))
          : (ENTITIES[e.toLowerCase()] ?? m),
    )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

interface AdfNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
}

/** Atlassian Document Format (Jira Cloud v3) para texto. */
export const adfToText = (node: unknown): string => {
  if (!node || typeof node !== 'object') return typeof node === 'string' ? node : '';
  const n = node as AdfNode;
  const inner = (n.content ?? []).map(adfToText).join('');
  switch (n.type) {
    case 'text':
      return n.text ?? '';
    case 'hardBreak':
      return '\n';
    case 'paragraph':
      return `${inner}\n\n`;
    case 'heading':
      return `${'#'.repeat(Number(n.attrs?.level ?? 2))} ${inner}\n\n`;
    case 'listItem':
      return `- ${inner.trim()}\n`;
    case 'codeBlock':
      return `\`\`\`\n${inner}\n\`\`\`\n\n`;
    case 'mention':
      return String(n.attrs?.text ?? '');
    case 'inlineCard':
      return String(n.attrs?.url ?? '');
    default:
      return inner;
  }
};

/** Chaves de ticket citadas num texto (Jira e Linear usam o formato ABC-123). */
export const findTicketKeys = (text: string): string[] => {
  const keys = new Set<string>();
  for (const m of text.matchAll(/\b([A-Z][A-Z0-9]{1,9}-\d{1,6})\b/g)) {
    // Evita falsos positivos comuns.
    if (!/^(UTF|ISO|SHA|RFC|HTTP|TLS|SSL|CVE|AES|RSA|PR|MR)-/.test(m[1]!)) keys.add(m[1]!);
  }
  return [...keys];
};

/** Ids de work item do Azure Boards citados (AB#123). */
export const findAzureWorkItems = (text: string): string[] => [
  ...new Set([...text.matchAll(/\bAB#(\d+)\b/g)].map((m) => m[1]!)),
];

export const ticketKey = (key: string): string => `ticket:${key.toUpperCase()}`;
