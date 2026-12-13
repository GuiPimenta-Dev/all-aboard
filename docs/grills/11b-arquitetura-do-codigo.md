# Grill 11b: Arquitetura do código

Status: fechado, aguardando confirmação. Pedido pelo Guilherme depois do Grill 11.

## Decisões

69. Arquitetura hexagonal leve: domínio puro; portas para LLM, narração, render, gravação de tela, Fontes, banco e fila; adaptadores nos apps (ADR 0015).
70. packages/domain guarda entidades e portas, sem depender de nada. grafo, fontes, pipeline e cenas dependem só do domain; os apps ligam portas a adaptadores. O ESLint barra importações na direção errada.
71. Acesso ao Postgres com Drizzle, só dentro do adaptador de banco; o domínio nunca o vê.
72. Cada uso de LLM é uma tarefa tipada: prompt versionado em arquivo, entrada e saída validadas com Zod, e a versão do prompt gravada junto do resultado.
73. Erros esperados são valores, não exceções. Cada Capítulo tem estado explícito no Postgres (roteiro, revisão, cenas, narração, render, pronto, falhou), que alimenta o progresso que o dev vê. Todo job pode rodar de novo sem duplicar nada.
74. Esquemas Zod compartilhados definem cada rota; o OpenAPI é gerado deles e o web app usa um cliente tipado. O servidor MCP chama os mesmos casos de uso da API.
75. Cada tipo de Cena é um componente React com um esquema Zod dos dados. A LLM preenche o esquema (validado antes do render), e o mesmo componente aparece animado no vídeo e clicável na página. A Identidade visual entra como tema.

## Atenção

A decisão 75 combina com o Remotion (React). O Revideo não usa componentes React (herda o modelo do Motion Canvas), então, se a licença da Remotion não servir, a Biblioteca de cenas precisa de outra forma de escrita, ou de outro motor baseado em React. Isso aumenta o peso da resposta da Remotion.

## Dependências em uma tela

```
apps/*  ──►  packages/{grafo, fontes, pipeline, cenas}  ──►  packages/domain
   └─ liga portas a adaptadores (Drizzle, BullMQ, LLM, ElevenLabs, Remotion)
```
