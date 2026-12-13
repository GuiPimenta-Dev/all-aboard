# O Onboarded funciona em qualquer empresa; a Monks é só o piloto

O Onboarded é um produto para ser instalado em qualquer **Organização** (Monks, PayPal ou outra): nada do domínio de uma empresa fica no código, todo o conteúdo vem do **Grafo de contexto** montado a partir das **Fontes** dela. O piloto é o time de Media Delivery da Monks, mas ele só valida o produto, não molda o modelo.

## Considered Options

- Ferramenta interna só para a Monks, generalizada depois (decisão inicial do Grill 0, revertida em 13/12/2026): mais rápida no começo, mas convida a fixar conceitos de trafficking no código.

## Consequences

- O modelo do grafo (Grill 4) precisa de entidades genéricas; termos como "media plan" são dados de uma Organização, não tipos do sistema.
- Isolamento entre Organizações, instalação e permissões viram requisito desde o início (Grills 10 e 12).
