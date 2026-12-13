# Fontes internas são código, tickets e docs; um agente pesquisa a web pública sobre a empresa

Na versão 1, as **Fontes** internas são código, tickets (Jira, Linear) e documentos; conversas (Slack, Teams) ficam de fora, por ruído e risco de privacidade. Os tickets entram porque guardam o "por quê" do código e ligam cada PR ao objetivo de negócio. Em compensação, um **Pesquisador** (agente) busca sozinho na web pública o que dá contexto à **Organização**: o site dela, o que ela vende, o mercado e os concorrentes, avaliações e notícias. O dev precisa entender a empresa e o mercado, não só o sistema, e isso raramente está nos repositórios.

## Considered Options

- Só código e docs, sem tickets (escolha inicial na Q18, revista no mesmo dia): perde o motivo de negócio por trás do código.
- Código, tickets, docs e Slack, como o Unblocked: mais completo, mas conversas trazem ruído e o problema de canais privados em Capítulos iguais para todos.
- Incluir gravações e vídeos existentes.
- Upload manual de arquivos no lugar de integrações.

## Consequences

- A regra de conflitos do Grill 2 perde a parte de "recência em chat". Fonte interna sempre vence Fonte pública, que só preenche lacunas e é sempre atribuída no Capítulo.
- Informação pública pode estar errada ou ser marketing; os **Revisores** precisam saber a origem de cada afirmação.
