import { createHash } from 'node:crypto';
import type { EmbeddingPort } from '@onboarded/domain';

/**
 * Embeddings locais com transformers.js: nenhuma chave de API e nada sai da máquina.
 * O modelo padrão (multilingual-e5-small, 384 dimensões) entende português e inglês.
 * Ele é baixado do Hugging Face na primeira vez e fica em cache.
 */
export class LocalEmbeddings implements EmbeddingPort {
  readonly dimensions = 384;
  private extractor: Promise<
    (texts: string[], opts: Record<string, unknown>) => Promise<{ tolist(): number[][] }>
  > | null = null;

  constructor(
    readonly model: string,
    private readonly cacheDir?: string,
  ) {}

  private load() {
    this.extractor ??= (async () => {
      const t = await import('@huggingface/transformers');
      if (this.cacheDir) t.env.cacheDir = this.cacheDir;
      const pipe = await t.pipeline('feature-extraction', this.model, { dtype: 'q8' });
      return pipe as unknown as (
        texts: string[],
        opts: Record<string, unknown>,
      ) => Promise<{ tolist(): number[][] }>;
    })();
    return this.extractor;
  }

  async embed(texts: string[], purpose: 'document' | 'query'): Promise<number[][]> {
    if (!texts.length) return [];
    const extractor = await this.load();
    // Os modelos E5 pedem prefixo "query:" ou "passage:".
    const prefix = /e5/i.test(this.model) ? (purpose === 'query' ? 'query: ' : 'passage: ') : '';
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += 16) {
      const batch = texts.slice(i, i + 16).map((t) => prefix + t.slice(0, 2000));
      const tensor = await extractor(batch, { pooling: 'mean', normalize: true });
      out.push(...tensor.tolist());
    }
    return out;
  }
}

/** Embeddings determinísticos por hashing de palavras. Só para testes e para rodar sem baixar modelo. */
export class HashEmbeddings implements EmbeddingPort {
  readonly model = 'hash-v1';
  constructor(readonly dimensions = 384) {}

  async embed(texts: string[]): Promise<number[][]> {
    return texts.map((text) => {
      const v = new Array<number>(this.dimensions).fill(0);
      for (const word of text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []) {
        const h = createHash('md5').update(word).digest();
        const idx = h.readUInt32LE(0) % this.dimensions;
        v[idx]! += h[4]! & 1 ? 1 : -1;
      }
      const norm = Math.hypot(...v) || 1;
      return v.map((x) => x / norm);
    });
  }
}
