import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type {
  EmbeddingPort,
  GraphRepository,
  LearningRepository,
  Organization,
  SourceKind,
} from '@onboarded/domain';
import {
  createConnectors,
  runResearcher,
  embedPendingSnippets,
  mergeConcepts,
  type Deps,
} from '@onboarded/fontes';
import {
  createDb,
  DrizzleGraphRepository,
  DrizzleLearningRepository,
  runMigrations,
} from '@onboarded/grafo';
import type { PipelineDeps } from '@onboarded/pipeline';
import {
  ClaudeCodeLlm,
  HashEmbeddings,
  LocalEmbeddings,
  extractConceptsTask,
  linkPrerequisitesTask,
  mergeConceptsTask,
  planTrailTask,
  researchTask,
  reviewDidacticsTask,
  reviewFidelityTask,
  reviewFreshnessTask,
  reviewSensitivityTask,
  triageChangeTask,
  writeScriptTask,
} from '@onboarded/llm';
import {
  createLogger,
  loadConfig,
  loadEnv,
  sourceDisplayName,
  type Config,
  type Env,
} from '@onboarded/shared';

export interface Container {
  env: Env;
  config: Config;
  deps: Deps;
  pipeline: PipelineDeps;
  repo: GraphRepository;
  learning: LearningRepository;
  embeddings: EmbeddingPort;
  close(): Promise<void>;
}

/** Raiz de composição: liga cada porta ao seu adaptador (ADR 0015). */
export const createContainer = async (
  opts: { name: string; migrate?: boolean } = { name: 'onboarded' },
): Promise<Container> => {
  const env = loadEnv();
  const config = await loadConfig(resolve(env.ONBOARDED_CONFIG));
  const logger = createLogger(opts.name, env.LOG_LEVEL);
  mkdirSync(env.DATA_DIR, { recursive: true });

  if (opts.migrate) await runMigrations(env.DATABASE_URL);
  const { db, close } = createDb(env.DATABASE_URL);
  const repo = new DrizzleGraphRepository(db);

  const embeddings: EmbeddingPort =
    env.EMBEDDING_PROVIDER === 'hash'
      ? new HashEmbeddings()
      : new LocalEmbeddings(env.EMBEDDING_MODEL, join(env.DATA_DIR, 'models'));

  // Pasta vazia para o `claude -p` não ler arquivos do projeto.
  const llmCwd = join(env.DATA_DIR, 'llm');
  mkdirSync(llmCwd, { recursive: true });
  const llm = new ClaudeCodeLlm({
    bin: env.CLAUDE_BIN,
    models: { strong: env.CLAUDE_MODEL_STRONG, fast: env.CLAUDE_MODEL_FAST },
    timeoutMs: env.CLAUDE_TIMEOUT_MS,
    logger,
    cwd: llmCwd,
  });

  const organization: Organization = {
    name: config.organization.name,
    website: config.organization.website ?? null,
    myTeam: config.organization.myTeam ?? null,
  };

  const deps: Deps = {
    repo,
    connectors: createConnectors({ env, config, logger }),
    llm,
    embeddings,
    tasks: {
      extractConcepts: extractConceptsTask,
      mergeConcepts: mergeConceptsTask,
      linkPrerequisites: linkPrerequisitesTask,
      research: researchTask,
    },
    organization,
    logger,
  };

  const learning = new DrizzleLearningRepository(db);
  const pipeline: PipelineDeps = {
    graph: repo,
    learning,
    llm,
    embeddings,
    organization,
    logger,
    tasks: {
      planTrail: planTrailTask,
      writeScript: writeScriptTask,
      reviewFidelity: reviewFidelityTask,
      reviewFreshness: reviewFreshnessTask,
      reviewDidactics: reviewDidacticsTask,
      reviewSensitivity: reviewSensitivityTask,
      triageChange: triageChangeTask,
    },
    // Assunto sem Fonte num Pedido: o Pesquisador tenta na hora (decisão 30).
    research: async (topics) => {
      const r = await runResearcher(deps, { topics });
      if (!r.ok) logger.warn('Pesquisador não achou nada', { error: r.error.message });
      await embedPendingSnippets(deps);
      await mergeConcepts(deps);
    },
  };

  return { env, config, deps, pipeline, repo, learning, embeddings, close };
};

/** Grava no banco as Fontes declaradas no onboarded.yaml (ADR 0007: só entra o que você escolhe). */
export const syncSources = async (c: Container) => {
  const out = [];
  for (const s of c.config.sources) {
    const { kind, name: _name, ...config } = s;
    out.push(
      await c.repo.upsertSource({ kind: kind as SourceKind, name: sourceDisplayName(s), config }),
    );
  }
  return out;
};
