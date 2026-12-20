import { existsSync, mkdirSync, readFileSync } from 'node:fs';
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
  DrizzleVideoRepository,
  runMigrations,
} from '@onboarded/grafo';
import { SCENES_VERSION, sceneCatalog, validateScene } from '@onboarded/cenas';
import type { PipelineDeps, VideoDeps } from '@onboarded/pipeline';
import { LocalStorage, S3Storage } from './storage.js';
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
  answerQuestionTask,
  writeScriptTask,
  planScenesTask,
  ElevenLabsNarration,
} from '@onboarded/llm';
import type { RenderPort, StoragePort } from '@onboarded/domain';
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
  video: VideoDeps | null;
  /** Por que o vídeo está desligado (null quando está ligado). */
  videoOff: string | null;
  storage: StoragePort;
  repo: GraphRepository;
  learning: LearningRepository;
  embeddings: EmbeddingPort;
  close(): Promise<void>;
}

/** Raiz de composição: liga cada porta ao seu adaptador (ADR 0015). */
/** Voz padrão da ElevenLabs (multilíngue) quando o onboarded.yaml não escolhe uma. */
const DEFAULT_VOICE = '21m00Tcm4TlvDq8ikWAM';

export const createContainer = async (
  opts: { name: string; migrate?: boolean; videoInline?: boolean } = { name: 'onboarded' },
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
      answerQuestion: answerQuestionTask,
    },
    // Assunto sem Fonte num Pedido: o Pesquisador tenta na hora (decisão 30).
    research: async (topics) => {
      const r = await runResearcher(deps, { topics });
      if (!r.ok) logger.warn('Pesquisador não achou nada', { error: r.error.message });
      await embedPendingSnippets(deps);
      await mergeConcepts(deps);
    },
  };

  // ---------------------------------------------------------------- vídeo (M3)
  const workDir = join(env.DATA_DIR, 'render');
  mkdirSync(workDir, { recursive: true });
  const storage: StoragePort =
    config.media.storage === 's3' && env.S3_BUCKET
      ? new S3Storage(env.S3_BUCKET, join(env.DATA_DIR, 'cache'), {
          endpoint: env.S3_ENDPOINT,
          region: env.S3_REGION,
          accessKeyId: env.S3_ACCESS_KEY_ID,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY,
          publicBase: env.MEDIA_PUBLIC_BASE,
        })
      : new LocalStorage(join(env.DATA_DIR, 'media'), env.MEDIA_PUBLIC_BASE);

  // O Remotion só é carregado quando alguém renderiza (a API e o MCP não precisam dele).
  let renderer: Promise<RenderPort> | null = null;
  const loadRenderer = () =>
    (renderer ??= import('@onboarded/cenas/render').then(
      (m) => new m.RemotionRender({ workDir, browserExecutable: env.CHROME_EXECUTABLE ?? null }),
    ));
  const render: RenderPort = {
    renderScene: async (i) => (await loadRenderer()).renderScene(i),
    concat: async (p) => (await loadRenderer()).concat(p),
  };

  const brandFile = join(env.DATA_DIR, 'brand.json');
  // Vídeo sempre narrado com ElevenLabs: sem a chave, não há vídeo (nem mudo).
  const videoOff = !config.media.video
    ? 'vídeo desligado no onboarded.yaml (media.video: false)'
    : !env.ELEVENLABS_API_KEY
      ? 'vídeo desligado: falta ELEVENLABS_API_KEY no .env (os vídeos são sempre narrados com ElevenLabs)'
      : null;
  if (videoOff && config.media.video) logger.warn(videoOff);
  const video: VideoDeps | null = !videoOff
    ? {
        videos: new DrizzleVideoRepository(db),
        narration: new ElevenLabsNarration(env.ELEVENLABS_API_KEY!, env.ELEVENLABS_MODEL),
        render,
        storage,
        planScenes: planScenesTask,
        library: { catalog: sceneCatalog(), validate: validateScene, version: SCENES_VERSION },
        workDir,
        brand: async (language) => {
          // onboarded.yaml vence o que foi lido do site (brand.json), que vence o padrão.
          const fromSite = existsSync(brandFile)
            ? (JSON.parse(readFileSync(brandFile, 'utf8')) as Record<string, unknown>)
            : {};
          const { voices, ...fromConfig } = config.brand;
          const theme = {
            organization: organization.name,
            ...fromSite,
            ...Object.fromEntries(Object.entries(fromConfig).filter(([, v]) => v)),
          };
          const voiceId =
            voices[language] ?? voices[language.slice(0, 2)] ?? voices.default ?? DEFAULT_VOICE;
          return { theme, voiceId };
        },
      }
    : null;
  if (video) pipeline.video = { deps: video, inline: opts.videoInline ?? false };

  return {
    env,
    config,
    deps,
    pipeline,
    video,
    videoOff,
    storage,
    repo,
    learning,
    embeddings,
    close,
  };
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
