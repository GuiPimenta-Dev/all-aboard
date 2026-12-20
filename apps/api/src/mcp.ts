import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { NODE_KINDS, type NodeKind } from '@onboarded/domain';
import type { GraphQueries } from './queries.js';
import type { LearningApi } from './learning.js';

export interface McpActions {
  scan?: (source?: string) => Promise<string>;
  research?: () => Promise<string>;
}

const json = (value: unknown) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
});
const Kind = z.enum(NODE_KINDS as [NodeKind, ...NodeKind[]]);

/** Servidor MCP para inspecionar o Grafo de contexto a partir do editor (decisões 12 e 34). */
export const createMcpServer = (
  q: GraphQueries,
  actions: McpActions = {},
  learning?: LearningApi,
): McpServer => {
  const server = new McpServer(
    { name: 'onboarded', version: '0.1.0' },
    {
      instructions:
        'Grafo de contexto da empresa (Onboarded). Use search para achar Trechos (código, docs, tickets, PRs, páginas públicas) e get_node para ver um nó com suas ligações e as provas. concept_map lista os Conceitos do domínio em ordem de pré-requisito. Cite sempre o locator e a url dos Trechos.',
    },
  );

  server.registerTool(
    'graph_stats',
    {
      title: 'Números do grafo',
      description: 'Quantos nós, ligações e Trechos existem, por tipo.',
      inputSchema: {},
    },
    async () => json(await q.stats()),
  );

  server.registerTool(
    'list_sources',
    { title: 'Fontes', description: 'Fontes conectadas e quando foram varridas.', inputSchema: {} },
    async () => json(await q.sources()),
  );

  server.registerTool(
    'search',
    {
      title: 'Buscar Trechos',
      description:
        'Busca híbrida (semântica e por palavras) nos Trechos de todas as Fontes. Devolve o texto, o local exato e o nó dono.',
      inputSchema: {
        query: z.string().min(1),
        limit: z.number().int().min(1).max(50).default(10),
        sourceId: z.string().optional(),
      },
    },
    async ({ query, limit, sourceId }) => json(await q.search(query, limit, sourceId)),
  );

  server.registerTool(
    'find_nodes',
    {
      title: 'Achar nós pelo nome',
      description:
        'Procura nós (Conceito, Time, Módulo, PR, Ticket, Documento, Página pública) pelo nome ou sinônimo.',
      inputSchema: {
        query: z.string().min(1),
        kind: Kind.optional(),
        limit: z.number().int().min(1).max(100).default(20),
      },
    },
    async ({ query, kind, limit }) => json(await q.findNodes(query, kind, limit)),
  );

  server.registerTool(
    'list_nodes',
    {
      title: 'Listar nós',
      description: 'Lista nós de um tipo, em ordem alfabética.',
      inputSchema: {
        kind: Kind.optional(),
        limit: z.number().int().min(1).max(500).default(50),
        offset: z.number().int().min(0).default(0),
      },
    },
    async ({ kind, limit, offset }) => json(await q.listNodes(kind, limit, offset)),
  );

  server.registerTool(
    'get_node',
    {
      title: 'Ver um nó',
      description:
        'Um nó com todas as ligações de entrada e saída e o Trecho que prova cada uma. Aceita id, chave (com kind) ou nome.',
      inputSchema: { idOrKey: z.string().min(1), kind: Kind.optional() },
    },
    async ({ idOrKey, kind }) =>
      json((await q.node(idOrKey, kind)) ?? { error: 'nó não encontrado' }),
  );

  server.registerTool(
    'get_snippet',
    {
      title: 'Ver um Trecho',
      description: 'Texto completo de um Trecho, com versão e link.',
      inputSchema: { id: z.string().uuid() },
    },
    async ({ id }) => json((await q.snippet(id)) ?? { error: 'Trecho não encontrado' }),
  );

  server.registerTool(
    'concept_map',
    {
      title: 'Mapa de Conceitos',
      description:
        'Todos os Conceitos do domínio em ordem de pré-requisito, com definição, origem (interna ou pública) e quantas provas têm.',
      inputSchema: {},
    },
    async () => json(await q.conceptMap()),
  );

  if (actions.scan) {
    const scan = actions.scan;
    server.registerTool(
      'trigger_scan',
      {
        title: 'Varrer Fontes',
        description: 'Pede ao worker uma varredura (todas as Fontes ou uma pelo nome).',
        inputSchema: { source: z.string().optional() },
      },
      async ({ source }) => json({ queued: await scan(source) }),
    );
  }
  if (actions.research) {
    const research = actions.research;
    server.registerTool(
      'trigger_research',
      {
        title: 'Rodar o Pesquisador',
        description: 'Pede ao worker uma rodada do Pesquisador na web pública.',
        inputSchema: {},
      },
      async () => json({ queued: await research() }),
    );
  }
  if (learning) {
    server.registerTool(
      'request_trail',
      {
        title: 'Fazer um Pedido',
        description:
          'Escreve o que você quer aprender; o Onboarded monta uma Trilha de Capítulos (rascunho). Acompanhe com get_trail e gere com generate_trail.',
        inputSchema: { text: z.string().min(3), language: z.string().default('pt-BR') },
      },
      async ({ text, language }) => json(await learning.request(text, language)),
    );
    server.registerTool(
      'list_trails',
      { title: 'Trilhas', description: 'Trilhas montadas, com status.', inputSchema: {} },
      async () => json(await learning.trails()),
    );
    server.registerTool(
      'get_trail',
      {
        title: 'Ver uma Trilha',
        description: 'Capítulos da Trilha em ordem, estado de cada um e lacunas declaradas.',
        inputSchema: { id: z.string().uuid() },
      },
      async ({ id }) => json((await learning.trail(id)) ?? { error: 'Trilha não encontrada' }),
    );
    server.registerTool(
      'generate_trail',
      {
        title: 'Gerar a Trilha',
        description:
          'Gera todos os Capítulos que faltam (Roteiro + Revisores). Leva alguns minutos.',
        inputSchema: { id: z.string().uuid() },
      },
      async ({ id }) => json((await learning.generate(id)) ?? { error: 'Trilha não encontrada' }),
    );
    server.registerTool(
      'read_chapter',
      {
        title: 'Ler um Capítulo',
        description: 'O Capítulo em Markdown, com notas que levam a cada Trecho citado.',
        inputSchema: { id: z.string().uuid() },
      },
      async ({ id }) => {
        const ch = await learning.chapter(id, { markSeen: true });
        return ch?.markdown
          ? { content: [{ type: 'text' as const, text: ch.markdown }] }
          : json(ch ?? { error: 'Capítulo não encontrado' });
      },
    );
    server.registerTool(
      'ask_chapter',
      {
        title: 'Perguntar sobre um Capítulo',
        description:
          'Resposta curta a uma Dúvida sobre o Capítulo, só com Trechos citados e conferida pelo Revisor de fidelidade. tooBig = vale virar Pedido.',
        inputSchema: { id: z.string().uuid(), question: z.string().min(1) },
      },
      async ({ id, question }) => json(await learning.ask(id, { question })),
    );
  }
  return server;
};
