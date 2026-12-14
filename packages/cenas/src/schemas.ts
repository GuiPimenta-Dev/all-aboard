import { z } from 'zod';

/**
 * Biblioteca de cenas (ADR 0010, decisão 75): cada tipo de Cena tem um esquema Zod dos dados.
 * A LLM só escolhe o tipo e preenche o esquema; tudo é validado antes do render.
 */
const short = (max: number) => z.string().min(1).max(max);

/**
 * Ilustrações da Biblioteca (estilo motion design leve). A LLM escolhe pelo nome;
 * o desenho e as cores vêm da Identidade visual.
 */
export const ICONS = [
  'service',
  'gateway',
  'provider',
  'database',
  'queue',
  'person',
  'team',
  'app',
  'external',
  'key',
  'badge',
  'message',
  'response',
  'coin',
  'document',
  'check',
  'warning',
  'idea',
  'calendar',
  'lock',
  'chart',
] as const;
export const Icon = z.enum(ICONS);
export type IconName = z.infer<typeof Icon>;

/** Um ponto de lista: texto curto, com ilustração opcional. */
const Point = z.union([short(120), z.object({ text: short(120), icon: Icon.optional() })]);

/** Componente da arquitetura: serviço, gateway, provedor externo, banco, fila, pessoa ou app. */
const SystemNode = z.object({
  id: short(24),
  label: short(28),
  role: short(40).optional(),
  kind: z.enum([
    'service',
    'gateway',
    'provider',
    'database',
    'queue',
    'person',
    'app',
    'external',
  ]),
});

export const SceneData = {
  title: z.object({
    kicker: short(60).optional(),
    title: short(80),
    subtitle: short(140).optional(),
    icons: z.array(Icon).max(3).default([]),
  }),
  definition: z.object({
    term: short(60),
    aliases: z.array(short(40)).max(5).default([]),
    definition: short(260),
    icon: Icon.optional(),
  }),
  slide: z.object({ heading: short(80), points: z.array(Point).min(1).max(5) }),
  flow: z.object({
    heading: short(80),
    steps: z
      .array(z.object({ label: short(40), detail: short(90).optional(), icon: Icon.optional() }))
      .min(2)
      .max(6),
  }),
  table: z.object({
    heading: short(80),
    columns: z.array(short(30)).min(2).max(4),
    rows: z
      .array(z.array(short(60)))
      .min(1)
      .max(6),
  }),
  timeline: z.object({
    heading: short(80),
    events: z
      .array(z.object({ when: short(30), label: short(80), icon: Icon.optional() }))
      .min(2)
      .max(6),
  }),
  comparison: z.object({
    heading: short(80),
    left: z.object({ title: short(40), points: z.array(short(100)).min(1).max(4) }),
    right: z.object({ title: short(40), points: z.array(short(100)).min(1).max(4) }),
  }),
  checkpoint: z.object({ question: short(120), hint: short(140).optional() }),
  system: z
    .object({
      heading: short(80).optional(),
      nodes: z.array(SystemNode).min(2).max(7),
      links: z
        .array(z.object({ from: short(24), to: short(24) }))
        .max(10)
        .default([]),
      steps: z
        .array(
          z.object({
            from: short(24),
            to: short(24),
            carry: z.enum(['request', 'credential', 'response', 'data', 'money', 'key']),
            label: short(40),
          }),
        )
        .max(6)
        .default([]),
    })
    .superRefine((d, ctx) => {
      const ids = new Set(d.nodes.map((n) => n.id));
      if (ids.size !== d.nodes.length)
        ctx.addIssue({ code: 'custom', message: 'ids de nós repetidos' });
      for (const [k, list] of [
        ['links', d.links],
        ['steps', d.steps],
      ] as const)
        list.forEach((l, i) => {
          for (const end of [l.from, l.to] as const)
            if (!ids.has(end))
              ctx.addIssue({ code: 'custom', path: [k, i], message: `nó desconhecido: ${end}` });
        });
    }),
  demo: z.object({
    heading: short(80),
    /** Gravação de tela de um Tour liberado (ADR 0016): URL servida pelo Armazenamento. */
    clip: z.string().min(1).max(500).nullable().default(null),
    url: short(120).optional(),
    callouts: z
      .array(
        z.object({
          atSec: z.number().min(0).max(600),
          x: z.number().min(0).max(1),
          y: z.number().min(0).max(1),
          text: short(60),
        }),
      )
      .max(4)
      .default([]),
  }),
} as const;

export type SceneType = keyof typeof SceneData;
export const SCENE_TYPES = Object.keys(SceneData) as SceneType[];

export type SceneDataOf<T extends SceneType> = z.infer<(typeof SceneData)[T]>;

/** Uma Cena pronta para render: tipo, dados validados e duração. */
export type SceneProps = { [T in SceneType]: { type: T; data: SceneDataOf<T> } }[SceneType];

export const parseSceneData = (
  type: string,
  data: unknown,
): { ok: true; scene: SceneProps } | { ok: false; error: string } => {
  if (!(type in SceneData)) return { ok: false, error: `tipo de Cena desconhecido: ${type}` };
  const r = SceneData[type as SceneType].safeParse(data);
  return r.success
    ? { ok: true, scene: { type, data: r.data } as SceneProps }
    : {
        ok: false,
        error: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      };
};

/** Identidade visual da Organização (decisão 36), aplicada como tema. */
export const Theme = z.object({
  organization: z.string(),
  primary: z.string().default('#22304A'),
  accent: z.string().default('#FF7A59'),
  background: z.string().default('#F5EFE6'),
  surface: z.string().default('#FFFFFF'),
  text: z.string().default('#22304A'),
  muted: z.string().default('#5B6475'),
  fontFamily: z.string().default('Inter, "Helvetica Neue", Arial, sans-serif'),
  monoFamily: z.string().default('"JetBrains Mono", "Fira Code", Menlo, monospace'),
  logoUrl: z.string().nullable().default(null),
});
export type Theme = z.infer<typeof Theme>;

export const VIDEO = { width: 1920, height: 1080, fps: 30 } as const;

/** Props da composição "Scene" do Remotion. */
export interface SceneCompositionProps extends Record<string, unknown> {
  scene: SceneProps;
  theme: Theme;
  /** URL ou caminho (file://, http://) do áudio da narração. */
  audioSrc: string | null;
  durationInFrames: number;
  /** Rótulo da seção, no canto (ex.: "Por que importa"). */
  section: string | null;
}
