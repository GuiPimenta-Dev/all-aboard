# Grill 10: Arquitetura do backend

Status: fechado e confirmado (13/12/2026).

## Decisões

59. Monólito modular: um app (API + web) e workers do mesmo código; o render roda num worker com imagem própria e escala sozinho (ADR 0014).
60. Orquestração: Redis com BullMQ. Cada passo do pipeline é um job com novas tentativas que agenda o próximo. A Instalação passa a ter app, workers, Postgres e Redis.
61. Instalação só por Docker Compose na versão 1 (imagens publicadas por nós); Kubernetes depois.
62. Arquivos (vídeo, áudio, gravações) em armazenamento compatível com S3: MinIO no Compose, ou o S3/GCS da Organização. O Postgres guarda só metadados.
63. API em Fastify (usada pelo web app, pelo MCP e pelos workers) e web app em React com Vite.

## A Instalação em uma tela (Docker Compose)

| Serviço | O que faz |
|---|---|
| app | API Fastify + web app React + servidor MCP |
| worker | Ingestão, Pesquisador, Roteiros, Revisores, triagem (jobs no BullMQ) |
| worker-render | Narração (ElevenLabs), gravação de tela e render (navegador headless + ffmpeg) |
| postgres | Grafo, Trechos, vetores (pgvector), metadados |
| redis | Fila de jobs (BullMQ) |
| minio | Vídeos, áudios e gravações (ou o S3/GCS da Organização) |

Só chamadas de saída (Fontes, LLM, ElevenLabs, web pública); nada entra da internet (Grill 3).

## Questões levadas para outros grills

- Grill 11: monorepo e pacotes compartilhados entre app, worker e worker-render.
- Grill 12: login dos devs e do Admin (SSO?), guarda das chaves de LLM, ElevenLabs e do ambiente de teste.
