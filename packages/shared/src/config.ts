import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { z } from 'zod';

/**
 * onboarded.yaml: a Organização desta Instalação e as Fontes que entram (ADR 0007/0018).
 * Segredos nunca ficam aqui, só no .env (decisão 79).
 */
const Github = z.object({
  kind: z.literal('github'),
  repo: z.string().regex(/^[^/]+\/[^/]+$/),
  branch: z.string().optional(),
  host: z.string().default('github.com'),
});
const Gitlab = z.object({
  kind: z.literal('gitlab'),
  project: z.string(),
  branch: z.string().optional(),
  host: z.string().default('gitlab.com'),
});
const Azure = z.object({
  kind: z.literal('azure_devops'),
  organization: z.string(),
  project: z.string(),
  repo: z.string().optional(),
  branch: z.string().optional(),
  boards: z.boolean().default(true),
});
const Jira = z.object({
  kind: z.literal('jira'),
  site: z.string(),
  project: z.string(),
  jql: z.string().optional(),
});
const Linear = z.object({ kind: z.literal('linear'), team: z.string() });
const Confluence = z.object({ kind: z.literal('confluence'), site: z.string(), space: z.string() });

export const SourceConfigSchema = z.discriminatedUnion('kind', [
  Github,
  Gitlab,
  Azure,
  Jira,
  Linear,
  Confluence,
]);
export type SourceConfig = z.infer<typeof SourceConfigSchema>;

export const ConfigSchema = z.object({
  organization: z.object({
    name: z.string(),
    website: z.string().url().optional(),
    myTeam: z.string().optional(),
  }),
  sources: z.array(SourceConfigSchema.and(z.object({ name: z.string().optional() }))).default([]),
  schedule: z
    .object({
      /** Varredura agendada (decisão 20). Cron. */
      scan: z.string().default('0 * * * *'),
      /** Pesquisador toda semana. */
      research: z.string().default('0 6 * * 1'),
    })
    .prefault({}),
  /** Vídeo (M3). Sem ELEVENLABS_API_KEY o vídeo sai sem voz. */
  media: z
    .object({
      video: z.boolean().default(true),
      storage: z.enum(['local', 's3']).default('local'),
    })
    .prefault({}),
  /** Identidade visual (decisão 36). O que faltar vem de `pnpm cli brand` (lido do site) ou do padrão. */
  brand: z
    .object({
      primary: z.string().optional(),
      accent: z.string().optional(),
      background: z.string().optional(),
      surface: z.string().optional(),
      text: z.string().optional(),
      muted: z.string().optional(),
      fontFamily: z.string().optional(),
      logoUrl: z.string().optional(),
      /** Voz da ElevenLabs por idioma (decisão 48). "default" vale para os outros. */
      voices: z.record(z.string(), z.string()).default({}),
    })
    .prefault({}),
  ingest: z
    .object({
      maxFileBytes: z.number().default(200_000),
      maxPullRequests: z.number().default(300),
      maxTickets: z.number().default(1000),
      include: z.array(z.string()).default([]),
      exclude: z.array(z.string()).default([]),
    })
    .prefault({}),
});

export type Config = z.infer<typeof ConfigSchema>;

export const parseConfig = (text: string): Config => ConfigSchema.parse(parse(text));

export const loadConfig = async (path: string): Promise<Config> =>
  parseConfig(await readFile(path, 'utf8'));

export const sourceDisplayName = (s: SourceConfig & { name?: string }): string => {
  if (s.name) return s.name;
  switch (s.kind) {
    case 'github':
      return s.repo;
    case 'gitlab':
      return s.project;
    case 'azure_devops':
      return `${s.organization}/${s.project}${s.repo ? `/${s.repo}` : ''}`;
    case 'jira':
      return `jira:${s.project}`;
    case 'linear':
      return `linear:${s.team}`;
    case 'confluence':
      return `confluence:${s.space}`;
  }
};
