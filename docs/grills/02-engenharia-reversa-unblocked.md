# Grill 2: Engenharia reversa do Unblocked

Status: fechado e confirmado (13/12/2026). Pesquisa em `referencias/unblocked.md`.

## Decisões

12. Construímos o motor de contexto que serve para ensinar, mais um servidor MCP; sem Slack bot, code review nem agentes (ADR 0004).
13. Conflito entre Fontes: igual ao Unblocked. Código vence, depois recência, depois especialista; sem vencedor claro, o Capítulo mostra os dois lados com a origem de cada um.
14. Capítulos citam times, nunca pessoas, para envelhecer menos. O grafo de especialistas continua existindo para ranquear Fontes em conflitos.
15. Além do Pedido, a Trilha usa o Time do dev e os Capítulos que ele já viu (pula o que já sabe). Sem histórico completo de contribuições.
16. Conceitos de domínio são nós próprios do grafo, extraídos por LLM e ligados a código, docs, tickets e Times (ADR 0005).
17. Convenções aprendidas de code review ficam fora da versão 1.

## O que copiamos, adaptamos e deixamos de fora

| Do Unblocked | Decisão |
|---|---|
| Motor de contexto (grafo + vetorial + relacional) | Copiamos, focado em ensinar |
| Servidor MCP | Copiamos |
| Slack/Teams bot, code review, agente de PRs, agente de CI | Fora |
| Resolução de conflitos (código > recência > especialista) | Copiamos igual |
| Grafo de especialistas | Copiamos, só para ranquear Fontes; Capítulos citam Times |
| Personalização por histórico | Adaptamos: Time do dev + Capítulos já vistos |
| Só artefatos no grafo | Adaptamos: Conceitos de domínio viram nós (ADR 0005) |
| Convenções aprendidas | Fora da versão 1 |
| SaaS | Trocamos por self-hosted (ADR 0002) |

## Questões levadas para outros grills

- Grill 3: ingestão por webhooks e identidade unificada da pessoa entre ferramentas.
- Grill 4: schema do grafo com Conceitos, Times, artefatos e origem de cada fato.
- Grill 9: onde guardar grafo, vetores e dados relacionais.
- Grill 12: permissões por pessoa na hora da consulta (o "Data Shield"), e o choque com Capítulos iguais para todos.
