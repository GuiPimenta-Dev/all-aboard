# Monólito modular, com o render num worker à parte

O Onboarded é um monólito modular em TypeScript: um app (API e web app) e workers do mesmo código. O worker de render roda numa imagem própria, com navegador headless e ffmpeg, e escala independente. Cada **Organização** instala poucas peças (app, workers, Postgres), o que importa num produto self-hosted (ADR 0002).

## Considered Options

- Um tipo de worker só, render incluído: imagem pesada para tudo e escala ruim.
- Microsserviços: mais peças para cada empresa instalar e operar, sem ganho no nosso tamanho.
- Um processo só: render travaria a API.

## Consequences

- Peças de cada Instalação: app, workers, worker de render, Postgres e Redis (fila com BullMQ, Q60).
