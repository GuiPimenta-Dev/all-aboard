FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates ffmpeg chromium fonts-noto fonts-noto-color-emoji && rm -rf /var/lib/apt/lists/*
RUN corepack enable && npm install -g @anthropic-ai/claude-code
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @onboarded/web build
ENV NODE_ENV=production
