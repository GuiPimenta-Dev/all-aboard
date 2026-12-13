# Grill 9: Linguagem e stack

Status: fechado e confirmado (13/12/2026). Pesquisa em `referencias/ferramentas-video.md` e `referencias/bancos-de-grafo.md`.

## Decisões

54. TypeScript em tudo (API, ingestão, workers, web app, render). Rust só se aparecer um ponto quente medido (ADR 0012).
55. Postgres com pgvector, tudo num banco só: nós, arestas, Trechos e vetores (ADR 0013).
56. Render: Remotion, se a licença permitir distribuir num produto self-hosted (perguntar à Remotion antes de codar); senão, Revideo (MIT). A Biblioteca de cenas fica atrás de uma interface nossa. Pendência: contato com a Remotion.
57. Narração: só ElevenLabs, com a chave da Organização. Consequência: o texto dos Roteiros sai da rede da empresa para a ElevenLabs (entra no Grill 12).
58. LLM: um provedor padrão (ex.: Claude), com a chave da Organização ou pela nuvem que ela já contrata (Bedrock, Vertex). Modelo forte para Roteiro e Revisores; rápido e barato para triagem e extração.

## A stack em uma tela

| Peça | Escolha |
|---|---|
| Linguagem | TypeScript em tudo (ADR 0012) |
| Banco | Postgres + pgvector (ADR 0013) |
| Render | Remotion se a licença permitir; senão Revideo |
| Narração | ElevenLabs |
| LLM | Provedor padrão, modelos forte e rápido |

## Pendências e questões levadas

- Guilherme: perguntar à Remotion se a licença cobre um produto que o cliente instala.
- Grill 10: framework do web app, fila de jobs (de preferência no próprio Postgres, para não somar Redis), empacotamento da Instalação, GPU ou não para render.
- Grill 12: Roteiros saem da rede para a ElevenLabs e o provedor de LLM.
- Grill 13: estimativa de custo por Capítulo (LLM + narração + render) para calibrar o orçamento.
