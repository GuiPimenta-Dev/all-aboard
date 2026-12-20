import Fastify, { type FastifyInstance } from 'fastify';
import swagger from '@fastify/swagger';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { createReadStream, existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { stat } from 'node:fs/promises';
import { NODE_KINDS, USAGE_KINDS, type NodeKind, type StoragePort } from '@onboarded/domain';
import { createMcpServer, type McpActions } from './mcp.js';
import type { GraphQueries } from './queries.js';
import type { LearningApi } from './learning.js';

const Kind = z.enum(NODE_KINDS as [NodeKind, ...NodeKind[]]);

/** API Fastify (decisão 63) com rotas definidas por esquemas Zod, OpenAPI gerado deles (decisão 74) e o MCP em /mcp. */
export const buildServer = async (
  q: GraphQueries,
  actions: McpActions = {},
  opts: {
    logger?: boolean;
    learning?: LearningApi;
    storage?: StoragePort;
    /** Pasta do web app já construído (apps/web/dist): a API serve a página em "/" (decisão 63). */
    webDir?: string | null;
  } = {},
): Promise<FastifyInstance> => {
  const app = Fastify({
    logger: opts.logger ?? true,
    // O web app chama /api/...; aqui as rotas não têm o prefixo.
    rewriteUrl: (req) => (req.url?.startsWith('/api/') ? req.url.slice(4) : (req.url ?? '/')),
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(swagger, {
    openapi: { info: { title: 'Onboarded API', version: '0.1.0' } },
    transform: jsonSchemaTransform,
  });

  app.get('/health', async () => ({ ok: true }));
  app.get('/openapi.json', { schema: { hide: true } }, async () => app.swagger());

  app.get('/stats', async () => q.stats());
  app.get('/sources', async () => q.sources());

  app.get(
    '/search',
    {
      schema: {
        querystring: z.object({
          q: z.string().min(1),
          limit: z.coerce.number().int().min(1).max(50).default(10),
          sourceId: z.string().optional(),
        }),
      },
    },
    async (req) => q.search(req.query.q, req.query.limit, req.query.sourceId),
  );

  app.get(
    '/nodes',
    {
      schema: {
        querystring: z.object({
          q: z.string().optional(),
          kind: Kind.optional(),
          limit: z.coerce.number().int().min(1).max(500).default(50),
          offset: z.coerce.number().int().min(0).default(0),
        }),
      },
    },
    async (req) =>
      req.query.q
        ? q.findNodes(req.query.q, req.query.kind, req.query.limit)
        : q.listNodes(req.query.kind, req.query.limit, req.query.offset),
  );

  app.get(
    '/nodes/:id',
    {
      schema: {
        params: z.object({ id: z.string() }),
        querystring: z.object({ kind: Kind.optional() }),
      },
    },
    async (req, reply) => {
      const n = await q.node(req.params.id, req.query.kind);
      return n ?? reply.code(404).send({ error: 'nó não encontrado' });
    },
  );

  app.get(
    '/snippets/:id',
    { schema: { params: z.object({ id: z.string().uuid() }) } },
    async (req, reply) => {
      const s = await q.snippet(req.params.id);
      return s ?? reply.code(404).send({ error: 'Trecho não encontrado' });
    },
  );

  app.get('/concepts/map', async () => q.conceptMap());

  if (actions.scan) {
    const scan = actions.scan;
    app.post(
      '/scan',
      { schema: { body: z.object({ source: z.string().optional() }).default({}) } },
      async (req) => ({ queued: await scan(req.body.source) }),
    );
  }
  if (actions.research) {
    const research = actions.research;
    app.post('/research', async () => ({ queued: await research() }));
  }

  const learning = opts.learning;
  if (learning) {
    const Lang = z.string().default('pt-BR');
    app.get('/trails', async () => learning.trails());
    app.post(
      '/requests',
      { schema: { body: z.object({ text: z.string().min(3), language: Lang }) } },
      async (req, reply) =>
        reply.code(202).send(await learning.request(req.body.text, req.body.language)),
    );
    app.post(
      '/trails/welcome',
      { schema: { body: z.object({ language: Lang }).default({ language: 'pt-BR' }) } },
      async (req) => learning.welcome(req.body.language),
    );
    app.get(
      '/trails/:id',
      { schema: { params: z.object({ id: z.string().uuid() }) } },
      async (req, reply) =>
        (await learning.trail(req.params.id)) ??
        reply.code(404).send({ error: 'Trilha não encontrada' }),
    );
    app.patch(
      '/trails/:id',
      {
        schema: {
          params: z.object({ id: z.string().uuid() }),
          body: z.object({
            remove: z.array(z.string().uuid()).optional(),
            addConcepts: z.array(z.string().uuid()).optional(),
          }),
        },
      },
      async (req) => learning.edit(req.params.id, req.body),
    );
    app.post(
      '/trails/:id/generate',
      { schema: { params: z.object({ id: z.string().uuid() }) } },
      async (req, reply) =>
        (await learning.generate(req.params.id)) ??
        reply.code(404).send({ error: 'Trilha não encontrada' }),
    );
    app.get(
      '/chapters/:id',
      {
        schema: {
          params: z.object({ id: z.string().uuid() }),
          querystring: z.object({ seen: z.coerce.boolean().default(false) }),
        },
      },
      async (req, reply) =>
        (await learning.chapter(req.params.id, { markSeen: req.query.seen })) ??
        reply.code(404).send({ error: 'Capítulo não encontrado' }),
    );
    app.post(
      '/chapters/:id/usage',
      {
        schema: {
          params: z.object({ id: z.string().uuid() }),
          body: z.object({
            videoId: z.string().uuid(),
            events: z
              .array(z.object({ scene: z.number().int().min(0), kind: z.enum(USAGE_KINDS) }))
              .min(1)
              .max(100),
          }),
        },
      },
      async (req, reply) =>
        (await learning.usage(req.params.id, req.body))
          ? reply.code(204).send()
          : reply.code(404).send({ error: 'vídeo não é deste Capítulo' }),
    );
    app.post(
      '/chapters/:id/questions',
      {
        schema: {
          params: z.object({ id: z.string().uuid() }),
          body: z.object({
            question: z.string().trim().min(1).max(1000),
            section: z.string().nullable().optional(),
          }),
        },
      },
      async (req) => learning.ask(req.params.id, req.body),
    );
    app.post(
      '/chapters/:id/feedback',
      {
        schema: {
          params: z.object({ id: z.string().uuid() }),
          body: z.object({
            kind: z.enum(['understood', 'confused']),
            note: z.string().optional(),
            trailId: z.string().uuid().optional(),
          }),
        },
      },
      async (req) => learning.feedback(req.params.id, req.body),
    );
  }

  if (opts.webDir) {
    const dir = opts.webDir;
    const TYPES: Record<string, string> = {
      '.js': 'text/javascript',
      '.css': 'text/css',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.woff2': 'font/woff2',
    };
    app.get('/', { schema: { hide: true } }, async (_req, reply) =>
      reply.type('text/html').send(createReadStream(join(dir, 'index.html'))),
    );
    app.get('/assets/*', { schema: { hide: true } }, async (req, reply) => {
      const name = (req.params as { '*': string })['*'];
      const file = join(dir, 'assets', name);
      if (!name || name.includes('..') || !existsSync(file))
        return reply.code(404).send({ error: 'não encontrado' });
      return reply
        .type(TYPES[extname(file)] ?? 'application/octet-stream')
        .header('cache-control', 'public, max-age=31536000, immutable')
        .send(createReadStream(file));
    });
  }

  // Vídeos e áudios (armazenamento local ou S3), com suporte a Range para o player.
  if (opts.storage) {
    const storage = opts.storage;
    app.get('/media/*', { schema: { hide: true } }, async (req, reply) => {
      const key = (req.params as { '*': string })['*'];
      if (!key || key.includes('..') || !(await storage.exists(key)))
        return reply.code(404).send({ error: 'não encontrado' });
      const file = await storage.getFile(key);
      const size = (await stat(file)).size;
      const type = key.endsWith('.mp3')
        ? 'audio/mpeg'
        : key.endsWith('.mp4')
          ? 'video/mp4'
          : 'application/octet-stream';
      reply.header('accept-ranges', 'bytes').header('content-type', type);
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
      if (!range) return reply.header('content-length', size).send(createReadStream(file));
      const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (start >= size || start > end)
        return reply.code(416).header('content-range', `bytes */${size}`).send();
      return reply
        .code(206)
        .header('content-range', `bytes ${start}-${end}/${size}`)
        .header('content-length', end - start + 1)
        .send(createReadStream(file, { start, end }));
    });
  }

  // MCP por Streamable HTTP, sem sessão: um servidor por requisição.
  app.all('/mcp', async (req, reply) => {
    const server = createMcpServer(q, actions, learning);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    reply.raw.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    reply.hijack();
    await transport.handleRequest(req.raw, reply.raw, req.body);
  });

  return app;
};
