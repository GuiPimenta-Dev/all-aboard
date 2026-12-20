import { z } from 'zod';

/**
 * Biblioteca de cenas (ADR 0010, decisão 75): cada tipo de Cena tem um esquema Zod dos dados.
 * A LLM só escolhe o tipo e preenche o esquema; tudo é validado antes do render.
 */
const short = (max: number) => z.string().min(1).max(max);

/** Biblioteca fechada de ilustrações (ADR 0021); os desenhos estão em scenes/icons.tsx. */
export const ICONS = [
  'server',
  'database',
  'vault',
  'cloud',
  'user',
  'browser',
  'phone',
  'document',
  'queue',
  'chart',
  'gear',
  'lock',
  'key',
  'badge',
  'envelope',
  'bubble',
  'coin',
] as const;
export type IconName = (typeof ICONS)[number];
const Icon = z.enum(ICONS);

const Side = z.object({
  title: short(40),
  points: z.array(short(100)).min(1).max(4),
  icon: Icon.optional(),
});

/**
 * Versão do visual da Biblioteca. Entra no hash das Cenas: suba quando o desenho mudar, para um
 * Capítulo refeito não misturar Cenas de estilos diferentes (decisão 47).
 */
export const SCENES_VERSION = '2';

export const SceneData = {
  title: z.object({
    kicker: short(60).optional(),
    title: short(80),
    subtitle: short(140).optional(),
    icons: z.array(Icon).max(3).default([]).describe('até 3 ilustrações do assunto'),
  }),
  definition: z.object({
    term: short(60),
    aliases: z.array(short(40)).max(5).default([]),
    definition: short(260),
    icon: Icon.optional(),
  }),
  slide: z.object({
    heading: short(80),
    points: z.array(short(120)).min(1).max(5),
    icon: Icon.optional(),
  }),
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
      .array(z.object({ when: short(30), label: short(80) }))
      .min(2)
      .max(6),
  }),
  system: z
    .object({
      heading: short(80),
      nodes: z
        .array(
          z.object({
            id: short(30),
            label: short(30),
            icon: Icon,
            note: short(40).optional(),
            column: z
              .number()
              .int()
              .min(1)
              .max(3)
              .describe('1 = quem chama (à esquerda), 3 = o que é chamado por último (à direita)'),
          }),
        )
        .min(2)
        .max(7),
      steps: z
        .array(
          z.object({
            from: short(30),
            to: short(30),
            label: short(90),
            carry: Icon.optional().describe('o que viaja nesta chamada (padrão: envelope)'),
          }),
        )
        .min(1)
        .max(6),
    })
    .superRefine((d, ctx) => {
      const ids = new Set(d.nodes.map((n) => n.id));
      if (ids.size !== d.nodes.length)
        ctx.addIssue({ code: 'custom', message: 'ids de nó repetidos' });
      for (const c of [1, 2, 3])
        if (d.nodes.filter((n) => n.column === c).length > 4)
          ctx.addIssue({ code: 'custom', message: `mais de 4 nós na coluna ${c}` });
      d.steps.forEach((st, i) => {
        for (const end of ['from', 'to'] as const)
          if (!ids.has(st[end]))
            ctx.addIssue({
              code: 'custom',
              path: ['steps', i, end],
              message: `nó desconhecido: ${st[end]}`,
            });
        if (st.from === st.to)
          ctx.addIssue({
            code: 'custom',
            path: ['steps', i],
            message: 'passo de um nó para ele mesmo',
          });
      });
    }),
  comparison: z.object({
    heading: short(80),
    left: Side,
    right: Side,
  }),
  checkpoint: z.object({ question: short(120), hint: short(140).optional() }),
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
  primary: z.string().default('#6C5CE7'),
  accent: z.string().default('#00D2A0'),
  background: z.string().default('#0E0F14'),
  surface: z.string().default('#1A1C25'),
  text: z.string().default('#F4F5F7'),
  muted: z.string().default('#9AA0AE'),
  fontFamily: z.string().default('Inter, "Helvetica Neue", Arial, sans-serif'),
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
