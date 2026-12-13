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
import { NODE_KINDS, type NodeKind } from '@onboarded/domain';
import { createMcpServer, type McpActions } from './mcp.js';
import type { GraphQueries } from './queries.js';

const Kind = z.enum(NODE_KINDS as [NodeKind, ...NodeKind[]]);

/** API Fastify (decisão 63) com rotas definidas por esquemas Zod, OpenAPI gerado deles (decisão 74) e o MCP em /mcp. */
export const buildServer = async (
  q: GraphQueries,
  actions: McpActions = {},
  opts: { logger?: boolean } = {},
): Promise<FastifyInstance> => {
  const app = Fastify({ logger: opts.logger ?? true }).withTypeProvider<ZodTypeProvider>();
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

  // MCP por Streamable HTTP, sem sessão: um servidor por requisição.
  app.all('/mcp', async (req, reply) => {
    const server = createMcpServer(q, actions);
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
