import { resolve } from 'node:path';
import { z } from 'zod';

// O pnpm roda cada script na pasta do pacote; INIT_CWD é de onde você chamou. Caminhos relativos partem dali.
const fromCaller = (p: string) => resolve(process.env.INIT_CWD ?? process.cwd(), p);

const EnvSchema = z.object({
  DATABASE_URL: z.string().default('postgres://onboarded:onboarded@localhost:5432/onboarded'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  API_PORT: z.coerce.number().default(3000),
  ONBOARDED_CONFIG: z.string().default('./onboarded.yaml').transform(fromCaller),
  DATA_DIR: z.string().default('./.data').transform(fromCaller),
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

  ELEVENLABS_API_KEY: z.string().optional(),
  ELEVENLABS_MODEL: z.string().default('eleven_multilingual_v2'),
  /** Chrome/Chromium para o Remotion; sem ele, o Remotion baixa o chrome-headless-shell. */
  CHROME_EXECUTABLE: z.string().optional(),
  /** Onde a API serve os vídeos (/media). */
  MEDIA_PUBLIC_BASE: z.string().default('http://127.0.0.1:3000'),
  S3_BUCKET: z.string().optional(),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),

  EMBEDDING_MODEL: z.string().default('Xenova/multilingual-e5-small'),
  /** "local" usa transformers.js; "hash" é determinístico, só para testes. */
  EMBEDDING_PROVIDER: z.enum(['local', 'hash']).default('local'),
});

export type Env = z.infer<typeof EnvSchema>;

const blankToUndefined = (src: NodeJS.ProcessEnv): Record<string, string | undefined> =>
  Object.fromEntries(Object.entries(src).map(([k, v]) => [k, v === '' ? undefined : v]));

export const loadEnv = (src: NodeJS.ProcessEnv = process.env): Env =>
  EnvSchema.parse(blankToUndefined(src));
