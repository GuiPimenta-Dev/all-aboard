import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createContainer } from '@onboarded/container';
import { createMcpServer } from './mcp.js';
import { GraphQueries } from './queries.js';

/** MCP por stdio, para `claude mcp add onboarded -- pnpm --silent --dir <repo> mcp`. Só leitura. */
process.env.LOG_LEVEL = 'silent'; // stdout é do protocolo MCP
const c = await createContainer({ name: 'mcp' });
const server = createMcpServer(new GraphQueries(c.repo, c.embeddings));
await server.connect(new StdioServerTransport());
