import type { ReactNode } from 'react';
import type { IconName, Theme } from '../schemas.js';

// ---------------------------------------------------------------- paleta

const toRgb = (c: string): [number, number, number] | null => {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return null;
  const h = m[1]!.length === 3 ? [...m[1]!].map((x) => x + x).join('') : m[1]!;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
};

/** Mistura duas cores (#rgb ou #rrggbb). Fora desse formato, devolve a primeira. */
export const blend = (a: string, b: string, t: number): string => {
  const x = toRgb(a);
  const y = toRgb(b);
  if (!x || !y) return a;
  return `#${x
    .map((v, i) =>
      Math.round(v + (y[i]! - v) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
};

const luminance = (c: string): number => {
  const x = toRgb(c);
  if (!x) return 0;
  const [r, g, b] = x.map((v) => v / 255) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const onColor = (c: string): string => (luminance(c) > 0.6 ? '#141414' : '#FFFFFF');
/** Um tom que contrasta com a cor: mais escuro se ela é clara, mais claro se ela é escura. */
const shade = (c: string): string =>
  luminance(c) < 0.15 ? blend(c, '#FFFFFF', 0.22) : blend(c, '#000000', 0.35);

/**
 * Cores das ilustrações, todas derivadas da Identidade visual (decisão 36).
 * Verde e vermelho ficam só para estado (deu certo / alerta).
 */
export const palette = (t: Theme) => ({
  bg: t.background,
  surface: t.surface,
  primary: t.primary,
  accent: t.accent,
  text: t.text,
  muted: t.muted,
  soft: blend(t.primary, t.background, 0.85),
  line: blend(t.muted, t.background, 0.55),
  track: blend(t.muted, t.background, 0.8),
  shadow: blend(t.muted, t.background, 0.78),
  dark: shade(t.primary),
  onPrimary: onColor(t.primary),
  onAccent: onColor(t.accent),
  /** Uma cor por item (serviços, colunas, passos), em tons da marca. */
  series: [
    t.accent,
    t.primary,
    blend(t.primary, t.accent, 0.5),
    blend(t.primary, t.background, 0.4),
    blend(t.accent, t.background, 0.35),
    blend(t.accent, '#000000', 0.25),
  ],
  ok: '#3BB273',
  bad: '#E5484D',
  font: t.fontFamily,
});
export type Palette = ReturnType<typeof palette>;
export const seriesColor = (c: Palette, i: number) => c.series[i % c.series.length]!;

// ---------------------------------------------------------------- ilustrações (centro 0,0, ~120 de lado)

const Shadow = ({ y = 62, rx = 46 }: { y?: number; rx?: number }) => (
  <ellipse cx={0} cy={y} rx={rx} ry={7} fill="rgba(0,0,0,0.12)" />
);

export interface IllustrationProps {
  c: Palette;
  /** Cor principal do desenho; o padrão depende do tipo. */
  color?: string;
  /** Frame atual, para os detalhes que piscam ou giram. */
  t?: number;
  /** Rotação do segredo do cofre, em graus. */
  dial?: number;
  /** Luz de estado do cofre. */
  light?: string;
}

const drawings: Record<IconName, (p: IllustrationProps & { color: string }) => ReactNode> = {
  service: ({ color, t = 0 }) => (
    <g>
      <Shadow y={58} rx={44} />
      <rect x={-42} y={-52} width={84} height={106} rx={14} fill={color} />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={-30} y={-40 + i * 31} width={60} height={22} rx={6} fill="rgba(0,0,0,0.2)" />
          <rect
            x={-22}
            y={-31 + i * 31}
            width={22}
            height={4}
            rx={2}
            fill="rgba(255,255,255,0.4)"
          />
          <circle
            cx={18}
            cy={-29 + i * 31}
            r={4.5}
            fill="#FFFFFF"
            opacity={0.45 + 0.55 * Math.abs(Math.sin(t / 6 + i * 1.7))}
          />
        </g>
      ))}
    </g>
  ),
  gateway: ({ c, color, dial = 0, light }) => (
    <g>
      <Shadow y={66} rx={58} />
      <rect x={-60} y={-60} width={120} height={120} rx={20} fill={color} />
      <rect
        x={-48}
        y={-48}
        width={96}
        height={96}
        rx={14}
        fill="none"
        stroke={c.dark}
        strokeWidth={4}
      />
      <circle r={28} fill={c.dark} />
      <g transform={`rotate(${dial})`}>
        {[0, 120, 240].map((a) => (
          <rect
            key={a}
            x={-3.5}
            y={-36}
            width={7}
            height={36}
            rx={3.5}
            fill={c.accent}
            transform={`rotate(${a})`}
          />
        ))}
        <circle r={9} fill={c.accent} />
      </g>
      <circle cx={40} cy={-40} r={6} fill={light ?? c.accent} />
      {[-30, 30].map((y) => (
        <rect key={y} x={-66} y={y - 9} width={10} height={18} rx={3} fill={c.dark} />
      ))}
    </g>
  ),
  provider: ({ c, color, t = 0 }) => (
    <g>
      <circle cx={-32} cy={8} r={28} fill={color} />
      <circle cx={2} cy={-14} r={38} fill={color} />
      <circle cx={36} cy={6} r={28} fill={color} />
      <rect x={-60} y={8} width={124} height={32} rx={16} fill={color} />
      <g transform={`translate(2 4) rotate(${Math.sin(t / 14) * 15})`}>
        <path
          d="M0 -22 C 3 -6 6 -3 22 0 C 6 3 3 6 0 22 C -3 6 -6 3 -22 0 C -6 -3 -3 -6 0 -22 Z"
          fill={c.accent}
        />
      </g>
      <circle
        cx={26}
        cy={-14}
        r={4}
        fill={c.accent}
        opacity={0.5 + 0.5 * Math.abs(Math.sin(t / 9))}
      />
    </g>
  ),
  database: ({ color }) => (
    <g>
      <Shadow y={58} rx={46} />
      <rect x={-44} y={-40} width={88} height={88} fill={color} />
      <ellipse cx={0} cy={48} rx={44} ry={14} fill={color} />
      {[-6, 22].map((y) => (
        <path
          key={y}
          d={`M -44 ${y} A 44 14 0 0 0 44 ${y}`}
          fill="none"
          stroke="rgba(0,0,0,0.2)"
          strokeWidth={4}
        />
      ))}
      <ellipse cx={0} cy={-40} rx={44} ry={14} fill={blend(color, '#FFFFFF', 0.3)} />
    </g>
  ),
  queue: ({ c, color, t = 0 }) => (
    <g>
      <Shadow y={52} rx={56} />
      <rect x={-60} y={-34} width={120} height={78} rx={16} fill={color} />
      {[0, 1, 2].map((i) => (
        <g
          key={i}
          transform={`translate(${-34 + i * 34 + ((t / 2) % 34)} 5)`}
          opacity={i === 2 ? 1 - ((t / 2) % 34) / 34 : 1}
        >
          <rect x={-13} y={-10} width={26} height={20} rx={3} fill={c.surface} />
          <path d="M -12 -8 L 0 2 L 12 -8" stroke={color} strokeWidth={2.5} fill="none" />
        </g>
      ))}
    </g>
  ),
  person: ({ color, c }) => (
    <g>
      <Shadow y={60} rx={40} />
      <path d="M -44 58 C -44 14 44 14 44 58 Z" fill={color} />
      <circle cy={-18} r={30} fill={blend(color, '#FFFFFF', 0.25)} />
      <path d="M -30 -26 C -24 -56 26 -56 30 -26 C 18 -36 -18 -36 -30 -26 Z" fill={c.dark} />
    </g>
  ),
  team: ({ color, c }) => (
    <g>
      <Shadow y={60} rx={60} />
      {[-34, 34].map((x) => (
        <g key={x} transform={`translate(${x} 6) scale(0.75)`}>
          <path d="M -44 58 C -44 14 44 14 44 58 Z" fill={blend(color, c.bg, 0.35)} />
          <circle cy={-18} r={30} fill={blend(color, c.bg, 0.2)} />
        </g>
      ))}
      <path d="M -40 58 C -40 18 40 18 40 58 Z" fill={color} />
      <circle cy={-12} r={27} fill={blend(color, '#FFFFFF', 0.25)} />
    </g>
  ),
  app: ({ c, color }) => (
    <g>
      <Shadow y={52} rx={60} />
      <rect
        x={-64}
        y={-46}
        width={128}
        height={94}
        rx={12}
        fill={c.surface}
        stroke={color}
        strokeWidth={5}
      />
      <rect x={-64} y={-46} width={128} height={20} rx={10} fill={color} />
      {[-52, -42, -32].map((x) => (
        <circle key={x} cx={x} cy={-36} r={3.5} fill={c.surface} />
      ))}
      <rect x={-50} y={-14} width={46} height={46} rx={6} fill={blend(color, c.surface, 0.7)} />
      {[-12, 2, 16].map((y, i) => (
        <rect
          key={y}
          x={6}
          y={y}
          width={44 - i * 10}
          height={7}
          rx={3.5}
          fill={blend(color, c.surface, 0.55)}
        />
      ))}
    </g>
  ),
  external: ({ c, color }) => (
    <g>
      <Shadow y={58} rx={44} />
      <circle r={50} fill={color} />
      <ellipse rx={22} ry={50} fill="none" stroke={c.surface} strokeWidth={4} opacity={0.8} />
      <path
        d="M -50 0 H 50 M -43 -25 H 43 M -43 25 H 43"
        stroke={c.surface}
        strokeWidth={4}
        opacity={0.8}
      />
    </g>
  ),
  key: ({ color }) => (
    <g transform="scale(1.6)">
      <circle cx={-16} cy={0} r={11} fill="none" stroke={color} strokeWidth={7} />
      <path
        d="M -5 0 H 28 M 18 0 V 9 M 26 0 V 7"
        stroke={color}
        strokeWidth={7}
        strokeLinecap="round"
        fill="none"
      />
    </g>
  ),
  badge: ({ c, color }) => (
    <g transform="scale(1.4)">
      <rect
        x={-26}
        y={-34}
        width={52}
        height={68}
        rx={8}
        fill={c.surface}
        stroke={blend(color, c.surface, 0.6)}
        strokeWidth={2}
      />
      <rect x={-8} y={-40} width={16} height={10} rx={3} fill={color} />
      <circle cx={0} cy={-10} r={10} fill={color} />
      <rect x={-16} y={8} width={32} height={5} rx={2.5} fill={color} opacity={0.6} />
      <rect x={-12} y={18} width={24} height={5} rx={2.5} fill={color} opacity={0.4} />
    </g>
  ),
  message: ({ c, color }) => (
    <g transform="scale(1.5)">
      <rect
        x={-28}
        y={-20}
        width={56}
        height={40}
        rx={6}
        fill={c.surface}
        stroke={blend(color, c.surface, 0.6)}
        strokeWidth={2}
      />
      <path
        d="M -26 -16 L 0 4 L 26 -16"
        stroke={color}
        strokeWidth={4}
        fill="none"
        strokeLinejoin="round"
      />
    </g>
  ),
  response: ({ c, color, t = 0 }) => (
    <g transform="scale(1.3)">
      <path
        d="M -32 -22 H 32 A 10 10 0 0 1 42 -12 V 12 A 10 10 0 0 1 32 22 H -8 L -20 34 L -18 22 H -32 A 10 10 0 0 1 -42 12 V -12 A 10 10 0 0 1 -32 -22 Z"
        fill={color}
      />
      {[-16, 0, 16].map((x, i) => (
        <circle
          key={x}
          cx={x}
          cy={0}
          r={5}
          fill={c.surface}
          opacity={0.4 + 0.6 * Math.abs(Math.sin(t / 5 + i))}
        />
      ))}
    </g>
  ),
  coin: ({ color }) => (
    <g transform="scale(2.2)">
      <circle r={16} fill={color} />
      <circle r={11} fill="none" stroke="rgba(0,0,0,0.18)" strokeWidth={3} />
      <path
        d="M -5 -5 H 5 M 0 -5 V 7"
        stroke="rgba(0,0,0,0.3)"
        strokeWidth={3}
        strokeLinecap="round"
      />
    </g>
  ),
  document: ({ c, color }) => (
    <g>
      <Shadow y={60} rx={40} />
      <path
        d="M -40 -52 H 18 L 40 -30 V 54 H -40 Z"
        fill={c.surface}
        stroke={blend(color, c.surface, 0.5)}
        strokeWidth={3}
      />
      <path d="M 18 -52 V -30 H 40" fill={blend(color, c.surface, 0.6)} />
      {[-24, -8, 8, 24].map((y, i) => (
        <rect
          key={y}
          x={-26}
          y={y}
          width={i === 3 ? 30 : 52}
          height={7}
          rx={3.5}
          fill={color}
          opacity={i === 0 ? 1 : 0.45}
        />
      ))}
    </g>
  ),
  check: ({ c }) => (
    <g>
      <circle r={48} fill={c.ok} />
      <path
        d="M -20 0 L -5 16 L 22 -14"
        stroke="#FFFFFF"
        strokeWidth={10}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  ),
  warning: ({ c }) => (
    <g>
      <path
        d="M 0 -50 L 52 42 H -52 Z"
        fill={c.bad}
        stroke={c.bad}
        strokeWidth={12}
        strokeLinejoin="round"
      />
      <rect x={-5} y={-18} width={10} height={34} rx={5} fill="#FFFFFF" />
      <circle cy={30} r={6} fill="#FFFFFF" />
    </g>
  ),
  idea: ({ c, color, t = 0 }) => (
    <g>
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <rect
          key={a}
          x={-3}
          y={-74}
          width={6}
          height={14}
          rx={3}
          fill={c.accent}
          opacity={0.4 + 0.6 * Math.abs(Math.sin(t / 8))}
          transform={`rotate(${a - 90})`}
        />
      ))}
      <circle cy={-10} r={40} fill={color} />
      <rect x={-18} y={26} width={36} height={22} rx={6} fill={c.dark} />
      <path
        d="M -10 -10 Q 0 6 10 -10"
        stroke={c.surface}
        strokeWidth={5}
        fill="none"
        strokeLinecap="round"
      />
    </g>
  ),
  calendar: ({ c, color }) => (
    <g>
      <Shadow y={56} rx={48} />
      <rect
        x={-50}
        y={-44}
        width={100}
        height={96}
        rx={12}
        fill={c.surface}
        stroke={blend(color, c.surface, 0.5)}
        strokeWidth={3}
      />
      <rect x={-50} y={-44} width={100} height={28} rx={12} fill={color} />
      {[-30, 30].map((x) => (
        <rect key={x} x={x - 4} y={-56} width={8} height={22} rx={4} fill={c.dark} />
      ))}
      {[0, 1, 2].map((r) =>
        [0, 1, 2].map((k) => (
          <rect
            key={`${r}${k}`}
            x={-34 + k * 26}
            y={-6 + r * 18}
            width={16}
            height={11}
            rx={3}
            fill={r === 1 && k === 1 ? c.accent : c.track}
          />
        )),
      )}
    </g>
  ),
  lock: ({ c, color }) => (
    <g>
      <Shadow y={56} rx={44} />
      <path
        d="M -26 -10 V -26 A 26 26 0 0 1 26 -26 V -10"
        fill="none"
        stroke={c.dark}
        strokeWidth={12}
      />
      <rect x={-46} y={-14} width={92} height={68} rx={14} fill={color} />
      <circle cy={14} r={10} fill={c.dark} />
      <rect x={-4} y={14} width={8} height={20} rx={4} fill={c.dark} />
    </g>
  ),
  chart: ({ c, color }) => (
    <g>
      <Shadow y={56} rx={52} />
      <rect
        x={-56}
        y={-50}
        width={112}
        height={100}
        rx={12}
        fill={c.surface}
        stroke={blend(color, c.surface, 0.5)}
        strokeWidth={3}
      />
      {[30, 50, 22, 62].map((h, i) => (
        <rect
          key={i}
          x={-40 + i * 22}
          y={36 - h}
          width={14}
          height={h}
          rx={4}
          fill={i === 3 ? c.accent : color}
        />
      ))}
    </g>
  ),
};

const defaultColor = (name: IconName, c: Palette): string => {
  switch (name) {
    case 'gateway':
    case 'person':
    case 'lock':
      return c.primary;
    case 'provider':
      return c.surface;
    case 'key':
    case 'coin':
    case 'idea':
      return c.accent;
    default:
      return c.primary;
  }
};

/** Uma ilustração da Biblioteca, em coordenadas SVG (centro em 0,0, cerca de 120 de lado). */
export const Illustration = ({ name, ...p }: IllustrationProps & { name: IconName }) => {
  const draw = drawings[name];
  return <>{draw({ ...p, color: p.color ?? defaultColor(name, p.c) })}</>;
};

/** A ilustração num <svg> próprio, para usar no meio do HTML. */
export const IllustrationBox = ({
  name,
  size,
  ...p
}: IllustrationProps & { name: IconName; size: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="-80 -80 160 160"
    style={{ overflow: 'visible', flex: 'none' }}
  >
    <Illustration name={name} {...p} />
  </svg>
);
