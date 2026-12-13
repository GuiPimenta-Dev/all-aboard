# Conceitos de domínio são nós próprios do Grafo de contexto

Diferente do Unblocked, que guarda só artefatos (PRs, tickets, docs, conversas) e deixa os conceitos surgirem na busca, nosso **Grafo de contexto** tem **Conceitos** como nós de primeira classe. Uma LLM extrai os Conceitos das **Fontes** (como "media plan" ou "trafficking sheet") e liga cada um ao código, docs, tickets e **Times** relacionados. Escolhemos isso porque o produto ensina domínio, e um **Capítulo** precisa de algo estável para explicar e reaproveitar.

## Considered Options

- Só artefatos, como no Unblocked: menos trabalho na ingestão, mas cada Pedido teria que redescobrir o domínio do zero.
- Conceitos definidos à mão pelo Admin: mais precisos, mas não escalam e contradizem a geração sem humanos (ADR 0003).
- Extração por LLM com curadoria do Admin.

## Consequences

- A extração precisa juntar sinônimos (o vídeo da Monks já mostra "um produto, quatro nomes").
- Conceitos mudam quando as Fontes mudam, e isso alimenta a detecção de desatualização (Grill 8).
