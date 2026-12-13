# Grafo, Trechos e vetores ficam num Postgres com pgvector

Nós, arestas, **Trechos** e embeddings ficam num único Postgres com pgvector. A licença é permissiva (distribuímos o banco em cada **Instalação**, ADR 0002), toda empresa sabe operar Postgres, e nosso **Grafo de contexto** é raso (pré-requisitos, citações, donos), então consultas recursivas bastam.

## Considered Options

- Postgres com Apache AGE (Cypher): projeto menos ativo, e não precisamos de Cypher.
- Neo4j para o grafo: GPL ou licença paga para distribuir, e um segundo banco para cada empresa operar.
- Memgraph ou FalkorDB: rápidos, mas BSL e SSPL/AGPL.
- Kuzu: abandonado pelos autores em outubro de 2025.

## Consequences

- O acesso ao grafo fica atrás de uma camada nossa, para trocar de banco se as travessias ficarem profundas ou lentas.
