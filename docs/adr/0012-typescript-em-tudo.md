# TypeScript em tudo; Rust só se aparecer um ponto quente medido

API, ingestão, workers, web app e render são escritos em TypeScript. O tempo do Onboarded vai em esperar LLM, narração e render de vídeo, não em CPU próprio, e o render (Remotion ou Revideo) e o web app já são TypeScript. Uma linguagem só reduz o custo de manter e de contratar.

## Considered Options

- Rust no núcleo e TypeScript no render e no web app: a ideia inicial do Guilherme. Mais rápido onde não está o gargalo, e duas linguagens desde o primeiro dia.
- Python no núcleo, pelo ecossistema de LLM.
- Go no núcleo.

## Consequences

- Se a ingestão ou a travessia do grafo virar gargalo medido, essa parte pode ir para Rust depois, atrás de uma fronteira clara.
