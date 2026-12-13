# Mapa de grills do Onboarded

> Resultado do Grill 0 (13/12/2026). Status: **fechado**, recomendações aceitas pelo Guilherme.
> Cada grill produz: atualizações no `GLOSSARY.md`, ADRs em `docs/adr/` quando houver decisão difícil de reverter, e um resumo em `docs/grills/NN-slug.md`.

## A ideia em uma frase

Um **grafo de contexto** da empresa (inspirado no Unblocked) que alimenta formas interativas de onboarding, começando por **vídeos animados em capítulos** que se reaproveitam e se refazem quando ficam desatualizados, para que o dev entenda o **domínio**, e não só o código.

## Ordem proposta

A ordem segue as dependências: cada grill só começa quando os que ele depende estão fechados.

| # | Grill | Pergunta central | Depende de |
|---|-------|------------------|------------|
| 1 | Visão, público e escopo | Para quem é (time do Guilherme, a empresa inteira, ou produto vendável)? O que é "estar onboardado"? Como medimos? | — |
| 2 | Engenharia reversa do Unblocked | O que o Unblocked faz (fontes, grafo, resolução de conflitos, personalização, superfícies) e o que copiamos, adaptamos ou ignoramos? | 1 |
| 3 | Fontes e ingestão | Quais fontes entram primeiro (GitHub, Jira, Slack, Confluence, Drive, gravações) e como respeitamos permissões? | 1, 2 |
| 4 | Modelo do grafo de contexto | Quais entidades e relações (conceito de domínio, serviço, pessoa, decisão, documento)? Como guardamos proveniência, conflito e frescor? | 2, 3 |
| 5 | Pedagogia e trilhas | Como um Pedido em texto livre vira uma Trilha: escolher, ordenar e reaproveitar Capítulos, pré-requisitos entre eles | 1, 4 |
| 6 | Mídias e superfícies | Vídeo é a melhor mídia? Comparar com HTML interativo, extensão VS Code, tour guiado no código, Q&A, quiz, Slack/MCP. Quando usar cada uma | 5 |
| 7 | Pipeline de vídeo | Roteiro → narração (ElevenLabs?) → animação (Remotion, Motion Canvas, Manim?) → render. Capítulos que chamam capítulos, reaproveitamento | 6 |
| 8 | Frescor e regeneração | Como detectar que um capítulo ou trilha ficou desatualizado (hash das fontes, diff no grafo) e o que refazer | 4, 7 |
| 9 | Linguagem e stack | Rust ou não? Banco de grafo (Neo4j, Memgraph, Postgres + pgvector, outro)? Provedor de LLM | 4, 7, 8 |
| 10 | Arquitetura do backend | Serviços, filas, jobs de render, API, multi-tenant ou não | 9 |
| 11 | Estrutura de pastas e tooling | Monorepo, pastas, CI, testes, padrões de código | 10 |
| 11b | Arquitetura do código | Camadas, fronteiras entre pacotes, como isolar LLM, render, TTS e Fontes, acesso a dados, erros | 10, 11 |
| 12 | Segurança e privacidade | Dados de cliente nas fontes, permissões por pessoa, o que pode aparecer num vídeo | 1, 3 |
| 13 | MVP, piloto e roadmap | Qual o primeiro corte entregável, com qual domínio e quais devs como piloto | todos |

## Decisões do Grill 0

- O produto funciona em qualquer **Organização** (ex.: Monks, PayPal); a Monks é só o piloto. Ver `adr/0001-produto-agnostico-de-empresa.md`. (Revisado no Grill 1: antes era "uso interno primeiro".)
- Self-hosted: cada Organização roda sua própria Instalação, sem multi-tenant. Ver `adr/0002-self-hosted-uma-organizacao-por-instalacao.md`.
- Capítulos sob demanda a partir do Pedido do dev, conferidos por Revisores (agentes LLM) durante o Roteiro, sem revisão humana. Ver `adr/0003-capitulos-sob-demanda-julgados-por-llm.md`.
- Visão e escopo vêm antes da engenharia reversa do Unblocked.
- A escolha de mídias (Grill 6) é separada do pipeline de vídeo (Grill 7).
- Linguagem e banco de grafo só são escolhidos depois de modelar o grafo e o pipeline (Grill 9).
- O domínio piloto é Media Delivery / trafficking, e os vídeos que o Guilherme já fez são a régua de qualidade.
- **Capítulo** é a unidade de conteúdo; vídeo é uma das mídias de um capítulo.
- Custo (LLM, narração, render por capítulo) entra como critério nos Grills 7, 9 e 13.

## Status

| # | Grill | Status |
|---|-------|--------|
| 0 | Mapa de grills | fechado |
| 1 | Visão, público e escopo | fechado |
| 2 | Engenharia reversa do Unblocked | fechado |
| 3 | Fontes e ingestão | fechado |
| 4 | Modelo do grafo de contexto | fechado |
| 5 | Pedagogia e trilhas | fechado |
| 6 | Mídias e superfícies | fechado |
| 7 | Pipeline de vídeo | fechado |
| 8 | Frescor e regeneração | fechado |
| 9 | Linguagem e stack | fechado |
| 10 | Arquitetura do backend | fechado |
| 11 | Estrutura de pastas e tooling | fechado |
| 11b | Arquitetura do código | fechado |
| 12 | Segurança e privacidade | fechado |
| 13 | MVP, piloto e roadmap | fechado |

## Revisões depois dos grills

- ADR 0017: LLM via `claude -p` com a assinatura pessoal do Guilherme.
- ADR 0018: projeto pessoal, um único usuário. Tira login, papéis, Admins e orçamento em dinheiro; o resto fica.
