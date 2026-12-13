# Bancos para o Grafo de contexto (pesquisa do Grill 9)

Levantado em 13/12/2026. O ponto central para nós é a licença: o Onboarded é um produto que cada Organização instala (ADR 0002), então distribuímos o banco junto.

| Banco | Licença | Nota |
|---|---|---|
| PostgreSQL + pgvector | PostgreSQL License (permissiva) | Toda empresa sabe operar. Grafo como tabelas de nós e arestas, com consultas recursivas; vetores no mesmo banco. Nosso grafo é raso (pré-requisitos, citações), então isso basta. |
| Apache AGE (extensão do Postgres) | Apache 2.0 | Cypher dentro do Postgres; projeto menos ativo. |
| Neo4j | Community GPLv3; Enterprise comercial | Padrão de mercado, mas GPL ou licença paga para distribuir. |
| Memgraph | Community BSL | Rápido (em memória), compatível com Cypher; BSL limita uso comercial. |
| FalkorDB | SSPLv1 ou AGPLv3 | Módulo do Redis; licenças com condições fortes. |
| Kuzu | MIT | Embutido e rápido, mas foi abandonado pelos autores em outubro de 2025. Descartado. |

## Fontes

- https://www.theregister.com/2025/10/14/kuzudb_abandoned/
- https://resources.rework.com/tools/ai-data-infra/best-knowledge-graph-databases-2026
- https://gitlab.com/gitlab-org/rust/knowledge-graph/-/work_items/254
