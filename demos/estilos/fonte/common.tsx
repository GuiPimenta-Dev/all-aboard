import React from 'react';
import {Easing, interpolate, useCurrentFrame} from 'remotion';

export const FPS = 30, W = 1920, H = 1080, DUR = 1500;
export const FONT = 'Inter, "DejaVu Sans", sans-serif';

const smooth = Easing.bezier(0.45, 0, 0.2, 1);
export const p = (f: number, a: number, b: number, easing = smooth) =>
  interpolate(f, [a, b], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing});
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export type Pt = {x: number; y: number};
export const pos: Record<string, Pt> = {
  lumen: {x: 360, y: 240}, orion: {x: 360, y: 480}, vega: {x: 360, y: 720},
  openai: {x: 1560, y: 340}, anthropic: {x: 1560, y: 620}, asimov: {x: 960, y: 480},
};
export const SVCS = ['lumen', 'orion', 'vega'] as const;
export const PROVS = ['openai', 'anthropic'] as const;
export const PROV_NAME: Record<string, string> = {openai: 'OpenAI', anthropic: 'Anthropic'};
export const QUOTA: Record<string, number> = {lumen: 0.62, orion: 0.35, vega: 0.81};

// Um caminho serviço -> provedor feito de duas cúbicas; hubT=0 vai direto, hubT=1 passa pelo asimov.
type Seg = [Pt, Pt, Pt, Pt];
export const route = (s: string, pr: string, hubT: number, r1 = 62, r2 = 72): Seg[] => {
  const a = pos[s], b = pos[pr];
  const P0 = {x: a.x + r1, y: a.y}, P3 = {x: b.x - r2, y: b.y};
  const dm = {x: (P0.x + P3.x) / 2, y: (P0.y + P3.y) / 2};
  const M = {x: mix(dm.x, pos.asimov.x, hubT), y: mix(dm.y, pos.asimov.y, hubT)};
  const dx = P3.x - P0.x, dy = P3.y - P0.y, len = Math.hypot(dx, dy);
  const tx = mix(dx / len, 1, hubT), ty = mix(dy / len, 0, hubT);
  const L1 = Math.hypot(M.x - P0.x, M.y - P0.y) * 0.5, L2 = Math.hypot(P3.x - M.x, P3.y - M.y) * 0.5;
  return [
    [P0, {x: P0.x + L1, y: P0.y}, {x: M.x - tx * L1, y: M.y - ty * L1}, M],
    [M, {x: M.x + tx * L2, y: M.y + ty * L2}, {x: P3.x - L2, y: P3.y}, P3],
  ];
};
export const toD = (segs: Seg[]) =>
  `M ${segs[0][0].x} ${segs[0][0].y} ` +
  segs.map((s) => `C ${s[1].x} ${s[1].y} ${s[2].x} ${s[2].y} ${s[3].x} ${s[3].y}`).join(' ');
const cub = (s: Seg, t: number): Pt => {
  const u = 1 - t;
  return {
    x: u * u * u * s[0].x + 3 * u * u * t * s[1].x + 3 * u * t * t * s[2].x + t * t * t * s[3].x,
    y: u * u * u * s[0].y + 3 * u * u * t * s[1].y + 3 * u * t * t * s[2].y + t * t * t * s[3].y,
  };
};
export const at = (segs: Seg[], t: number) => (t <= 0.5 ? cub(segs[0], t * 2) : cub(segs[1], (t - 0.5) * 2));
export const quad = (a: Pt, b: Pt, lift: number, t: number): Pt => {
  const c = {x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - lift};
  const u = 1 - t;
  return {x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y};
};

// Legendas (narração silenciosa)
export const ROLE: Record<string, string> = {lumen: 'atendimento ao cliente', orion: 'resumo de campanhas', vega: 'busca interna'};
export const CAPTIONS: [number, number, string][] = [
  [165, 320, 'Três produtos da empresa usam IA: o lumen atende clientes, o orion resume campanhas e o vega faz buscas internas.'],
  [325, 475, 'Se cada um falasse direto com os provedores, seriam seis chaves espalhadas e uma conta de IA sem dono.'],
  [490, 645, 'Por isso existe o asimov, a porta única da empresa para os modelos de linguagem.'],
  [650, 805, 'Ele guarda as chaves e dá a cada produto uma cota de tokens, ou seja, um orçamento de IA.'],
  [820, 960, 'Veja uma chamada do lumen. Primeiro, ele se autentica no asimov com o token do serviço.'],
  [965, 1100, 'O asimov confere se ainda há cota e usa a chave do provedor certo.'],
  [1105, 1255, 'A resposta volta pelo mesmo caminho e o gasto entra na conta do lumen: dá para saber quem gastou o quê.'],
  [1275, 1485, 'Precisa de um LLM? Não fale com o provedor. Fale com o asimov.'],
];
export const Captions: React.FC<{light?: boolean}> = ({light}) => {
  const f = useCurrentFrame();
  const c = CAPTIONS.find(([a, b]) => f >= a && f < b);
  if (!c) return null;
  const o = Math.min(p(f, c[0], c[0] + 8), 1 - p(f, c[1] - 8, c[1]));
  return (
    <div style={{position: 'absolute', left: 0, right: 0, bottom: 40, display: 'flex', justifyContent: 'center', opacity: o}}>
      <div style={{
        fontFamily: FONT, fontSize: 36, fontWeight: 500, lineHeight: 1.35, maxWidth: 1400, textAlign: 'center',
        padding: '14px 28px', borderRadius: 14,
        color: light ? '#22304A' : '#ECECEC',
        background: light ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.55)',
        transform: `translateY(${(1 - o) * 10}px)`,
      }}>{c[2]}</div>
    </div>
  );
};

// Texto "escrito" letra a letra
export const Write: React.FC<{text: string; start: number; dur?: number; style?: React.CSSProperties}> = ({text, start, dur = 30, style}) => {
  const f = useCurrentFrame();
  const n = text.length;
  let idx = 0;
  return (
    <span style={style}>
      {text.split(' ').map((w, wi) => (
        <span key={wi} style={{display: 'inline-block', whiteSpace: 'pre'}}>
          {(w + (wi < text.split(' ').length - 1 ? ' ' : '')).split('').map((ch, i) => {
            const a = start + (idx++ / n) * dur;
            const o = p(f, a, a + 8);
            return <span key={i} style={{opacity: o, display: 'inline-block', whiteSpace: 'pre', transform: `translateY(${(1 - o) * 8}px)`, filter: `blur(${(1 - o) * 3}px)`}}>{ch}</span>;
          })}
        </span>
      ))}
    </span>
  );
};

// ---------- Ilustrações (SVG, centradas em 0,0, ~100 de lado) ----------
export const Server: React.FC<{body: string; dark: string; led: string; blink?: number; eyes?: boolean}> = ({body, dark, led, blink = 0, eyes}) => (
  <g>
    <ellipse cx={0} cy={58} rx={44} ry={7} fill="rgba(0,0,0,0.15)" />
    <rect x={-42} y={-52} width={84} height={106} rx={14} fill={body} />
    {[0, 1, 2].map((i) => (
      <g key={i}>
        <rect x={-30} y={-40 + i * 31} width={60} height={22} rx={6} fill={dark} />
        <circle cx={18} cy={-29 + i * 31} r={4.5} fill={led} opacity={0.5 + 0.5 * Math.abs(Math.sin(blink / 6 + i * 1.7))} />
        <rect x={-22} y={-31 + i * 31} width={22} height={4} rx={2} fill="rgba(255,255,255,0.35)" />
      </g>
    ))}
    {eyes && (<g><circle cx={-12} cy={-70} r={0} /></g>)}
  </g>
);
export const Vault: React.FC<{body: string; dark: string; accent: string; rot?: number; light?: string}> = ({body, dark, accent, rot = 0, light}) => (
  <g>
    <ellipse cx={0} cy={66} rx={58} ry={8} fill="rgba(0,0,0,0.15)" />
    <rect x={-60} y={-60} width={120} height={120} rx={20} fill={body} />
    <rect x={-48} y={-48} width={96} height={96} rx={14} fill="none" stroke={dark} strokeWidth={4} />
    <circle cx={0} cy={0} r={28} fill={dark} />
    <g transform={`rotate(${rot})`}>
      {[0, 120, 240].map((a) => (
        <rect key={a} x={-3.5} y={-36} width={7} height={36} rx={3.5} fill={accent} transform={`rotate(${a})`} />
      ))}
      <circle r={9} fill={accent} />
    </g>
    <circle cx={40} cy={-40} r={6} fill={light ?? accent} />
    {[-30, 30].map((y) => <rect key={y} x={-66} y={y - 9} width={10} height={18} rx={3} fill={dark} />)}
  </g>
);
export const Cloud: React.FC<{body: string; accent: string; spark?: number}> = ({body, accent, spark = 0}) => (
  <g>
    <circle cx={-32} cy={8} r={28} fill={body} />
    <circle cx={2} cy={-14} r={38} fill={body} />
    <circle cx={36} cy={6} r={28} fill={body} />
    <rect x={-60} y={8} width={124} height={32} rx={16} fill={body} />
    <g transform={`translate(2 4) scale(${1 + 0.25 * spark}) rotate(${spark * 45})`}>
      <path d="M0 -22 C 3 -6 6 -3 22 0 C 6 3 3 6 0 22 C -3 6 -6 3 -22 0 C -6 -3 -3 -6 0 -22 Z" fill={accent} />
    </g>
    <circle cx={26} cy={-14} r={4} fill={accent} opacity={0.7} />
  </g>
);
export const Key: React.FC<{color: string; s?: number}> = ({color, s = 1}) => (
  <g transform={`scale(${s})`}>
    <circle cx={-16} cy={0} r={11} fill="none" stroke={color} strokeWidth={7} />
    <path d="M -5 0 H 28 M 18 0 V 9 M 26 0 V 7" stroke={color} strokeWidth={7} strokeLinecap="round" fill="none" />
  </g>
);
export const Badge: React.FC<{body: string; accent: string; s?: number}> = ({body, accent, s = 1}) => (
  <g transform={`scale(${s})`}>
    <rect x={-26} y={-34} width={52} height={68} rx={8} fill={body} />
    <rect x={-8} y={-40} width={16} height={10} rx={3} fill={accent} />
    <circle cx={0} cy={-10} r={10} fill={accent} />
    <rect x={-16} y={8} width={32} height={5} rx={2.5} fill={accent} opacity={0.6} />
    <rect x={-12} y={18} width={24} height={5} rx={2.5} fill={accent} opacity={0.4} />
  </g>
);
export const Envelope: React.FC<{body: string; line: string; s?: number}> = ({body, line, s = 1}) => (
  <g transform={`scale(${s})`}>
    <rect x={-28} y={-20} width={56} height={40} rx={6} fill={body} />
    <path d="M -26 -16 L 0 4 L 26 -16" stroke={line} strokeWidth={4} fill="none" strokeLinejoin="round" />
  </g>
);
export const Bubble: React.FC<{body: string; dot: string; s?: number; t?: number}> = ({body, dot, s = 1, t = 0}) => (
  <g transform={`scale(${s})`}>
    <path d="M -32 -22 H 32 A 10 10 0 0 1 42 -12 V 12 A 10 10 0 0 1 32 22 H -8 L -20 34 L -18 22 H -32 A 10 10 0 0 1 -42 12 V -12 A 10 10 0 0 1 -32 -22 Z" fill={body} />
    {[-16, 0, 16].map((x, i) => <circle key={x} cx={x} cy={0} r={5} fill={dot} opacity={0.4 + 0.6 * Math.abs(Math.sin(t / 5 + i))} />)}
  </g>
);
export const Coin: React.FC<{s?: number}> = ({s = 1}) => (
  <g transform={`scale(${s})`}>
    <circle r={16} fill="#FFC857" />
    <circle r={11} fill="none" stroke="#E0A526" strokeWidth={3} />
    <text y={6} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={15} fill="#B07A10">T</text>
  </g>
);
