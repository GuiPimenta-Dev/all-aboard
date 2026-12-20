/**
 * Vídeo (M3, Grill 7): o Roteiro vira Cenas da Biblioteca, cada uma com narração e render
 * próprios. Cada Cena sabe quais Trechos usa (decisão 50).
 */

export type VideoStatus = 'pending' | 'scenes' | 'narrating' | 'rendering' | 'ready' | 'failed';

export interface VideoScene {
  /** Posição no vídeo, a partir de 0. */
  index: number;
  /** Seção do Roteiro de onde a Cena saiu. */
  section: string;
  type: string;
  data: Record<string, unknown>;
  /** Texto falado na Cena. */
  narration: string;
  claimIds: string[];
  snippetIds: string[];
  /**
   * Hash do que define o resultado (tipo, dados, narração, tema, voz). Cena com o mesmo hash
   * reaproveita áudio e vídeo já feitos, inclusive de outros Capítulos.
   */
  hash: string;
  audioKey: string | null;
  videoKey: string | null;
  durationMs: number | null;
}

export interface ChapterVideo {
  id: string;
  chapterId: string;
  versionId: string;
  language: string;
  status: VideoStatus;
  statusReason: string | null;
  scenes: VideoScene[];
  videoKey: string | null;
  durationMs: number | null;
  /** Custo estimado (narração em caracteres, LLM em USD informado pelo claude -p). */
  cost: { narrationChars: number; llmUsd: number; renderSeconds: number };
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Uso medido (decisão 42): o que os devs fazem em cada Cena, somado. Nunca guarda quem fez.
 * `reached` conta visitas que chegaram à Cena; a queda de uma Cena para a seguinte é o abandono.
 */
export const USAGE_KINDS = ['reached', 'pause', 'rewind', 'question', 'unsure'] as const;
export type UsageKind = (typeof USAGE_KINDS)[number];
export type SceneUsage = { sceneIndex: number } & Record<UsageKind, number>;

/** Ativo já produzido para um hash de Cena (reaproveitamento entre versões e Capítulos). */
export interface SceneAsset {
  hash: string;
  audioKey: string | null;
  videoKey: string;
  durationMs: number;
}

export interface VideoRepository {
  createVideo(input: {
    chapterId: string;
    versionId: string;
    language: string;
  }): Promise<ChapterVideo>;
  getVideo(id: string): Promise<ChapterVideo | null>;
  /** Vídeo da versão atual do Capítulo, se existir. */
  videoOfVersion(versionId: string): Promise<ChapterVideo | null>;
  latestVideoOfChapter(chapterId: string): Promise<ChapterVideo | null>;
  updateVideo(
    id: string,
    patch: Partial<
      Pick<ChapterVideo, 'status' | 'statusReason' | 'scenes' | 'videoKey' | 'durationMs' | 'cost'>
    >,
  ): Promise<void>;
  findSceneAsset(hash: string): Promise<SceneAsset | null>;
  saveSceneAsset(asset: SceneAsset): Promise<void>;
  /** Soma eventos de uso às Cenas do vídeo (decisão 42). */
  addUsage(videoId: string, events: Array<{ scene: number; kind: UsageKind }>): Promise<void>;
  usageOfVideo(videoId: string): Promise<SceneUsage[]>;
}

export interface NarrationPort {
  /** Sintetiza a fala. Devolve o áudio (mp3) e a duração. */
  synthesize(input: {
    text: string;
    language: string;
    voiceId: string;
  }): Promise<{ audio: Buffer; durationMs: number }>;
}

export interface RenderPort {
  /** Renderiza uma Cena sozinha em mp4 (com o áudio, se houver). */
  renderScene(input: {
    scene: { type: string; data: Record<string, unknown> };
    section: string | null;
    /** O "faz sentido?" da Cena de checagem, no idioma do Capítulo. */
    checkpointLabel: string;
    theme: Record<string, unknown>;
    audioPath: string | null;
    durationMs: number;
  }): Promise<{ path: string }>;
  /** Junta as Cenas num vídeo só. */
  concat(paths: string[]): Promise<{ path: string; durationMs: number }>;
}

export interface StoragePort {
  put(key: string, filePath: string, contentType: string): Promise<void>;
  /** Baixa (ou acha localmente) e devolve um caminho de arquivo. */
  getFile(key: string): Promise<string>;
  /** URL para o navegador ou o player abrir. */
  url(key: string): Promise<string>;
  exists(key: string): Promise<boolean>;
}
