import { z } from 'zod';

const EnvSchema = z.object({
  DATABASE_URL: z.string().default('postgres://onboarded:onboarded@localhost:5432/onboarded'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  API_PORT: z.coerce.number().default(3000),
  ONBOARDED_CONFIG: z.string().default('./onboarded.yaml'),
  DATA_DIR: z.string().default('./.data'),
  LOG_LEVEL: z.string().default('info'),

  GITHUB_TOKEN: z.string().optional(),
  GITLAB_TOKEN: z.string().optional(),
  AZURE_DEVOPS_TOKEN: z.string().optional(),
  JIRA_EMAIL: z.string().optional(),
  JIRA_TOKEN: z.string().optional(),
  CONFLUENCE_EMAIL: z.string().optional(),
  CONFLUENCE_TOKEN: z.string().optional(),
  LINEAR_TOKEN: z.string().optional(),

  CLAUDE_BIN: z.string().default('claude'),
  CLAUDE_MODEL_STRONG: z.string().default('opus'),
  CLAUDE_MODEL_FAST: z.string().default('haiku'),
  CLAUDE_TIMEOUT_MS: z.coerce.number().default(600_000),

  EMBEDDING_MODEL: z.string().default('Xenova/multilingual-e5-small'),
  /** "local" usa transformers.js; "hash" é determinístico, só para testes. */
  EMBEDDING_PROVIDER: z.enum(['local', 'hash']).default('local'),
});

export type Env = z.infer<typeof EnvSchema>;

const blankToUndefined = (src: NodeJS.ProcessEnv): Record<string, string | undefined> =>
  Object.fromEntries(Object.entries(src).map(([k, v]) => [k, v === '' ? undefined : v]));

export const loadEnv = (src: NodeJS.ProcessEnv = process.env): Env =>
  EnvSchema.parse(blankToUndefined(src));
