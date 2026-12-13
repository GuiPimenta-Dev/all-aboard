import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { SceneDataOf, Theme } from '../schemas.js';

// ---------------------------------------------------------------- primitivas

/** Entrada suave: sobe e aparece, com atraso em frames. */
const useEnter = (delay = 0) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: 200, mass: 0.6 } });
  return {
    opacity: p,
    transform: `translateY(${interpolate(p, [0, 1], [24, 0])}px)`,
  } satisfies CSSProperties;
};

/** Distribui as entradas dos itens ao longo da primeira metade da Cena, acompanhando a narração. */
const useStagger = (count: number) => {
  const { durationInFrames } = useVideoConfig();
  const window = Math.max(20, Math.min(durationInFrames * 0.55, count * 40));
  return (i: number) => Math.round(12 + (window / Math.max(count, 1)) * i);
};

const Enter = ({
  delay = 0,
  children,
  style,
}: {
  delay?: number;
  children: ReactNode;
  style?: CSSProperties;
}) => {
  const s = useEnter(delay);
  return <div style={{ ...s, ...style }}>{children}</div>;
};

const Heading = ({ theme, children }: { theme: Theme; children: ReactNode }) => (
  <Enter>
    <h1 style={{ fontSize: 64, fontWeight: 700, margin: 0, color: theme.text, letterSpacing: -1 }}>
      {children}
    </h1>
    <div
      style={{ width: 120, height: 6, background: theme.primary, borderRadius: 3, marginTop: 20 }}
    />
  </Enter>
);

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
  const fade = interpolate(frame, [0, 8, durationInFrames - 8, durationInFrames], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(1200px 700px at 85% -10%, ${theme.primary}33, transparent), ${theme.background}`,
        fontFamily: theme.fontFamily,
        color: theme.text,
      }}
    >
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
          height: 6,
          background: theme.accent,
          width: `${(frame / durationInFrames) * 100}%`,
        }}
      />
    </AbsoluteFill>
  );
};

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
      borderRadius: 24,
      padding: '28px 36px',
      border: `1px solid ${theme.muted}22`,
      ...style,
    }}
  >
    {children}
  </div>
);

// ---------------------------------------------------------------- Cenas

export const TitleScene = ({ data, theme }: { data: SceneDataOf<'title'>; theme: Theme }) => (
  <div
    style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', height: '100%' }}
  >
    {data.kicker ? (
      <Enter>
        <div
          style={{
            color: theme.accent,
            fontSize: 34,
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: 4,
          }}
        >
          {data.kicker}
        </div>
      </Enter>
    ) : null}
    <Enter delay={6}>
      <h1
        style={{
          fontSize: 112,
          lineHeight: 1.05,
          margin: '24px 0',
          fontWeight: 800,
          letterSpacing: -2,
        }}
      >
        {data.title}
      </h1>
    </Enter>
    {data.subtitle ? (
      <Enter delay={14}>
        <p style={{ fontSize: 42, color: theme.muted, maxWidth: 1400, margin: 0 }}>
          {data.subtitle}
        </p>
      </Enter>
    ) : null}
  </div>
);

export const DefinitionScene = ({
  data,
  theme,
}: {
  data: SceneDataOf<'definition'>;
  theme: Theme;
}) => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      height: '100%',
      gap: 40,
    }}
  >
    <Enter>
      <div style={{ fontSize: 96, fontWeight: 800, color: theme.text }}>{data.term}</div>
    </Enter>
    {data.aliases.length ? (
      <Enter delay={10} style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <span style={{ color: theme.muted, fontSize: 30, alignSelf: 'center' }}>
          também chamado de
        </span>
        {data.aliases.map((a) => (
          <span
            key={a}
            style={{
              background: `${theme.primary}33`,
              color: theme.text,
              borderRadius: 999,
              padding: '10px 26px',
              fontSize: 30,
            }}
          >
            {a}
          </span>
        ))}
      </Enter>
    ) : null}
    <Enter delay={20}>
      <Card
        theme={theme}
        style={{
          borderLeft: `8px solid ${theme.accent}`,
          fontSize: 46,
          lineHeight: 1.35,
          maxWidth: 1500,
        }}
      >
        {data.definition}
      </Card>
    </Enter>
  </div>
);

export const SlideScene = ({ data, theme }: { data: SceneDataOf<'slide'>; theme: Theme }) => {
  const at = useStagger(data.points.length);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 56 }}>
      <Heading theme={theme}>{data.heading}</Heading>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 30 }}>
        {data.points.map((p, i) => (
          <Enter
            key={i}
            delay={at(i)}
            style={{
              display: 'flex',
              gap: 28,
              alignItems: 'baseline',
              fontSize: 46,
              lineHeight: 1.3,
            }}
          >
            <span style={{ color: theme.accent, fontWeight: 800 }}>
              {String(i + 1).padStart(2, '0')}
            </span>
            <span>{p}</span>
          </Enter>
        ))}
      </div>
    </div>
  );
};

export const FlowScene = ({ data, theme }: { data: SceneDataOf<'flow'>; theme: Theme }) => {
  const at = useStagger(data.steps.length);
  const frame = useCurrentFrame();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 90 }}>
      <Heading theme={theme}>{data.heading}</Heading>
      <div style={{ display: 'flex', alignItems: 'stretch', gap: 0 }}>
        {data.steps.map((s, i) => {
          const arrow = interpolate(frame, [at(i) + 6, at(i) + 18], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
              <Enter delay={at(i)} style={{ flex: 1 }}>
                <Card
                  theme={theme}
                  style={{
                    minHeight: 230,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 14,
                    borderTop: `6px solid ${i % 2 ? theme.accent : theme.primary}`,
                  }}
                >
                  <div style={{ fontSize: 22, color: theme.muted }}>Passo {i + 1}</div>
                  <div style={{ fontSize: 38, fontWeight: 700 }}>{s.label}</div>
                  {s.detail ? (
                    <div style={{ fontSize: 26, color: theme.muted, lineHeight: 1.35 }}>
                      {s.detail}
                    </div>
                  ) : null}
                </Card>
              </Enter>
              {i < data.steps.length - 1 ? (
                <div
                  style={{
                    width: 56,
                    display: 'flex',
                    justifyContent: 'center',
                    opacity: arrow,
                    color: theme.accent,
                    fontSize: 52,
                  }}
                >
                  →
                </div>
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
      <Card theme={theme} style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: cols,
            background: `${theme.primary}40`,
            fontSize: 30,
            fontWeight: 700,
          }}
        >
          {data.columns.map((c) => (
            <div key={c} style={{ padding: '22px 32px' }}>
              {c}
            </div>
          ))}
        </div>
        {data.rows.map((r, i) => (
          <Enter
            key={i}
            delay={at(i)}
            style={{
              display: 'grid',
              gridTemplateColumns: cols,
              fontSize: 30,
              borderTop: `1px solid ${theme.muted}22`,
            }}
          >
            {data.columns.map((_c, j) => (
              <div
                key={j}
                style={{ padding: '22px 32px', color: j === 0 ? theme.text : theme.muted }}
              >
                {r[j] ?? ''}
              </div>
            ))}
          </Enter>
        ))}
      </Card>
    </div>
  );
};

export const TimelineScene = ({ data, theme }: { data: SceneDataOf<'timeline'>; theme: Theme }) => {
  const at = useStagger(data.events.length);
  const frame = useCurrentFrame();
  const line = interpolate(frame, [8, at(data.events.length - 1) + 20], [0, 100], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 120 }}>
      <Heading theme={theme}>{data.heading}</Heading>
      <div style={{ position: 'relative' }}>
        <div
          style={{
            position: 'absolute',
            top: 18,
            left: 0,
            height: 6,
            width: `${line}%`,
            background: theme.primary,
            borderRadius: 3,
          }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          {data.events.map((e, i) => (
            <Enter
              key={i}
              delay={at(i)}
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
                  width: 42,
                  height: 42,
                  borderRadius: 21,
                  background: theme.accent,
                  border: `6px solid ${theme.background}`,
                }}
              />
              <div style={{ fontSize: 28, color: theme.accent, fontWeight: 700 }}>{e.when}</div>
              <div style={{ fontSize: 32, lineHeight: 1.3 }}>{e.label}</div>
            </Enter>
          ))}
        </div>
      </div>
    </div>
  );
};

export const CodeScene = ({ data, theme }: { data: SceneDataOf<'code'>; theme: Theme }) => {
  const lines = data.code.split('\n').slice(0, 18);
  const frame = useCurrentFrame();
  const hl = new Set(data.highlight);
  const glow = interpolate(frame, [20, 34], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 44 }}>
      <Heading theme={theme}>{data.heading}</Heading>
      <Enter delay={6}>
        <Card theme={theme} style={{ padding: 0, overflow: 'hidden' }}>
          <div
            style={{
              padding: '16px 32px',
              fontSize: 24,
              color: theme.muted,
              borderBottom: `1px solid ${theme.muted}22`,
              fontFamily: theme.monoFamily,
            }}
          >
            {data.file}
          </div>
          <div
            style={{
              padding: '20px 0',
              fontFamily: theme.monoFamily,
              fontSize: lines.length > 12 ? 26 : 32,
              lineHeight: 1.5,
            }}
          >
            {lines.map((l, i) => {
              const on = hl.has(i + 1);
              return (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    background: on ? `rgba(255,255,255,${0.07 * glow})` : 'transparent',
                    borderLeft: `6px solid ${on ? theme.accent : 'transparent'}`,
                    opacity: hl.size && !on ? 1 - 0.45 * glow : 1,
                  }}
                >
                  <span
                    style={{ width: 80, textAlign: 'right', paddingRight: 28, color: theme.muted }}
                  >
                    {i + 1}
                  </span>
                  <span style={{ whiteSpace: 'pre' }}>{l}</span>
                </div>
              );
            })}
          </div>
        </Card>
      </Enter>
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
  const side = (s: { title: string; points: string[] }, color: string, delay: number) => (
    <Enter delay={delay} style={{ flex: 1 }}>
      <Card theme={theme} style={{ borderTop: `8px solid ${color}`, height: '100%' }}>
        <div style={{ fontSize: 42, fontWeight: 800, marginBottom: 26 }}>{s.title}</div>
        {s.points.map((p, i) => (
          <div
            key={i}
            style={{ fontSize: 32, lineHeight: 1.35, marginBottom: 18, color: theme.text }}
          >
            <span style={{ color }}>●</span> {p}
          </div>
        ))}
      </Card>
    </Enter>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 56 }}>
      <Heading theme={theme}>{data.heading}</Heading>
      <div style={{ display: 'flex', gap: 48, alignItems: 'stretch' }}>
        {side(data.left, theme.primary, 8)}
        <div style={{ alignSelf: 'center', fontSize: 40, color: theme.muted, fontWeight: 700 }}>
          vs
        </div>
        {side(data.right, theme.accent, 24)}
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
}) => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      height: '100%',
      gap: 40,
      textAlign: 'center',
    }}
  >
    <Enter>
      <div
        style={{
          fontSize: 34,
          color: theme.accent,
          fontWeight: 700,
          letterSpacing: 3,
          textTransform: 'uppercase',
        }}
      >
        Faz sentido?
      </div>
    </Enter>
    <Enter delay={8}>
      <div style={{ fontSize: 68, fontWeight: 700, maxWidth: 1400, lineHeight: 1.2 }}>
        {data.question}
      </div>
    </Enter>
    {data.hint ? (
      <Enter delay={18}>
        <div style={{ fontSize: 34, color: theme.muted, maxWidth: 1300 }}>{data.hint}</div>
      </Enter>
    ) : null}
  </div>
);
