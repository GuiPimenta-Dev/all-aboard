import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { SceneDataOf, Theme } from '../schemas.js';
import { Heading } from './components.js';
import { Icon, seriesColors } from './icons.js';

type Pt = { x: number; y: number };
type Curve = [Pt, Pt, Pt, Pt];

// Área do desenho, abaixo do título, dentro da moldura (1920 - 2*140 de largura).
const W = 1640;
const H = 660;

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Liga dois nós por uma cúbica com tangentes horizontais; na mesma coluna, faz uma barriga para a direita. */
const curve = (a: Pt, b: Pt): Curve => {
  if (Math.abs(a.x - b.x) < 1) {
    const bulge = { x: 170, y: 0 };
    return [a, { x: a.x + bulge.x, y: a.y }, { x: b.x + bulge.x, y: b.y }, b];
  }
  const l = (b.x - a.x) / 2;
  return [a, { x: a.x + l, y: a.y }, { x: b.x - l, y: b.y }, b];
};
const at = ([p0, p1, p2, p3]: Curve, t: number): Pt => {
  const u = 1 - t;
  const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const;
  return {
    x: k[0] * p0.x + k[1] * p1.x + k[2] * p2.x + k[3] * p3.x,
    y: k[0] * p0.y + k[1] * p1.y + k[2] * p2.y + k[3] * p3.y,
  };
};
const toD = ([p0, p1, p2, p3]: Curve) =>
  `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y} ${p2.x} ${p2.y} ${p3.x} ${p3.y}`;

/**
 * Mapa da arquitetura (ADR 0021): os nós entram com mola, depois uma chamada percorre os passos,
 * um de cada vez, levando a ilustração do que viaja. A legenda embaixo diz o passo atual.
 */
export const SystemScene = ({ data, theme }: { data: SceneDataOf<'system'>; theme: Theme }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const bounce = (start: number) =>
    spring({ frame: frame - start, fps, config: { damping: 11, stiffness: 140, mass: 0.8 } });

  // Colunas usadas, espalhadas na largura; nós de uma coluna, espalhados na altura.
  const cols = [...new Set(data.nodes.map((n) => n.column))].sort();
  const colX = (c: number) => (W / cols.length) * (cols.indexOf(c) + 0.5);
  const pos = new Map<string, Pt>();
  let crowd = 1;
  for (const c of cols) {
    const here = data.nodes.filter((n) => n.column === c);
    crowd = Math.max(crowd, here.length);
    here.forEach((n, i) => pos.set(n.id, { x: colX(c), y: (H / here.length) * (i + 0.5) - 20 }));
  }
  const scale = Math.min(1.1, (H / crowd - 70) / 110);
  const colors = seriesColors(theme, data.nodes.length);

  // Linha do tempo: nós até 20% da Cena; passos repartem de 25% a 97%.
  const nodeAt = (i: number) => 6 + ((durationInFrames * 0.2) / data.nodes.length) * i;
  const t0 = durationInFrames * 0.25;
  const slot = (durationInFrames * 0.72) / data.steps.length;
  const current = Math.min(data.steps.length - 1, Math.floor((frame - t0) / slot));

  // Passo de um nó para ele mesmo é ação interna: não tem ligação; o ícone salta em cima do nó.
  const edges = [
    ...new Map(
      data.steps.filter((s) => s.from !== s.to).map((s) => [`${s.from}>${s.to}`, s]),
    ).values(),
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <Heading theme={theme}>{data.heading}</Heading>
      <svg width={W} height={H} style={{ overflow: 'visible' }}>
        {edges.map((e) => {
          const active =
            frame >= t0 && data.steps[current]!.from === e.from && data.steps[current]!.to === e.to;
          const show = interpolate(
            frame,
            [nodeAt(data.nodes.length), nodeAt(data.nodes.length) + 15],
            [0, 1],
            clamp,
          );
          return (
            <path
              key={`${e.from}>${e.to}`}
              d={toD(curve(pos.get(e.from)!, pos.get(e.to)!))}
              fill="none"
              stroke={active ? theme.accent : theme.muted}
              strokeOpacity={active ? 0.9 : 0.35}
              strokeWidth={6}
              strokeLinecap="round"
              strokeDasharray="1 14"
              strokeDashoffset={-frame * 1.2}
              opacity={show}
            />
          );
        })}

        {data.nodes.map((n, i) => {
          const p = pos.get(n.id)!;
          const k = bounce(nodeAt(i));
          // O nó que recebe a chamada pula quando ela chega.
          const step = data.steps[current];
          const arrive = step && step.to === n.id ? (frame - t0 - current * slot) / slot : -1;
          const hit =
            arrive > 0.6 && arrive < 0.85 ? Math.sin(((arrive - 0.6) / 0.25) * Math.PI) * 0.1 : 0;
          return (
            <g key={n.id} transform={`translate(${p.x} ${p.y})`}>
              <g
                transform={`translate(0 ${Math.sin(frame / 12 + i) * 4}) scale(${scale * k * (1 + hit)})`}
              >
                <Icon name={n.icon} body={colors[i]!} accent={theme.accent} t={frame + i * 9} />
              </g>
              <g transform={`translate(0 ${70 * scale + 34}) scale(${bounce(nodeAt(i) + 6)})`}>
                <rect
                  x={-n.label.length * 9 - 24}
                  y={-26}
                  width={n.label.length * 18 + 48}
                  height={52}
                  rx={26}
                  fill={theme.surface}
                />
                <text y={10} textAnchor="middle" fontSize={30} fontWeight={700} fill={theme.text}>
                  {n.label}
                </text>
                {n.note ? (
                  <text y={58} textAnchor="middle" fontSize={22} fill={theme.muted}>
                    {n.note}
                  </text>
                ) : null}
              </g>
            </g>
          );
        })}

        {data.steps.map((s, i) => {
          const local = (frame - t0 - i * slot) / slot;
          if (local < 0 || local > 0.7) return null;
          const node = pos.get(s.from)!;
          const pt =
            s.from === s.to
              ? {
                  x: node.x,
                  y: node.y - 70 * scale - 30 * Math.sin(Math.min(1, local / 0.6) * Math.PI),
                }
              : at(curve(node, pos.get(s.to)!), Math.min(1, local / 0.6));
          const pop = bounce(t0 + i * slot);
          return (
            <g key={i} transform={`translate(${pt.x} ${pt.y - 50}) scale(${1.2 * pop})`}>
              <Icon
                name={s.carry ?? 'envelope'}
                body={theme.text}
                accent={theme.primary}
                t={frame}
              />
            </g>
          );
        })}
      </svg>

      {frame >= t0 ? (
        <div
          key={current}
          style={{
            alignSelf: 'center',
            display: 'flex',
            gap: 18,
            alignItems: 'center',
            fontSize: 34,
            background: theme.surface,
            borderRadius: 999,
            padding: '14px 34px',
            opacity: interpolate(frame - t0 - current * slot, [0, 8], [0, 1], clamp),
          }}
        >
          <span style={{ color: theme.accent, fontWeight: 800 }}>{current + 1}</span>
          <span>{data.steps[current]!.label}</span>
        </div>
      ) : null}
    </div>
  );
};
