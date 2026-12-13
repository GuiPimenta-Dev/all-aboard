# Capítulos são gerados sob demanda e julgados por uma LLM, sem revisão humana

O dev escreve um **Pedido** em texto livre; o Onboarded monta uma **Trilha** de **Capítulos**, reaproveita os que já existem e gera só os que faltam. Como a geração acontece na hora em que o dev pergunta, não há pessoa no caminho: enquanto o **Roteiro** é escrito, **Revisores** (agentes LLM rigorosos) conferem a veracidade de cada afirmação contra as **Fontes**, e o sistema vigia ativamente quando um **Capítulo** fica desatualizado.

## Considered Options

- Revisão humana de toda versão nova antes de chegar ao dev: mais segura contra erro de domínio, mas impossível com geração sob demanda.
- Revisão humana só dos trechos que os Revisores marcam como fracos ou em conflito.

## Consequences

- A qualidade depende dos Revisores conferirem o Roteiro contra o **Grafo de contexto**, então cada afirmação precisa de origem rastreável (Grills 4 e 7).
- Capítulos precisam ser reaproveitáveis entre devs, o que define sua granularidade (Grill 5).
- É preciso um caminho para um dev apontar erro num Capítulo já entregue.
