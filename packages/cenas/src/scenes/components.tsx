import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { IconName, SceneDataOf, Theme } from '../schemas.js';
import { Icon, ink, mixHex, seriesColors } from './icons.js';

// Estilo "motion design leve" (ADR 0021): formas chapadas, molas com balanço, ilustrações da
// Biblioteca ICONS, tudo pintado com a Identidade visual.

// ---------------------------------------------------------------- primitivas

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Mola com balanço, a partir de `delay` frames. */
const useBounce = (delay = 0, damping = 11) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({
    frame: frame - delay,
    fps,
    config: { damping, stiffness: 140, mass: 0.8 },
  });
};

/** Distribui as entradas dos itens ao longo da primeira metade da Cena, acompanhando a narração. */
const useStagger = (count: number) => {
  const { durationInFrames } = useVideoConfig();
  const window = Math.max(20, Math.min(durationInFrames * 0.55, count * 40));
  return (i: number) => Math.round(12 + (window / Math.max(count, 1)) * i);
};

/** Entra pulando: sobe, cresce e aparece. */
const Enter = ({
  delay = 0,
  children,
  style,
}: {
  delay?: number;
  children: ReactNode;
  style?: CSSProperties;
}) => {
  const k = useBounce(delay);
  return (
    <div
      style={{
        opacity: Math.min(1, k * 1.5),
        transform: `translateY(${(1 - k) * 40}px) scale(${0.92 + 0.08 * k})`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

// Ícones desenhados para viajar numa chamada (Cena system) são pequenos; sozinhos, crescem.
const ALONE: Partial<Record<IconName, number>> = { key: 2, coin: 2.6, badge: 1.5, envelope: 1.7 };

/** Uma ilustração da Biblioteca que entra com mola e flutua devagar. */
const Art = ({
  name,
  size,
  body,
  theme,
  delay = 0,
}: {
  name: IconName;
  size: number;
  body: string;
  theme: Theme;
  delay?: number;
}) => {
  const frame = useCurrentFrame();
  const k = useBounce(delay);
  return (
    <svg
      width={size}
      height={size}
      viewBox="-70 -70 140 140"
      style={{ overflow: 'visible', flex: 'none' }}
    >
      <g
        transform={`translate(0 ${Math.sin(frame / 12 + delay) * 3}) scale(${k * (ALONE[name] ?? 1)})`}
      >
        <Icon name={name} body={body} accent={theme.accent} t={frame} />
      </g>
    </svg>
  );
};

/** Bolinha numerada, na cor da série. */
const Dot = ({ n, color, size = 64 }: { n: number; color: string; size?: number }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: size / 2,
      background: color,
      color: ink(color),
      fontSize: size * 0.45,
      fontWeight: 800,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flex: 'none',
    }}
  >
    {n}
  </div>
);

const Pill = ({ color, children }: { color: string; children: ReactNode }) => (
  <span
    style={{
      display: 'inline-block',
      background: color,
      color: ink(color),
      borderRadius: 999,
      padding: '10px 28px',
      fontSize: 28,
      fontWeight: 700,
    }}
  >
    {children}
  </span>
);

export const Heading = ({ theme, children }: { theme: Theme; children: ReactNode }) => {
  const line = useBounce(8, 14);
  return (
    <Enter>
      <h1
        style={{ fontSize: 64, fontWeight: 800, margin: 0, color: theme.text, letterSpacing: -1 }}
      >
        {children}
      </h1>
      <div
        style={{
          width: 140 * line,
          height: 10,
          background: theme.primary,
          borderRadius: 5,
          marginTop: 18,
        }}
      />
    </Enter>
  );
};

export const Frame = ({
  theme,
  section,
  children,
}: {
  theme: Theme;
  section: string | null;
  children: ReactNode;
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const fade = interpolate(
    frame,
    [0, 8, durationInFrames - 8, durationInFrames],
    [0, 1, 1, 0],
    clamp,
  );
  const a = useBounce(0, 20);
  const b = useBounce(6, 20);
  return (
    <AbsoluteFill
      style={{ background: theme.background, fontFamily: theme.fontFamily, color: theme.text }}
    >
      {/* Manchas chapadas da marca, crescendo com mola e boiando. */}
      <svg width={1920} height={1080} style={{ position: 'absolute' }}>
        <circle
          cx={1700}
          cy={130 + Math.sin(frame / 40) * 10}
          r={300 * a}
          fill={theme.primary}
          opacity={0.14}
        />
        <circle
          cx={140}
          cy={1000 + Math.sin(frame / 50 + 1) * 10}
          r={220 * b}
          fill={theme.accent}
          opacity={0.12}
        />
      </svg>
      <AbsoluteFill style={{ padding: '110px 140px', opacity: fade }}>{children}</AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          left: 140,
          bottom: 56,
          display: 'flex',
          gap: 18,
          alignItems: 'center',
          color: theme.muted,
          fontSize: 24,
        }}
      >
        {theme.logoUrl ? (
          <img src={theme.logoUrl} style={{ height: 34 }} />
        ) : (
          <strong style={{ color: theme.text }}>{theme.organization}</strong>
        )}
        {section ? <span>· {section}</span> : null}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0,
          bottom: 0,
          height: 8,
          borderRadius: '0 4px 4px 0',
          background: theme.accent,
          width: `${(frame / durationInFrames) * 100}%`,
        }}
      />
    </AbsoluteFill>
  );
};

/** Cartão chapado, com sombra sólida embaixo (sem borda nem desfoque). */
const Card = ({
  theme,
  children,
  style,
}: {
  theme: Theme;
  children: ReactNode;
  style?: CSSProperties;
}) => (
  <div
    style={{
      background: theme.surface,
      borderRadius: 28,
      padding: '28px 36px',
      boxShadow: `0 10px 0 ${mixHex(theme.surface, '#000000', 0.3)}`,
      ...style,
    }}
  >
    {children}
  </div>
);

// ---------------------------------------------------------------- Cenas

export const TitleScene = ({ data, theme }: { data: SceneDataOf<'title'>; theme: Theme }) => {
  const colors = seriesColors(theme, Math.max(data.icons.length, 1));
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        textAlign: 'center',
        height: '100%',
        gap: 28,
      }}
    >
      {data.kicker ? (
        <Enter>
          <Pill color={theme.primary}>{data.kicker}</Pill>
        </Enter>
      ) : null}
      <Enter delay={8}>
        <h1
          style={{
            fontSize: 104,
            lineHeight: 1.05,
            margin: 0,
            fontWeight: 800,
            letterSpacing: -2,
            maxWidth: 1500,
          }}
        >
          {data.title}
        </h1>
      </Enter>
      {data.subtitle ? (
        <Enter delay={16}>
          <p style={{ fontSize: 40, color: theme.muted, maxWidth: 1300, margin: 0 }}>
            {data.subtitle}
          </p>
        </Enter>
      ) : null}
      {data.icons.length ? (
        <div style={{ display: 'flex', gap: 80, marginTop: 30 }}>
          {data.icons.map((icon, i) => (
            <Art
              key={i}
              name={icon}
              size={190}
              body={colors[i]!}
              theme={theme}
              delay={26 + i * 8}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
};

export const DefinitionScene = ({
  data,
  theme,
}: {
  data: SceneDataOf<'definition'>;
  theme: Theme;
}) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 80, height: '100%' }}>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 40, flex: 1 }}>
      <Enter>
        <div style={{ fontSize: 96, fontWeight: 800, color: theme.text }}>{data.term}</div>
      </Enter>
      {data.aliases.length ? (
        <Enter delay={10} style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <span style={{ color: theme.muted, fontSize: 30, alignSelf: 'center' }}>
            também chamado de
          </span>
          {data.aliases.map((a, i) => (
            <Pill key={a} color={seriesColors(theme, data.aliases.length)[i]!}>
              {a}
            </Pill>
          ))}
        </Enter>
      ) : null}
      <Enter delay={20}>
        <Card
          theme={theme}
          style={{
            borderLeft: `14px solid ${theme.accent}`,
            fontSize: 46,
            lineHeight: 1.35,
          }}
        >
          {data.definition}
        </Card>
      </Enter>
    </div>
    {data.icon ? (
      <Art name={data.icon} size={420} body={theme.primary} theme={theme} delay={14} />
    ) : null}
  </div>
);

export const SlideScene = ({ data, theme }: { data: SceneDataOf<'slide'>; theme: Theme }) => {
  const at = useStagger(data.points.length);
  const colors = seriesColors(theme, data.points.length);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 56 }}>
      <Heading theme={theme}>{data.heading}</Heading>
      <div style={{ display: 'flex', alignItems: 'center', gap: 60 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28, flex: 1 }}>
          {data.points.map((p, i) => (
            <Enter
              key={i}
              delay={at(i)}
              style={{ display: 'flex', gap: 30, alignItems: 'center', fontSize: 44 }}
            >
              <Dot n={i + 1} color={colors[i]!} />
              <span style={{ lineHeight: 1.3 }}>{p}</span>
            </Enter>
          ))}
        </div>
        {data.icon ? (
          <Art name={data.icon} size={380} body={theme.primary} theme={theme} delay={10} />
        ) : null}
      </div>
    </div>
  );
};

export const FlowScene = ({ data, theme }: { data: SceneDataOf<'flow'>; theme: Theme }) => {
  const at = useStagger(data.steps.length);
  const frame = useCurrentFrame();
  const colors = seriesColors(theme, data.steps.length);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 80 }}>
      <Heading theme={theme}>{data.heading}</Heading>
      <div style={{ display: 'flex', alignItems: 'stretch' }}>
        {data.steps.map((s, i) => {
          const arrow = interpolate(frame, [at(i) + 6, at(i) + 20], [0, 1], clamp);
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
              <Enter delay={at(i)} style={{ flex: 1, height: '100%' }}>
                <Card
                  theme={theme}
                  style={{
                    height: '100%',
                    minHeight: 300,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    textAlign: 'center',
                    gap: 16,
                    padding: '28px 24px',
                  }}
                >
                  {s.icon ? (
                    <Art
                      name={s.icon}
                      size={130}
                      body={colors[i]!}
                      theme={theme}
                      delay={at(i) + 4}
                    />
                  ) : (
                    <Dot n={i + 1} color={colors[i]!} size={80} />
                  )}
                  <div style={{ fontSize: 34, fontWeight: 800 }}>{s.label}</div>
                  {s.detail ? (
                    <div style={{ fontSize: 25, color: theme.muted, lineHeight: 1.35 }}>
                      {s.detail}
                    </div>
                  ) : null}
                </Card>
              </Enter>
              {i < data.steps.length - 1 ? (
                <svg width={64} height={40} viewBox="0 0 64 40" style={{ flex: 'none' }}>
                  <path
                    d="M 8 20 H 52 M 40 8 L 54 20 L 40 32"
                    fill="none"
                    stroke={theme.accent}
                    strokeWidth={8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pathLength={1}
                    strokeDasharray={1}
                    strokeDashoffset={1 - arrow}
                  />
                </svg>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const TableScene = ({ data, theme }: { data: SceneDataOf<'table'>; theme: Theme }) => {
  const at = useStagger(data.rows.length);
  const cols = `repeat(${data.columns.length}, 1fr)`;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 56 }}>
      <Heading theme={theme}>{data.heading}</Heading>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Enter
          delay={4}
          style={{
            display: 'grid',
            gridTemplateColumns: cols,
            background: theme.primary,
            color: ink(theme.primary),
            borderRadius: 22,
            fontSize: 30,
            fontWeight: 800,
          }}
        >
          {data.columns.map((c) => (
            <div key={c} style={{ padding: '20px 32px' }}>
              {c}
            </div>
          ))}
        </Enter>
        {data.rows.map((r, i) => (
          <Enter key={i} delay={at(i)}>
            <Card
              theme={theme}
              style={{
                display: 'grid',
                gridTemplateColumns: cols,
                padding: 0,
                fontSize: 30,
                boxShadow: `0 6px 0 ${mixHex(theme.surface, '#000000', 0.3)}`,
              }}
            >
              {data.columns.map((_c, j) => (
                <div
                  key={j}
                  style={{
                    padding: '20px 32px',
                    color: j === 0 ? theme.text : theme.muted,
                    fontWeight: j === 0 ? 700 : 400,
                  }}
                >
                  {r[j] ?? ''}
                </div>
              ))}
            </Card>
          </Enter>
        ))}
      </div>
    </div>
  );
};

export const TimelineScene = ({ data, theme }: { data: SceneDataOf<'timeline'>; theme: Theme }) => {
  const at = useStagger(data.events.length);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const colors = seriesColors(theme, data.events.length);
  const line = interpolate(frame, [8, at(data.events.length - 1) + 20], [0, 100], clamp);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 120 }}>
      <Heading theme={theme}>{data.heading}</Heading>
      <div style={{ position: 'relative' }}>
        <div
          style={{
            position: 'absolute',
            top: 24,
            left: 0,
            height: 10,
            width: `${line}%`,
            background: `${theme.muted}55`,
            borderRadius: 5,
          }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          {data.events.map((e, i) => {
            const pop = spring({
              frame: frame - at(i),
              fps,
              config: { damping: 9, stiffness: 160, mass: 0.7 },
            });
            return (
              <div
                key={i}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 18,
                  paddingRight: 24,
                }}
              >
                <div
                  style={{
                    width: 58,
                    height: 58,
                    borderRadius: 29,
                    background: colors[i],
                    border: `8px solid ${theme.background}`,
                    transform: `scale(${pop})`,
                  }}
                />
                <Enter delay={at(i) + 4}>
                  <div style={{ fontSize: 28, color: colors[i], fontWeight: 800 }}>{e.when}</div>
                  <div style={{ fontSize: 32, lineHeight: 1.3, marginTop: 10 }}>{e.label}</div>
                </Enter>
              </div>
            );
          })}
        </div>
      </div>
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
  const side = (s: SceneDataOf<'comparison'>['left'], color: string, delay: number) => (
    <Enter delay={delay} style={{ flex: 1 }}>
      <Card theme={theme} style={{ height: '100%', paddingTop: s.icon ? 20 : 34 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 24 }}>
          {s.icon ? (
            <Art name={s.icon} size={110} body={color} theme={theme} delay={delay + 6} />
          ) : null}
          <Pill color={color}>{s.title}</Pill>
        </div>
        {s.points.map((p, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              gap: 18,
              fontSize: 32,
              lineHeight: 1.35,
              marginBottom: 18,
            }}
          >
            <span
              style={{
                width: 16,
                height: 16,
                borderRadius: 8,
                background: color,
                flex: 'none',
                marginTop: 14,
              }}
            />
            {p}
          </div>
        ))}
      </Card>
    </Enter>
  );
  const vs = useBounce(16, 8);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 56 }}>
      <Heading theme={theme}>{data.heading}</Heading>
      <div style={{ display: 'flex', gap: 40, alignItems: 'stretch' }}>
        {side(data.left, theme.primary, 8)}
        <div
          style={{
            alignSelf: 'center',
            width: 90,
            height: 90,
            borderRadius: 45,
            background: theme.surface,
            color: theme.muted,
            fontSize: 34,
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transform: `scale(${vs}) rotate(${(1 - vs) * -90}deg)`,
            flex: 'none',
          }}
        >
          vs
        </div>
        {side(data.right, seriesColors(theme, 2)[1]!, 24)}
      </div>
    </div>
  );
};

export const CheckpointScene = ({
  data,
  theme,
  label,
}: {
  data: SceneDataOf<'checkpoint'>;
  theme: Theme;
  label: string;
}) => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      height: '100%',
      gap: 36,
      textAlign: 'center',
    }}
  >
    <Art name="bubble" size={200} body={theme.primary} theme={theme} />
    <Enter delay={6}>
      <Pill color={theme.accent}>{label}</Pill>
    </Enter>
    <Enter delay={12}>
      <div style={{ fontSize: 68, fontWeight: 800, maxWidth: 1400, lineHeight: 1.2 }}>
        {data.question}
      </div>
    </Enter>
    {data.hint ? (
      <Enter delay={20}>
        <div style={{ fontSize: 34, color: theme.muted, maxWidth: 1300 }}>{data.hint}</div>
      </Enter>
    ) : null}
  </div>
);
