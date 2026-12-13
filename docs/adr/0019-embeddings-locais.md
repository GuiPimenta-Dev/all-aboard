# Embeddings locais com transformers.js

Os vetores dos **Trechos** são calculados na própria máquina com transformers.js e o modelo `multilingual-e5-small` (384 dimensões, português e inglês). O Onboarded é um projeto pessoal que usa a assinatura do Claude via `claude -p` (ADR 0017), e o Claude não oferece embeddings; com um modelo local não há outra chave de API, custo por uso nem código da empresa saindo da máquina para mais um provedor.

## Considered Options

- Voyage AI (recomendado pela Anthropic): melhor qualidade, mas exige chave e manda todo o código para fora.
- OpenAI `text-embedding-3-small`: mesma objeção, e mais um fornecedor.
- Busca só por texto (sem vetores): mais simples, mas perde sinônimos e perguntas em linguagem natural.

## Consequences

- Na primeira execução o modelo (~120 MB) é baixado do Hugging Face e fica em `DATA_DIR/models`.
- A busca é híbrida (vetores + texto, Reciprocal Rank Fusion), então ainda funciona bem quando o vetor erra termos internos.
- Trocar de modelo exige migração (a dimensão da coluna é fixa) e recalcular todos os vetores. O `EmbeddingPort` deixa a troca restrita a um adaptador.
- `EMBEDDING_PROVIDER=hash` existe só para testes e para rodar sem baixar o modelo.
