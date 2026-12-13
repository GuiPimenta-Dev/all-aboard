# Remotion com a licença gratuita

Os vídeos são renderizados com Remotion (Cenas em React + Zod, ADR 0010). A pendência do Grill 9 era a licença: a Remotion é gratuita para pessoas físicas, inclusive em uso comercial, e para organizações de até 3 pessoas; empresas maiores precisam da Company License. Com o ADR 0018 o Onboarded virou ferramenta pessoal de um único usuário (Guilherme), instalada por ele para se onboardar, então a licença gratuita se aplica. Revideo deixa de ser plano B.

Fonte: remotion.dev/docs/license (FAQ consultado em 13/12/2026).

## Considered Options

- Remotion com licença gratuita: escolhido.
- Revideo (MIT): sem dúvida de licença, mas comunidade menor e API diferente; reescrever a Biblioteca de Cenas.
- Comprar a Company License: só faz sentido se o Onboarded voltar a ser produto para empresas.

## Consequences

- Zona cinzenta: o FAQ diz que conta o tamanho de quem usa, e que automações rodando dentro de empresas com mais de 3 pessoas não são cobertas pela licença gratuita. Rodar o Onboarded na máquina dele, mas sobre dados do empregador, pode ser lido como uso pela empresa. Antes de usar dentro de uma empresa grande, confirmar com a Remotion ou pedir que a empresa pague a licença.
- Se o Onboarded voltar a ser instalado por empresas (contra o ADR 0018), a Company License vira obrigatória ou trocamos para Revideo. As Cenas ficam isoladas em `packages/cenas`, atrás de `RenderPort`, para que a troca não toque o resto.
- A versão da Remotion fica fixa (4.0.549) em todos os pacotes, como a própria Remotion exige.
