import type { ReactNode } from 'react';
import type { IconName, Theme } from '../schemas.js';

/**
 * Desenhos da Biblioteca fechada de ilustrações (ICONS, em schemas.ts; ADR 0021). A LLM escolhe pelo nome; o desenho e a cor vêm daqui.
 * Cada ícone é chapado, centrado em 0,0, com uns 100 de lado. `body` é a cor principal; sombras e
 * detalhes são preto/branco translúcidos, para funcionar com qualquer Identidade visual.
 */
type Paint = { body: string; accent: string; t: number };

const SHADE = 'rgba(0,0,0,0.22)';
const SHINE = 'rgba(255,255,255,0.4)';
const Shadow = ({ y = 58, rx = 44 }: { y?: number; rx?: number }) => (
  <ellipse cx={0} cy={y} rx={rx} ry={7} fill="rgba(0,0,0,0.18)" />
);
const blink = (t: number, i: number) => 0.5 + 0.5 * Math.abs(Math.sin(t / 6 + i * 1.7));

const DRAW = {
  server: ({ body, accent, t }: Paint) => (
    <g>
      <Shadow />
      <rect x={-42} y={-52} width={84} height={106} rx={14} fill={body} />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={-30} y={-40 + i * 31} width={60} height={22} rx={6} fill={SHADE} />
          <circle cx={18} cy={-29 + i * 31} r={4.5} fill={accent} opacity={blink(t, i)} />
          <rect x={-22} y={-31 + i * 31} width={22} height={4} rx={2} fill={SHINE} />
        </g>
      ))}
    </g>
  ),
  database: ({ body, accent }: Paint) => (
    <g>
      <Shadow />
      <rect x={-44} y={-40} width={88} height={90} fill={body} />
      <ellipse cx={0} cy={50} rx={44} ry={14} fill={body} />
      {[-8, 22].map((y) => (
        <path
          key={y}
          d={`M -44 ${y} A 44 14 0 0 0 44 ${y}`}
          fill="none"
          stroke={SHADE}
          strokeWidth={4}
        />
      ))}
      <ellipse cx={0} cy={-40} rx={44} ry={14} fill={accent} />
    </g>
  ),
  vault: ({ body, accent, t }: Paint) => (
    <g>
      <Shadow y={66} rx={58} />
      <rect x={-60} y={-60} width={120} height={120} rx={20} fill={body} />
      <rect
        x={-48}
        y={-48}
        width={96}
        height={96}
        rx={14}
        fill="none"
        stroke={SHADE}
        strokeWidth={4}
      />
      <circle r={28} fill={SHADE} />
      <g transform={`rotate(${t * 2})`}>
        {[0, 120, 240].map((a) => (
          <rect
            key={a}
            x={-3.5}
            y={-36}
            width={7}
            height={36}
            rx={3.5}
            fill={accent}
            transform={`rotate(${a})`}
          />
        ))}
        <circle r={9} fill={accent} />
      </g>
    </g>
  ),
  cloud: ({ body, accent, t }: Paint) => (
    <g>
      <circle cx={-32} cy={8} r={28} fill={body} />
      <circle cx={2} cy={-14} r={38} fill={body} />
      <circle cx={36} cy={6} r={28} fill={body} />
      <rect x={-60} y={8} width={124} height={32} rx={16} fill={body} />
      <g transform={`translate(2 4) rotate(${Math.sin(t / 10) * 20})`}>
        <path
          d="M0 -22 C 3 -6 6 -3 22 0 C 6 3 3 6 0 22 C -3 6 -6 3 -22 0 C -6 -3 -3 -6 0 -22 Z"
          fill={accent}
        />
      </g>
    </g>
  ),
  user: ({ body, accent }: Paint) => (
    <g>
      <Shadow y={56} />
      <circle cy={-24} r={26} fill={accent} />
      <path d="M -44 54 C -44 6 44 6 44 54 Z" fill={body} />
    </g>
  ),
  browser: ({ body, accent }: Paint) => (
    <g>
      <Shadow y={50} rx={58} />
      <rect x={-60} y={-44} width={120} height={88} rx={12} fill={body} />
      <rect x={-52} y={-24} width={104} height={60} rx={6} fill={SHINE} />
      {[-48, -36, -24].map((x) => (
        <circle key={x} cx={x} cy={-34} r={4} fill={SHADE} />
      ))}
      <rect x={-42} y={-14} width={40} height={40} rx={6} fill={accent} />
      <rect x={6} y={-12} width={36} height={8} rx={4} fill={SHADE} />
      <rect x={6} y={4} width={26} height={8} rx={4} fill={SHADE} />
    </g>
  ),
  phone: ({ body, accent }: Paint) => (
    <g>
      <Shadow y={58} rx={30} />
      <rect x={-30} y={-54} width={60} height={108} rx={12} fill={body} />
      <rect x={-22} y={-42} width={44} height={78} rx={4} fill={SHINE} />
      <rect x={-14} y={-30} width={28} height={20} rx={4} fill={accent} />
      <circle cy={45} r={4} fill={SHADE} />
    </g>
  ),
  document: ({ body, accent }: Paint) => (
    <g>
      <Shadow y={56} rx={36} />
      <path d="M -36 -50 H 16 L 36 -30 V 50 H -36 Z" fill={body} />
      <path d="M 16 -50 V -30 H 36 Z" fill={SHADE} />
      {[-18, -2, 14, 30].map((y, i) => (
        <rect
          key={y}
          x={-24}
          y={y}
          width={i === 0 ? 30 : 48 - i * 6}
          height={6}
          rx={3}
          fill={i === 0 ? accent : SHINE}
        />
      ))}
    </g>
  ),
  queue: ({ body, accent, t }: Paint) => (
    <g>
      <Shadow y={40} rx={64} />
      <rect x={-64} y={-30} width={128} height={60} rx={30} fill={body} />
      {[0, 1, 2, 3].map((i) => {
        const x = -42 + ((i * 28 + t * 1.5) % 112);
        return (
          <rect
            key={i}
            x={x - 10}
            y={-14}
            width={20}
            height={28}
            rx={5}
            fill={i === 0 ? accent : SHINE}
          />
        );
      })}
    </g>
  ),
  chart: ({ body, accent }: Paint) => (
    <g>
      <Shadow y={52} rx={52} />
      <rect x={-52} y={-48} width={104} height={96} rx={12} fill={body} />
      {[18, 34, 24, 44].map((h, i) => (
        <rect
          key={i}
          x={-38 + i * 20}
          y={34 - h}
          width={14}
          height={h}
          rx={3}
          fill={i === 3 ? accent : SHINE}
        />
      ))}
    </g>
  ),
  gear: ({ body, accent, t }: Paint) => (
    <g>
      <Shadow y={56} />
      <g transform={`rotate(${t * 1.5})`}>
        {[0, 45, 90, 135].map((a) => (
          <rect
            key={a}
            x={-10}
            y={-52}
            width={20}
            height={104}
            rx={5}
            fill={body}
            transform={`rotate(${a})`}
          />
        ))}
        <circle r={38} fill={body} />
        <circle r={16} fill={accent} />
      </g>
    </g>
  ),
  lock: ({ body, accent }: Paint) => (
    <g>
      <Shadow y={56} rx={40} />
      <path
        d="M -24 -10 V -26 A 24 24 0 0 1 24 -26 V -10"
        fill="none"
        stroke={SHADE}
        strokeWidth={10}
      />
      <rect x={-40} y={-12} width={80} height={64} rx={12} fill={body} />
      <circle cy={14} r={9} fill={accent} />
      <rect x={-4} y={14} width={8} height={18} rx={3} fill={accent} />
    </g>
  ),
  key: ({ accent }: Paint) => (
    <g>
      <circle cx={-16} r={11} fill="none" stroke={accent} strokeWidth={7} />
      <path
        d="M -5 0 H 28 M 18 0 V 9 M 26 0 V 7"
        stroke={accent}
        strokeWidth={7}
        strokeLinecap="round"
        fill="none"
      />
    </g>
  ),
  badge: ({ body, accent }: Paint) => (
    <g>
      <rect x={-26} y={-34} width={52} height={68} rx={8} fill={body} />
      <rect x={-8} y={-40} width={16} height={10} rx={3} fill={accent} />
      <circle cy={-10} r={10} fill={accent} />
      <rect x={-16} y={8} width={32} height={5} rx={2.5} fill={accent} opacity={0.6} />
      <rect x={-12} y={18} width={24} height={5} rx={2.5} fill={accent} opacity={0.4} />
    </g>
  ),
  envelope: ({ body, accent }: Paint) => (
    <g>
      <rect x={-28} y={-20} width={56} height={40} rx={6} fill={body} />
      <path
        d="M -26 -16 L 0 4 L 26 -16"
        stroke={accent}
        strokeWidth={4}
        fill="none"
        strokeLinejoin="round"
      />
    </g>
  ),
  bubble: ({ body, accent, t }: Paint) => (
    <g>
      <path
        d="M -32 -22 H 32 A 10 10 0 0 1 42 -12 V 12 A 10 10 0 0 1 32 22 H -8 L -20 34 L -18 22 H -32 A 10 10 0 0 1 -42 12 V -12 A 10 10 0 0 1 -32 -22 Z"
        fill={body}
      />
      {[-16, 0, 16].map((x, i) => (
        <circle
          key={x}
          cx={x}
          r={5}
          fill={accent}
          opacity={0.4 + 0.6 * Math.abs(Math.sin(t / 5 + i))}
        />
      ))}
    </g>
  ),
  coin: ({ body, accent }: Paint) => (
    <g>
      <circle r={18} fill={accent} />
      <circle r={12} fill="none" stroke={body} strokeWidth={3} />
    </g>
  ),
} satisfies Record<IconName, (p: Paint) => ReactNode>;

export const Icon = ({ name, ...paint }: Paint & { name: IconName }) => DRAW[name](paint);

const hex = (c: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  const n = m ? parseInt(m[1]!, 16) : 0x888888;
  return [n >> 16, (n >> 8) & 255, n & 255] as const;
};
export const mixHex = (a: string, b: string, t: number) => {
  const [x, y] = [hex(a), hex(b)];
  return `#${x
    .map((v, i) =>
      Math.round(v + (y[i]! - v) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
};

/**
 * Cores de série (ADR 0021): misturas da primária com a de destaque, sem chegar nela (os detalhes
 * dos ícones usam a de destaque). Uma marca monocromática (primária = destaque) dá tons da mesma
 * cor, alternando um pouco mais claro e mais escuro.
 */
export const seriesColors = (theme: Theme, n: number): string[] =>
  Array.from({ length: n }, (_, i) => {
    const c = mixHex(theme.primary, theme.accent, i / n);
    return i % 2 ? mixHex(c, '#ffffff', 0.15) : c;
  });

/** Cor de texto legível sobre `bg`: escura em fundos claros, branca nos escuros. */
export const ink = (bg: string) => {
  const [r, g, b] = hex(bg);
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#16161a' : '#ffffff';
};
