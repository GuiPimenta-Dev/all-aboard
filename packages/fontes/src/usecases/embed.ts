import type { Deps } from './types.js';

/** Calcula os vetores dos Trechos novos ou alterados. */
export const embedPendingSnippets = async (
  { repo, embeddings, logger }: Pick<Deps, 'repo' | 'embeddings' | 'logger'>,
  batchSize = 64,
): Promise<number> => {
  let total = 0;
  for (;;) {
    const pending = await repo.snippetsWithoutEmbedding(batchSize);
    if (!pending.length) break;
    const vectors = await embeddings.embed(
      pending.map((s) => s.text),
      'document',
    );
    await repo.setEmbeddings(
      pending.map((s, i) => ({ snippetId: s.id, embedding: vectors[i]!, model: embeddings.model })),
    );
    total += pending.length;
    if (total % 640 === 0) logger.info('embeddings', { total });
  }
  if (total) logger.info('embeddings calculados', { total, model: embeddings.model });
  return total;
};
