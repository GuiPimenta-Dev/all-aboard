import type { CSSProperties, ReactNode } from 'react';
import {
  AbsoluteFill,
  interpolate,
  OffthreadVideo,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type { IconName, SceneDataOf, Theme } from '../schemas.js';
import {
  Illustration,
  IllustrationBox,
  palette,
  seriesColor,
  type Palette,
} from './illustrations.js';

/*
 * Biblioteca de cenas no estilo "motion design leve": ilustrações chapadas nas cores da
 * Identidade visual, entradas com mola e pequenos movimentos contínuos. Sem código na tela:
 * o vídeo explica negócio e arquitetura (componentes e quem fala com quem).
 */

// ---------------------------------------------------------------- primitivas

/** Área útil dentro da moldura (1920x1080 menos as margens). */
const BOX = { w: 1640, h: 820 } as const;

const pop = (frame: number, fps: number, delay: number, damping = 12) =>
  spring({ frame: frame - delay, fps, config: { damping, stiffness: 140, mass: 0.8 } });

const ramp = (frame: number, a: number, b: number) =>
  interpolate(frame, [a, b], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

/** Distribui as entradas ao longo da primeira metade da Cena, acompanhando a narração. */
const useStagger = (count: number) => {
  const { durationInFrames } = useVideoConfig();
  const window = Math.max(20, Math.min(durationInFrames * 0.5, count * 36));
  return (i: number) => Math.round(10 + (window / Math.max(count, 1)) * i);
};

const useClock = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  return { frame, fps, durationInFrames };
};

/** Entra subindo com mola. */
const Rise = ({
  delay = 0,
  children,
  style,
}: {
  delay?: number;
  children: ReactNode;
  style?: CSSProperties;
}) => {
  const { frame, fps } = useClock();
  const k = pop(frame, fps, delay, 14);
  return (
    <div
      style={{
        opacity: Math.min(1, k * 1.4),
        transform: `translateY(${(1 - k) * 50}px)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/** Entra crescendo com mola (com um leve exagero). */
const Pop = ({
  delay = 0,
  children,
  style,
}: {
  delay?: number;
  children: ReactNode;
  style?: CSSProperties;
}) => {
  const { frame, fps } = useClock();
  const k = pop(frame, fps, delay);
  return (
    <div style={{ transform: `scale(${k})`, opacity: k > 0.02 ? 1 : 0, ...style }}>{children}</div>
  );
};

const Heading = ({ c, children }: { c: Palette; children: ReactNode }) => {
  const { frame, fps } = useClock();
  return (
    <Rise>
      <h1 style={{ fontSize: 60, fontWeight: 800, margin: 0, color: c.text, letterSpacing: -1 }}>
        {children}
      </h1>
      <div
        style={{
          width: 140 * pop(frame, fps, 8, 16),
          height: 8,
          background: c.accent,
          borderRadius: 4,
          marginTop: 18,
        }}
      />
    </Rise>
  );
};

const Card = ({
  c,
  children,
  style,
}: {
  c: Palette;
  children: ReactNode;
  style?: CSSProperties;
}) => (
  <div
    style={{
      background: c.surface,
      borderRadius: 24,
      padding: '24px 32px',
      boxShadow: `0 8px 0 ${c.shadow}`,
      ...style,
    }}
  >
    {children}
  </div>
);

const Pill = ({
  bg,
  fg,
  children,
  style,
}: {
  bg: string;
  fg: string;
  children: ReactNode;
  style?: CSSProperties;
}) => (
  <span
    style={{
      display: 'inline-block',
      background: bg,
      color: fg,
      borderRadius: 999,
      padding: '8px 22px',
      fontWeight: 700,
      ...style,
    }}
  >
    {children}
  </span>
);

/** Ilustração dentro de um círculo suave, para nós e marcos. */
const Badge = ({
  c,
  name,
  size,
  color,
  t,
}: {
  c: Palette;
  name: IconName;
  size: number;
  color?: string;
  t: number;
}) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: '50%',
      background: c.soft,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flex: 'none',
    }}
  >
    <IllustrationBox name={name} size={size * 0.78} c={c} color={color} t={t} />
  </div>
);

// ---------------------------------------------------------------- moldura

export const Frame = ({
  theme,
  section,
  children,
}: {
  theme: Theme;
  section: string | null;
  children: ReactNode;
}) => {
  const { frame, durationInFrames } = useClock();
  const c = palette(theme);
  const fade = interpolate(frame, [0, 8, durationInFrames - 8, durationInFrames], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <AbsoluteFill
      style={{ background: c.bg, fontFamily: theme.fontFamily, color: c.text, overflow: 'hidden' }}
    >
      <svg width={1920} height={1080} style={{ position: 'absolute' }}>
        <circle cx={1760 + Math.sin(frame / 60) * 20} cy={120} r={260} fill={c.soft} />
        <circle
          cx={120}
          cy={1000 + Math.cos(frame / 70) * 16}
          r={190}
          fill={c.soft}
          opacity={0.7}
        />
      </svg>
      <AbsoluteFill style={{ padding: '96px 140px 164px', opacity: fade }}>
        <div style={{ position: 'relative', width: '100%', height: '100%' }}>{children}</div>
      </AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          left: 140,
          bottom: 52,
          display: 'flex',
          gap: 18,
          alignItems: 'center',
          color: c.muted,
          fontSize: 24,
        }}
      >
        {theme.logoUrl ? (
          <img src={theme.logoUrl} style={{ height: 34 }} />
        ) : (
          <Pill bg={c.primary} fg={c.onPrimary} style={{ fontSize: 22, padding: '6px 18px' }}>
            {theme.organization}
          </Pill>
        )}
        {section ? <span>{section}</span> : null}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0,
          bottom: 0,
          height: 8,
          background: c.accent,
          borderRadius: '0 4px 4px 0',
          width: `${(frame / durationInFrames) * 100}%`,
        }}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- Cenas

export const TitleScene = ({ data, theme }: { data: SceneDataOf<'title'>; theme: Theme }) => {
  const { frame, fps } = useClock();
  const c = palette(theme);
  const icons: IconName[] = data.icons.length ? data.icons : ['idea', 'document', 'team'];
  const spots = [
    { x: 1330, y: 250, s: 1.6 },
    { x: 1530, y: 470, s: 1.3 },
    { x: 1260, y: 560, s: 1.15 },
  ];
  return (
    <>
      <svg width={BOX.w} height={BOX.h} style={{ position: 'absolute', overflow: 'visible' }}>
        {icons.map((name, i) => {
          const s = spots[i]!;
          const k = pop(frame, fps, 24 + i * 8);
          return (
            <g
              key={i}
              transform={`translate(${s.x} ${s.y + Math.sin(frame / 14 + i) * 8}) scale(${s.s * k})`}
            >
              <Illustration name={name} c={c} t={frame} dial={frame * 2} />
            </g>
          );
        })}
      </svg>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          height: '100%',
          width: 1040,
        }}
      >
        {data.kicker ? (
          <Pop style={{ transformOrigin: 'left center' }}>
            <Pill bg={c.primary} fg={c.onPrimary} style={{ fontSize: 30 }}>
              {data.kicker}
            </Pill>
          </Pop>
        ) : null}
        <Rise delay={8}>
          <h1
            style={{
              fontSize: 92,
              lineHeight: 1.04,
              margin: '28px 0 0',
              fontWeight: 800,
              letterSpacing: -2,
            }}
          >
            {data.title}
          </h1>
        </Rise>
        {data.subtitle ? (
          <Rise delay={18}>
            <p style={{ fontSize: 38, color: c.muted, margin: '28px 0 0', lineHeight: 1.35 }}>
              {data.subtitle}
            </p>
          </Rise>
        ) : null}
      </div>
    </>
  );
};

export const DefinitionScene = ({
  data,
  theme,
}: {
  data: SceneDataOf<'definition'>;
  theme: Theme;
}) => {
  const { frame, fps } = useClock();
  const c = palette(theme);
  const k = pop(frame, fps, 4);
  return (
    <div style={{ display: 'flex', alignItems: 'center', height: '100%', gap: 90 }}>
      <div
        style={{
          width: 460,
          height: 460,
          borderRadius: '50%',
          background: c.soft,
          flex: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transform: `scale(${k}) translateY(${Math.sin(frame / 16) * 6}px)`,
        }}
      >
        <IllustrationBox name={data.icon ?? 'idea'} size={330} c={c} t={frame} dial={frame * 2} />
      </div>
      <div style={{ flex: 1 }}>
        <Rise delay={10}>
          <div
            style={{
              fontSize: 26,
              color: c.accent,
              fontWeight: 800,
              letterSpacing: 3,
              textTransform: 'uppercase',
            }}
          >
            O conceito
          </div>
          <h1 style={{ fontSize: 82, margin: '10px 0 22px', fontWeight: 800, letterSpacing: -1 }}>
            {data.term}
          </h1>
        </Rise>
        {data.aliases.length ? (
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 30 }}>
            {data.aliases.map((a, i) => (
              <Pop key={a} delay={20 + i * 5}>
                <Pill
                  bg={c.surface}
                  fg={c.muted}
                  style={{ fontSize: 26, fontWeight: 600, boxShadow: `0 5px 0 ${c.shadow}` }}
                >
                  também: {a}
                </Pill>
              </Pop>
            ))}
          </div>
        ) : null}
        <Rise delay={30}>
          <Card
            c={c}
            style={{ fontSize: 38, lineHeight: 1.45, borderLeft: `10px solid ${c.accent}` }}
          >
            {data.definition}
          </Card>
        </Rise>
      </div>
    </div>
  );
};

export const SlideScene = ({ data, theme }: { data: SceneDataOf<'slide'>; theme: Theme }) => {
  const { frame, fps } = useClock();
  const c = palette(theme);
  const at = useStagger(data.points.length);
  return (
    <div>
      <Heading c={c}>{data.heading}</Heading>
      <div
        style={{ marginTop: 44, display: 'flex', flexDirection: 'column', gap: 22, width: 1300 }}
      >
        {data.points.map((p, i) => {
          const text = typeof p === 'string' ? p : p.text;
          const icon = typeof p === 'string' ? undefined : p.icon;
          const k = pop(frame, fps, at(i) + 6, 14);
          return (
            <div
              key={i}
              style={{ transform: `translateX(${(1 - k) * 220}px)`, opacity: Math.min(1, k * 1.5) }}
            >
              <Card
                c={c}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 28,
                  fontSize: 36,
                  fontWeight: 600,
                  padding: '18px 30px',
                }}
              >
                {icon ? (
                  <IllustrationBox name={icon} size={72} c={c} t={frame} />
                ) : (
                  <div
                    style={{
                      width: 60,
                      height: 60,
                      borderRadius: '50%',
                      background: seriesColor(c, i),
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: 28,
                      flex: 'none',
                    }}
                  >
                    {i + 1}
                  </div>
                )}
                <span>{text}</span>
              </Card>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const FLOW_ICONS: IconName[] = ['idea', 'document', 'app', 'service', 'check', 'chart'];

export const FlowScene = ({ data, theme }: { data: SceneDataOf<'flow'>; theme: Theme }) => {
  const { frame, fps, durationInFrames } = useClock();
  const c = palette(theme);
  const n = data.steps.length;
  const at = useStagger(n);
  const gap = BOX.w / n;
  const cy = 400;
  const R = 92;
  const xs = data.steps.map((_, i) => gap * (i + 0.5));
  // Depois que tudo entra, um envelope percorre os passos em loop.
  const travelStart = at(n - 1) + 30;
  const lap = Math.max(60, n * 34);
  const lapT = frame > travelStart ? ((frame - travelStart) % lap) / lap : -1;
  const tx = lapT >= 0 ? xs[0]! + (xs[n - 1]! - xs[0]!) * lapT : 0;
  return (
    <div>
      <Heading c={c}>{data.heading}</Heading>
      <svg
        width={BOX.w}
        height={BOX.h}
        style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}
      >
        {xs.slice(1).map((x, i) => {
          const x0 = xs[i]! + R + 10;
          const x1 = x - R - 10;
          const draw = ramp(frame, at(i + 1) - 4, at(i + 1) + 14);
          return (
            <g key={i}>
              <line
                x1={x0}
                y1={cy}
                x2={x0 + (x1 - x0) * draw}
                y2={cy}
                stroke={c.line}
                strokeWidth={8}
                strokeLinecap="round"
                strokeDasharray="1 18"
                strokeDashoffset={-frame * 1.2}
              />
              <path
                d={`M ${x1 - 6} ${cy - 12} L ${x1 + 8} ${cy} L ${x1 - 6} ${cy + 12}`}
                stroke={c.line}
                strokeWidth={7}
                fill="none"
                strokeLinecap="round"
                opacity={draw}
              />
            </g>
          );
        })}
        {lapT >= 0 && frame < durationInFrames - 10 ? (
          <g
            transform={`translate(${tx} ${cy - R - 40 + Math.sin(lapT * Math.PI * n) * -16}) scale(0.55)`}
          >
            <Illustration name="message" c={c} />
          </g>
        ) : null}
      </svg>
      {data.steps.map((s, i) => {
        const k = pop(frame, fps, at(i));
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: xs[i]! - gap / 2,
              top: cy - R,
              width: gap,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
            }}
          >
            <div style={{ transform: `scale(${k}) translateY(${Math.sin(frame / 15 + i) * 4}px)` }}>
              <Badge
                c={c}
                name={s.icon ?? FLOW_ICONS[i % FLOW_ICONS.length]!}
                size={R * 2}
                color={seriesColor(c, i)}
                t={frame}
              />
            </div>
            <div style={{ opacity: Math.min(1, k * 1.4), marginTop: 22, padding: '0 14px' }}>
              <Pill bg={c.primary} fg={c.onPrimary} style={{ fontSize: 28 }}>
                {s.label}
              </Pill>
              {s.detail ? (
                <div style={{ fontSize: 26, color: c.muted, marginTop: 14, lineHeight: 1.3 }}>
                  {s.detail}
                </div>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const TableScene = ({ data, theme }: { data: SceneDataOf<'table'>; theme: Theme }) => {
  const { frame, fps } = useClock();
  const c = palette(theme);
  const at = useStagger(data.rows.length + 1);
  const cols = `repeat(${data.columns.length}, 1fr)`;
  return (
    <div>
      <Heading c={c}>{data.heading}</Heading>
      <div style={{ marginTop: 40, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 14 }}>
          {data.columns.map((col, i) => (
            <Pop key={i} delay={at(0) + i * 4} style={{ transformOrigin: 'left center' }}>
              <Pill bg={seriesColor(c, i)} fg="#FFFFFF" style={{ fontSize: 28 }}>
                {col}
              </Pill>
            </Pop>
          ))}
        </div>
        {data.rows.map((row, r) => {
          const k = pop(frame, fps, at(r + 1), 14);
          return (
            <div
              key={r}
              style={{ transform: `translateY(${(1 - k) * 40}px)`, opacity: Math.min(1, k * 1.5) }}
            >
              <Card
                c={c}
                style={{
                  display: 'grid',
                  gridTemplateColumns: cols,
                  gap: 14,
                  padding: '18px 26px',
                  fontSize: 30,
                }}
              >
                {data.columns.map((_, i) => (
                  <div
                    key={i}
                    style={{ fontWeight: i === 0 ? 700 : 400, color: i === 0 ? c.text : c.muted }}
                  >
                    {row[i] ?? ''}
                  </div>
                ))}
              </Card>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const TimelineScene = ({ data, theme }: { data: SceneDataOf<'timeline'>; theme: Theme }) => {
  const { frame, fps } = useClock();
  const c = palette(theme);
  const n = data.events.length;
  const at = useStagger(n);
  const gap = BOX.w / n;
  const xs = data.events.map((_, i) => gap * (i + 0.5));
  const base = 470;
  const yAt = (x: number) => base + Math.sin((x / BOX.w) * Math.PI * 2) * 40;
  const road = Array.from({ length: 41 }, (_, i) => {
    const x = (BOX.w * i) / 40;
    return `${i ? 'L' : 'M'} ${x} ${yAt(x)}`;
  }).join(' ');
  const reveal = ramp(frame, 4, at(n - 1) + 10);
  return (
    <div>
      <Heading c={c}>{data.heading}</Heading>
      <svg
        width={BOX.w}
        height={BOX.h}
        style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}
      >
        <clipPath id="road">
          <rect x={0} y={0} width={BOX.w * reveal} height={BOX.h} />
        </clipPath>
        <path
          d={road}
          stroke={c.track}
          strokeWidth={26}
          fill="none"
          strokeLinecap="round"
          clipPath="url(#road)"
        />
        <path
          d={road}
          stroke={c.surface}
          strokeWidth={5}
          fill="none"
          strokeDasharray="18 18"
          strokeDashoffset={-frame}
          clipPath="url(#road)"
        />
      </svg>
      {data.events.map((e, i) => {
        const k = pop(frame, fps, at(i), 10);
        const y = yAt(xs[i]!);
        const up = i % 2 === 0;
        return (
          <div key={i}>
            <div
              style={{
                position: 'absolute',
                left: xs[i]! - 58,
                top: y - 58 - (1 - k) * 160,
                opacity: k > 0.02 ? 1 : 0,
              }}
            >
              <Badge
                c={c}
                name={e.icon ?? 'calendar'}
                size={116}
                color={seriesColor(c, i)}
                t={frame}
              />
            </div>
            <div
              style={{
                position: 'absolute',
                left: xs[i]! - gap / 2 + 10,
                width: gap - 20,
                top: up ? y - 250 : y + 80,
                textAlign: 'center',
                opacity: ramp(frame, at(i) + 6, at(i) + 16),
              }}
            >
              <Pill bg={c.accent} fg={c.onAccent} style={{ fontSize: 24, padding: '6px 18px' }}>
                {e.when}
              </Pill>
              <div style={{ fontSize: 28, marginTop: 12, lineHeight: 1.3, fontWeight: 600 }}>
                {e.label}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const ComparisonScene = ({
  data,
  theme,
}: {
  data: SceneDataOf<'comparison'>;
  theme: Theme;
}) => {
  const { frame, fps } = useClock();
  const c = palette(theme);
  const side = (s: SceneDataOf<'comparison'>['left'], i: number) => {
    const k = pop(frame, fps, 10 + i * 8, 14);
    return (
      <div
        style={{
          flex: 1,
          transform: `translateX(${(1 - k) * (i ? 260 : -260)}px)`,
          opacity: Math.min(1, k * 1.5),
        }}
      >
        <Card c={c} style={{ height: '100%', padding: '30px 36px' }}>
          <Pill bg={seriesColor(c, i)} fg="#FFFFFF" style={{ fontSize: 32 }}>
            {s.title}
          </Pill>
          {s.points.map((p, j) => (
            <Rise key={j} delay={24 + i * 8 + j * 10}>
              <div
                style={{ display: 'flex', gap: 18, marginTop: 26, fontSize: 32, lineHeight: 1.35 }}
              >
                <div
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: '50%',
                    background: seriesColor(c, i),
                    marginTop: 14,
                    flex: 'none',
                  }}
                />
                {p}
              </div>
            </Rise>
          ))}
        </Card>
      </div>
    );
  };
  const vs = pop(frame, fps, 26, 9);
  return (
    <div>
      <Heading c={c}>{data.heading}</Heading>
      <div style={{ display: 'flex', gap: 70, marginTop: 44, position: 'relative', height: 560 }}>
        {side(data.left, 0)}
        {side(data.right, 1)}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '42%',
            width: 96,
            height: 96,
            marginLeft: -48,
            borderRadius: '50%',
            background: c.primary,
            color: c.onPrimary,
            fontSize: 34,
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transform: `scale(${vs}) rotate(${(1 - vs) * -90}deg)`,
          }}
        >
          vs
        </div>
      </div>
    </div>
  );
};

export const CheckpointScene = ({
  data,
  theme,
}: {
  data: SceneDataOf<'checkpoint'>;
  theme: Theme;
}) => {
  const { frame, fps, durationInFrames } = useClock();
  const c = palette(theme);
  const bubble = pop(frame, fps, 14, 11);
  const hintAt = Math.round(durationInFrames * 0.45);
  return (
    <div style={{ display: 'flex', alignItems: 'center', height: '100%', gap: 40 }}>
      <Pop delay={2}>
        <IllustrationBox name="person" size={360} c={c} t={frame} />
      </Pop>
      <div style={{ flex: 1 }}>
        <div style={{ transform: `scale(${bubble})`, transformOrigin: 'left bottom' }}>
          <Card
            c={c}
            style={{
              fontSize: 52,
              fontWeight: 800,
              lineHeight: 1.2,
              padding: '36px 44px',
              position: 'relative',
            }}
          >
            <div
              style={{
                fontSize: 26,
                color: c.accent,
                letterSpacing: 3,
                textTransform: 'uppercase',
                marginBottom: 12,
              }}
            >
              Faz sentido?
            </div>
            {data.question}
            <div
              style={{
                position: 'absolute',
                left: -26,
                bottom: 40,
                width: 0,
                height: 0,
                borderTop: '18px solid transparent',
                borderBottom: '18px solid transparent',
                borderRight: `28px solid ${c.surface}`,
              }}
            />
          </Card>
        </div>
        {data.hint ? (
          <Rise delay={hintAt}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 20,
                marginTop: 34,
                fontSize: 32,
                color: c.muted,
              }}
            >
              <IllustrationBox name="idea" size={70} c={c} t={frame} />
              {data.hint}
            </div>
          </Rise>
        ) : null}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- arquitetura

type Node = SceneDataOf<'system'>['nodes'][number];
type Step = SceneDataOf<'system'>['steps'][number];
type Pt = { x: number; y: number };

const KIND_RANK: Record<Node['kind'], number> = {
  person: 0,
  app: 0,
  service: 1,
  queue: 2,
  gateway: 2,
  database: 3,
  provider: 3,
  external: 3,
};

/** Colunas pela profundidade nas ligações (quem chama fica à esquerda); sem ligações, pelo tipo. */
export const layoutSystem = (
  nodes: Node[],
  edges: { from: string; to: string }[],
  top: number,
): Map<string, Pt> => {
  const depth = new Map(nodes.map((n) => [n.id, edges.length ? 0 : KIND_RANK[n.kind]]));
  for (let it = 0; it < nodes.length; it++)
    for (const e of edges) {
      const d = (depth.get(e.from) ?? 0) + 1;
      if (d > (depth.get(e.to) ?? 0) && d < nodes.length) depth.set(e.to, d);
    }
  const used = [...new Set(depth.values())].sort((a, b) => a - b);
  const cols = used.map((d) => nodes.filter((n) => depth.get(n.id) === d));
  const pos = new Map<string, Pt>();
  const left = 150;
  const right = BOX.w - 150;
  const bottom = BOX.h - 70;
  cols.forEach((col, ci) => {
    const x = cols.length === 1 ? BOX.w / 2 : left + ((right - left) * ci) / (cols.length - 1);
    col.forEach((n, ri) => {
      const y = top + ((bottom - top) * (ri + 0.5)) / col.length;
      pos.set(n.id, { x, y });
    });
  });
  return pos;
};

const CARRY_ICON: Record<Step['carry'], IconName> = {
  request: 'message',
  credential: 'badge',
  response: 'response',
  data: 'document',
  money: 'coin',
  key: 'key',
};

const NODE_R = 60;

const curve = (a: Pt, b: Pt) => {
  const dir = b.x >= a.x ? 1 : -1;
  const sameCol = Math.abs(b.x - a.x) < 1;
  const p0 = sameCol
    ? { x: a.x, y: a.y + Math.sign(b.y - a.y) * NODE_R }
    : { x: a.x + dir * NODE_R, y: a.y };
  const p3 = sameCol
    ? { x: b.x, y: b.y - Math.sign(b.y - a.y) * NODE_R }
    : { x: b.x - dir * NODE_R, y: b.y };
  const L = Math.abs(p3.x - p0.x) * 0.5;
  const c1 = sameCol ? { x: p0.x + 60, y: p0.y } : { x: p0.x + dir * L, y: p0.y };
  const c2 = sameCol ? { x: p3.x + 60, y: p3.y } : { x: p3.x - dir * L, y: p3.y };
  const at = (t: number): Pt => {
    const u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p3.y,
    };
  };
  return { d: `M ${p0.x} ${p0.y} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${p3.x} ${p3.y}`, at };
};

export const SystemScene = ({ data, theme }: { data: SceneDataOf<'system'>; theme: Theme }) => {
  const { frame, fps, durationInFrames } = useClock();
  const c = palette(theme);
  const edges = [
    ...data.links,
    ...data.steps.filter((s) => !data.links.some((l) => l.from === s.to && l.to === s.from)),
  ];
  const uniq = edges.filter(
    (e, i) =>
      edges.findIndex(
        (x) => (x.from === e.from && x.to === e.to) || (x.from === e.to && x.to === e.from),
      ) === i,
  );
  const pos = layoutSystem(data.nodes, uniq, data.heading ? 130 : 20);
  // Os componentes entram depressa: o tempo da Cena é dos passos.
  const at = (i: number) => 8 + i * 9;
  const linksIn = at(data.nodes.length - 1) + 12;

  // Os passos ocupam do fim das entradas até quase o fim da Cena.
  const s0 = Math.max(linksIn + 20, Math.round(durationInFrames * 0.32));
  const s1 = durationInFrames - 20;
  const per = data.steps.length ? (s1 - s0) / data.steps.length : 0;
  const stepIdx = per ? Math.floor((frame - s0) / per) : -1;
  const active = stepIdx >= 0 && stepIdx < data.steps.length ? data.steps[stepIdx]! : null;
  const stepT = active ? ramp(frame - s0 - stepIdx * per, per * 0.12, per * 0.78) : 0;
  const arrived = active ? ramp(frame - s0 - stepIdx * per, per * 0.78, per * 0.95) : 0;
  const gatewayTurns = per ? Math.max(0, Math.min(data.steps.length, (frame - s0) / per)) : 0;

  return (
    <div>
      {data.heading ? <Heading c={c}>{data.heading}</Heading> : null}
      <svg
        width={BOX.w}
        height={BOX.h}
        style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}
      >
        {uniq.map((e, i) => {
          const a = pos.get(e.from)!;
          const b = pos.get(e.to)!;
          const { d } = curve(a, b);
          const on =
            active &&
            ((active.from === e.from && active.to === e.to) ||
              (active.from === e.to && active.to === e.from));
          return (
            <path
              key={i}
              d={d}
              fill="none"
              stroke={on ? c.primary : c.line}
              strokeWidth={on ? 8 : 7}
              strokeLinecap="round"
              strokeDasharray="1 16"
              strokeDashoffset={-frame * 1.2}
              opacity={
                ramp(frame, linksIn + i * 4, linksIn + i * 4 + 14) * (on || !active ? 1 : 0.6)
              }
            />
          );
        })}
        {data.nodes.map((n, i) => {
          const p = pos.get(n.id)!;
          const k = pop(frame, fps, at(i));
          const sending = active?.from === n.id ? Math.sin(stepT * Math.PI) * 0.08 : 0;
          const ring = active?.to === n.id && arrived > 0 && arrived < 1 ? arrived : 0;
          const name: IconName = n.kind;
          return (
            <g key={n.id} transform={`translate(${p.x} ${p.y + Math.sin(frame / 18 + i) * 4})`}>
              {ring ? (
                <circle
                  r={NODE_R + 30 * ring}
                  fill="none"
                  stroke={c.accent}
                  strokeWidth={5}
                  opacity={1 - ring}
                />
              ) : null}
              <g transform={`scale(${k * (1 + sending)})`}>
                <circle r={NODE_R} fill={c.soft} />
                <g
                  transform={`scale(${n.kind === 'provider' || n.kind === 'gateway' ? 0.68 : 0.76})`}
                >
                  <Illustration
                    name={name}
                    c={c}
                    color={
                      n.kind === 'service'
                        ? seriesColor(c, i)
                        : n.kind === 'provider'
                          ? c.surface
                          : undefined
                    }
                    t={frame + i * 9}
                    dial={gatewayTurns * 120}
                    light={c.ok}
                  />
                </g>
              </g>
            </g>
          );
        })}
        {active && stepT > 0 && stepT < 1
          ? (() => {
              const { at: pt } = curve(pos.get(active.from)!, pos.get(active.to)!);
              const q = pt(stepT);
              return (
                <g
                  transform={`translate(${q.x} ${q.y - 8}) rotate(${Math.sin(stepT * 10) * 6}) scale(0.8)`}
                >
                  <circle r={60} fill={c.bg} opacity={0.75} />
                  <Illustration name={CARRY_ICON[active.carry]} c={c} t={frame} />
                </g>
              );
            })()
          : null}
      </svg>
      {data.nodes.map((n, i) => {
        const p = pos.get(n.id)!;
        const k = pop(frame, fps, at(i) + 6);
        return (
          <div
            key={n.id}
            style={{
              position: 'absolute',
              left: p.x - 160,
              width: 320,
              top: p.y + NODE_R + 8,
              textAlign: 'center',
              transform: `scale(${k})`,
            }}
          >
            <Pill bg={c.primary} fg={c.onPrimary} style={{ fontSize: 24, padding: '4px 18px' }}>
              {n.label}
            </Pill>
            {n.role ? (
              <div style={{ fontSize: 20, color: c.muted, marginTop: 4 }}>{n.role}</div>
            ) : null}
          </div>
        );
      })}
      {active && stepT > 0 && stepT < 1
        ? (() => {
            const a = pos.get(active.from)!;
            const b = pos.get(active.to)!;
            const q = curve(a, b).at(stepT);
            return (
              <div
                style={{
                  position: 'absolute',
                  left: q.x - 220,
                  width: 440,
                  top: q.y - 92,
                  textAlign: 'center',
                  transform: `scale(${Math.min(1, stepT * 6)})`,
                }}
              >
                <Pill
                  bg={c.accent}
                  fg={c.onAccent}
                  style={{ fontSize: 26, padding: '6px 18px', boxShadow: `0 5px 0 ${c.shadow}` }}
                >
                  {active.label}
                </Pill>
              </div>
            );
          })()
        : null}
    </div>
  );
};

// ---------------------------------------------------------------- demo da aplicação real

export const DemoScene = ({ data, theme }: { data: SceneDataOf<'demo'>; theme: Theme }) => {
  const { frame, fps, durationInFrames } = useClock();
  const c = palette(theme);
  const k = pop(frame, fps, 6, 14);
  const W = 1360;
  const H = 700;
  const bar = 54;
  const zoom = 1 + 0.05 * ramp(frame, 0, durationInFrames);
  const shown = data.callouts.filter((co) => frame >= co.atSec * fps);
  const current = shown[shown.length - 1];
  return (
    <div>
      <Rise>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <Pill bg={c.accent} fg={c.onAccent} style={{ fontSize: 24 }}>
            Na aplicação
          </Pill>
          <span style={{ fontSize: 40, fontWeight: 800 }}>{data.heading}</span>
        </div>
      </Rise>
      <div
        style={{
          position: 'absolute',
          left: (BOX.w - W) / 2,
          top: 100,
          width: W,
          height: H,
          borderRadius: 22,
          overflow: 'hidden',
          background: c.surface,
          boxShadow: `0 14px 0 ${c.shadow}`,
          transform: `scale(${0.8 + 0.2 * k}) translateY(${(1 - k) * 80}px)`,
          opacity: Math.min(1, k * 1.5),
        }}
      >
        <div
          style={{
            height: bar,
            background: c.primary,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '0 22px',
          }}
        >
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                width: 14,
                height: 14,
                borderRadius: '50%',
                background: c.onPrimary,
                opacity: 0.5,
              }}
            />
          ))}
          <div
            style={{
              marginLeft: 18,
              flex: 1,
              height: 32,
              borderRadius: 16,
              background: c.surface,
              opacity: 0.92,
              color: c.muted,
              fontSize: 20,
              display: 'flex',
              alignItems: 'center',
              padding: '0 18px',
            }}
          >
            {data.url ?? ''}
          </div>
        </div>
        <div
          style={{
            position: 'relative',
            width: W,
            height: H - bar,
            overflow: 'hidden',
            background: c.soft,
          }}
        >
          {data.clip ? (
            <OffthreadVideo
              src={data.clip}
              muted
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: `scale(${zoom})`,
              }}
            />
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100%',
                gap: 20,
              }}
            >
              <IllustrationBox name="app" size={260} c={c} t={frame} />
              <div style={{ fontSize: 28, color: c.muted }}>A gravação do Tour aparece aqui</div>
            </div>
          )}
          {current
            ? (() => {
                const kk = pop(frame, fps, Math.round(current.atSec * fps), 11);
                const x = current.x * W;
                const y = current.y * (H - bar);
                const pulse = (frame % 30) / 30;
                const right = current.x < 0.6;
                return (
                  <>
                    <div
                      style={{
                        position: 'absolute',
                        left: x - 30,
                        top: y - 30,
                        width: 60,
                        height: 60,
                        borderRadius: '50%',
                        border: `6px solid ${c.accent}`,
                        transform: `scale(${kk * (1 + pulse * 0.6)})`,
                        opacity: 1 - pulse,
                      }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        left: right ? x + 40 : undefined,
                        right: right ? undefined : W - x + 40,
                        top: y - 34,
                        maxWidth: 460,
                        transform: `scale(${kk})`,
                        transformOrigin: right ? 'left center' : 'right center',
                      }}
                    >
                      <Pill
                        bg={c.accent}
                        fg={c.onAccent}
                        style={{
                          fontSize: 28,
                          padding: '12px 24px',
                          boxShadow: `0 6px 0 ${c.shadow}`,
                        }}
                      >
                        {current.text}
                      </Pill>
                    </div>
                  </>
                );
              })()
            : null}
        </div>
      </div>
    </div>
  );
};
