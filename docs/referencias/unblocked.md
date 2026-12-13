# Unblocked: como funciona (pesquisa do Grill 2)

Levantado em 13/12/2026 a partir do site e do blog do Unblocked. Não há detalhes públicos de schema, bancos, embeddings ou pesos de ranking.

## O que é

Um "motor de contexto": junta código, conversas, tickets, docs e produção, e entrega uma resposta citada para humanos (web, desktop, Slack, Teams, IDE) e para agentes (MCP, CLI, API). O mesmo motor alimenta Q&A, code review, um agente que abre PRs e um agente de falhas de CI.

## Ingestão

- Fontes: código (GitHub, GitLab, Bitbucket, Azure DevOps), CI, docs (Confluence, Notion, Drive, SharePoint, Miro...), issues (Jira, Linear, Asana), conversas (Slack, Teams, Zendesk, Granola, Fireflies), analytics, produção (Datadog, Sentry, Grafana...), warehouses, MCP customizado e API para empurrar documentos.
- Contínua e por eventos: webhooks atualizam nós e arestas conforme a informação chega.

## Modelo

- Não é "só um grafo": grafo + busca vetorial + consultas relacionais.
- Entidades: pessoas, repos, serviços, arquivos, PRs, commits, issues, documentos, conversas.
- Relações: PR que fechou ticket, time dono de serviço, thread que cita ticket que aponta para PR, correlações por tempo e identificadores.
- Identidade unificada: a mesma pessoa no GitHub, Slack, Jira e SSO vira uma só.
- Grafo de especialistas separado: autoria e revisão de PRs, com decaimento no tempo; expertise ligada a clusters de tema.

## Busca (em etapas)

1. Escopo por intenção e identidade de quem pergunta.
2. Busca paralela: vetorial, travessia do grafo, consulta relacional.
3. Ranking por recência, autoridade, posição no grafo de especialistas e proximidade com o trabalho de quem pergunta.
4. Seleção e compressão para caber no contexto, com citações.

## Conflitos

- Código é a verdade mais forte sobre o comportamento atual.
- Recência pesa, principalmente em chat.
- Fala recente de um especialista vence documento antigo; proposta de alguém novo na área pesa menos.
- Sem resolução limpa: mostra os dois lados com citações; quando alguém resolve, a resolução é lembrada.
- Documentos são tratados como intenção, não como fato.

## Convenções aprendidas

Feedback recorrente em code review vira regra candidata, promovida só com evidência independente suficiente. Escopo por repo.

## Permissões ("Data Shield")

Permissões das Fontes são aplicadas na hora da consulta, por identidade. Revogar acesso na Fonte tira o conteúdo das respostas seguintes.

## Implantação e preço

SaaS (não há self-hosted público). US$ 29 a 35 por usuário por mês; Enterprise sob consulta. SOC 2 Type II, SSO e SCIM.

## Fontes

- https://getunblocked.com
- https://getunblocked.com/blog/inside-the-unblocked-context-engine/
- https://getunblocked.com/answers/is-a-context-engine-just-a-knowledge-graph/
- https://getunblocked.com/llms.txt
