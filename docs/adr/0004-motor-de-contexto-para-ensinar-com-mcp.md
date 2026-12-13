# Construímos só o motor de contexto que serve para ensinar, mais um servidor MCP

Do Unblocked, copiamos o que o onboarding precisa: ingestão, **Grafo de contexto** com busca vetorial, origem de cada fato, resolução de conflitos e frescor. Expomos o motor também por um servidor MCP, para o dev perguntar pelo Claude Code ou Cursor. Slack bot, code review, agente que abre PRs e agente de CI ficam de fora.

## Considered Options

- Só o motor para ensinar, sem MCP: menor, mas o dev perderia o contexto dentro do editor, onde trabalha.
- Clone completo do Unblocked: compete num produto maduro e tira o foco dos Capítulos.
- Usar o Unblocked como fonte e construir só a camada de Capítulos: rápido, mas é SaaS, o que contradiz o ADR 0002 (self-hosted), e nos deixa sem controle da origem e do frescor de cada fato.
