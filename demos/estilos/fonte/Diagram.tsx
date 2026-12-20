import React from 'react';
import {AbsoluteFill, interpolate, interpolateColors, useCurrentFrame} from 'remotion';
import {getLength} from '@remotion/paths';
import {
  Badge, Captions, Cloud, Envelope, FONT, Key, PROVS, PROV_NAME, QUOTA, ROLE, SVCS, Server, Vault, Write,
  at, mix, p, pos, route, toD,
} from './common';

// Paleta escura no espírito 3Blue1Brown
const BG = '#0E1014', BLUE = '#58C4DD', TEAL = '#5CD0B3', YELLOW = '#F4D35E', RED = '#FC6255', GREY = '#8A93A3', WHITE = '#ECECEC', GREEN = '#83C167';
const SVC_COLOR: Record<string, string> = {lumen: '#FF8A65', orion: '#B39DDB', vega: TEAL};

const Circ: React.FC<{x: number; y: number; r: number; t: number; color: string; fill?: number; width?: number}> = ({x, y, r, t, color, fill = 0.12, width = 4}) => {
  const C = 2 * Math.PI * r;
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={BG} opacity={t > 0 ? 1 : 0} />
      <circle cx={x} cy={y} r={r} fill={color} opacity={fill * p(t, 0.6, 1, (v) => v)} />
      <circle cx={x} cy={y} r={r} fill="none" stroke={color} strokeWidth={width}
        strokeDasharray={C} strokeDashoffset={C * (1 - t)} transform={`rotate(-90 ${x} ${y})`} strokeLinecap="round" />
    </g>
  );
};

const Label: React.FC<{x: number; y: number; text: string; sub?: string; o: number; color?: string; size?: number}> = ({x, y, text, sub, o, color = WHITE, size = 34}) => (
  <g opacity={o} transform={`translate(0 ${(1 - o) * 10})`}>
    <text x={x} y={y} textAnchor="middle" fontFamily={FONT} fontSize={size} fontWeight={600} fill={color}>{text}</text>
    {sub && <text x={x} y={y + 30} textAnchor="middle" fontFamily={FONT} fontSize={21} fill={GREY}>{sub}</text>}
  </g>
);

const Title: React.FC<{mixed: boolean}> = ({mixed}) => {
  const f = useCurrentFrame();
  const out = 1 - p(f, 128, 150);
  const dots = [[300, 250], [520, 170], [700, 330], [1250, 760], [1480, 880], [1650, 720]];
  const edges = [[0, 1], [1, 2], [3, 4], [4, 5], [3, 5]];
  return (
    <AbsoluteFill style={{opacity: out, alignItems: 'center', justifyContent: 'center'}}>
      <svg width={1920} height={1080} style={{position: 'absolute'}}>
        {edges.map(([a, b], i) => {
          const t = p(f, 10 + i * 6, 40 + i * 6);
          const [x1, y1] = dots[a], [x2, y2] = dots[b];
          return <line key={i} x1={x1} y1={y1} x2={mix(x1, x2, t)} y2={mix(y1, y2, t)} stroke={BLUE} strokeOpacity={0.35} strokeWidth={2.5} />;
        })}
        {dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={9 * p(f, 4 + i * 5, 18 + i * 5)} fill={i % 2 ? YELLOW : BLUE} opacity={0.6} />)}
        {mixed && (
          <g>
            <g transform={`translate(660 830) scale(${0.9 * p(f, 50, 70)})`}><Vault body="#2A3550" dark="#18202F" accent={YELLOW} rot={f * 2} /></g>
            <g transform={`translate(1260 830) scale(${0.9 * p(f, 58, 78)})`}><Cloud body="#E8EEF7" accent={TEAL} spark={Math.sin(f / 8) * 0.3} /></g>
          </g>
        )}
        <line x1={710} y1={600} x2={mix(710, 1210, p(f, 50, 80))} y2={600} stroke={YELLOW} strokeWidth={4} strokeLinecap="round" />
      </svg>
      <div style={{textAlign: 'center', fontFamily: FONT, color: WHITE, marginTop: -60}}>
        <div style={{fontSize: 28, color: BLUE, letterSpacing: 4, textTransform: 'uppercase', marginBottom: 18}}>
          <Write text="Capítulo 3 · Plataforma de IA" start={6} dur={20} />
        </div>
        <div style={{fontSize: 68, fontWeight: 700}}><Write text="Como nossos produtos usam IA" start={16} dur={34} /></div>
      </div>
    </AbsoluteFill>
  );
};

export const Diagram: React.FC<{mixed: boolean}> = ({mixed}) => {
  const f = useCurrentFrame();
  const hubT = p(f, 545, 625);
  const hubDraw = p(f, 492, 532);
  const focus = p(f, 822, 846);
  const shrink = p(f, 1262, 1305);
  const fadeAll = 1 - p(f, 1475, 1500);
  const lineColor = interpolateColors(hubT, [0, 1], [RED, BLUE]);
  const keysIn = p(f, 660, 715);
  const lumenPath = route('lumen', 'anthropic', 1, mixed ? 70 : 62, mixed ? 82 : 72);

  // Linha do tempo da chamada do lumen
  const req1 = p(f, 862, 930), authOk = p(f, 934, 950), quotaHi = p(f, 975, 1000);
  const keyPick = p(f, 1040, 1055), req2 = p(f, 1055, 1100), think = p(f, 1100, 1118);
  const resp1 = p(f, 1118, 1160), resp2 = p(f, 1160, 1200), spent = p(f, 1175, 1205);

  const nodeR = mixed ? 70 : 58;
  const provR = mixed ? 82 : 66;

  const quotaVal = (s: string) => (s === 'lumen' ? QUOTA.lumen + 0.02 * spent : QUOTA[s]);

  return (
    <AbsoluteFill style={{background: BG}}>
      {f < 150 && <Title mixed={mixed} />}
      <AbsoluteFill style={{opacity: fadeAll}}>
        <svg width={1920} height={1080}>
          <defs>
            <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8" /></filter>
          </defs>
          <g transform={`translate(${-470 * shrink + 960} ${60 * shrink + 540}) scale(${1 - 0.36 * shrink}) translate(-960 -540)`}>
            {/* Linhas serviço -> provedor */}
            {SVCS.map((s, i) => PROVS.map((pr, j) => {
              const k = i * 2 + j;
              const d = toD(route(s, pr, hubT, nodeR, provR));
              const L = getLength(d);
              const draw = p(f, 282 + k * 12, 330 + k * 12);
              const dim = s === 'lumen' && pr === 'anthropic' ? 1 : 1 - 0.75 * focus;
              return (
                <g key={k} opacity={dim}>
                  <path d={d} fill="none" stroke={lineColor} strokeWidth={3.5} strokeOpacity={0.85} strokeDasharray={L} strokeDashoffset={L * (1 - draw)} />
                  {hubT > 0.95 && <path d={d} fill="none" stroke={WHITE} strokeOpacity={0.35 * (hubT - 0.95) * 20} strokeWidth={3} strokeDasharray="4 26" strokeDashoffset={-f * 2.2} />}
                </g>
              );
            }))}

            {/* Chaves espalhadas (uma por par serviço/provedor) */}
            {SVCS.map((s, i) => PROVS.map((pr, j) => {
              const k = i * 2 + j;
              const appear = p(f, 362 + k * 7, 378 + k * 7);
              const start = at(route(s, pr, 0, nodeR, provR), 0.2);
              const x = mix(start.x, pos.asimov.x, keysIn), y = mix(start.y, pos.asimov.y, keysIn);
              const o = appear * (1 - p(f, 700, 716));
              const wob = Math.sin(f / 7 + k) * 6 * (1 - keysIn);
              return o > 0 && (
                <g key={k} transform={`translate(${x} ${y - 26}) rotate(${wob}) scale(${0.9 * (1 - 0.5 * keysIn)})`} opacity={o}>
                  <Key color={YELLOW} />
                </g>
              );
            }))}

            {/* Equação no topo */}
            <g fontFamily={FONT} textAnchor="middle">
              <text x={960} y={92} fontSize={40} fill={WHITE} opacity={p(f, 400, 420) * (1 - p(f, 640, 660))}>
                3 produtos × 2 provedores = <tspan fill={RED} fontWeight={700}>6 chaves</tspan>
              </text>
              <text x={960} y={92} fontSize={40} fill={WHITE} opacity={p(f, 720, 740) * (1 - focus)}>
                2 chaves, <tspan fill={BLUE} fontWeight={700}>um só lugar</tspan>
              </text>
              <text x={960} y={140} fontSize={28} fill={GREY} opacity={p(f, 430, 450) * (1 - p(f, 480, 500))}>quem paga a conta de IA?</text>
            </g>

            {/* Chaves guardadas no asimov, uma por provedor */}
            {PROVS.map((pr, j) => {
              const pt = at(route('lumen', pr, 1, nodeR, provR), 0.76);
              const o = p(f, 716 + j * 8, 734 + j * 8) * (pr === 'anthropic' ? 1 : 1 - 0.75 * focus);
              const glow = pr === 'anthropic' ? keyPick * (1 - p(f, 1105, 1125)) : 0;
              return (
                <g key={pr} opacity={o} transform={`translate(${pt.x} ${pt.y - 30}) scale(${0.75 + 0.3 * glow})`}>
                  {glow > 0 && <circle r={30} fill={YELLOW} opacity={0.35 * glow} filter="url(#glow)" />}
                  <Key color={YELLOW} />
                </g>
              );
            })}

            {/* Serviços */}
            {SVCS.map((s, i) => {
              const {x, y} = pos[s];
              const t = p(f, 170 + i * 16, 212 + i * 16);
              const dim = s === 'lumen' ? 1 : 1 - 0.6 * focus;
              const c = mixed ? SVC_COLOR[s] : BLUE;
              return (
                <g key={s} opacity={dim}>
                  <Circ x={x} y={y} r={nodeR} t={t} color={c} />
                  {mixed && <g transform={`translate(${x} ${y + 2}) scale(${0.62 * p(f, 195 + i * 16, 215 + i * 16)})`}><Server body={c} dark="rgba(0,0,0,0.35)" led="#FFFFFF" blink={f + i * 9} /></g>}
                  <Label x={x} y={y + nodeR + 44} text={s} sub={ROLE[s]} o={p(f, 200 + i * 16, 222 + i * 16)} color={mixed ? c : WHITE} />
                </g>
              );
            })}

            {/* Provedores */}
            {PROVS.map((pr, j) => {
              const {x, y} = pos[pr];
              const t = p(f, 236 + j * 16, 276 + j * 16);
              const dim = pr === 'anthropic' ? 1 : 1 - 0.6 * focus;
              const pulse = pr === 'anthropic' ? Math.sin(think * Math.PI) : 0;
              return (
                <g key={pr} opacity={dim}>
                  {pulse > 0 && <circle cx={x} cy={y} r={provR + 24 * pulse} fill="none" stroke={TEAL} strokeWidth={3} opacity={1 - think} />}
                  <Circ x={x} y={y} r={provR} t={t} color={TEAL} />
                  {mixed && <g transform={`translate(${x} ${y + 6}) scale(${0.85 * p(f, 258 + j * 16, 280 + j * 16)})`}><Cloud body="#E8EEF7" accent={TEAL} spark={pulse} /></g>}
                  {!mixed && <text x={x} y={y + 10} textAnchor="middle" fontFamily={FONT} fontSize={30} fill={TEAL} opacity={p(f, 258 + j * 16, 280 + j * 16)}>LLM</text>}
                  <Label x={x} y={y + provR + 44} text={PROV_NAME[pr]} sub="provedor de LLM" o={p(f, 262 + j * 16, 284 + j * 16)} />
                </g>
              );
            })}

            {/* asimov */}
            {hubDraw > 0 && (() => {
              const {x, y} = pos.asimov;
              const R = mixed ? 96 : 88;
              const ring = authOk > 0 && authOk < 1;
              return (
                <g>
                  <Circ x={x} y={y} r={R} t={hubDraw} color={YELLOW} fill={0.14} width={5} />
                  {ring && <circle cx={x} cy={y} r={R + 30 * authOk} fill="none" stroke={GREEN} strokeWidth={4} opacity={1 - authOk} />}
                  {mixed
                    ? <g transform={`translate(${x} ${y}) scale(${0.95 * p(f, 515, 540)})`}><Vault body="#2A3550" dark="#18202F" accent={YELLOW} rot={keysIn * 360 + keyPick * 120} light={authOk > 0 ? GREEN : RED} /></g>
                    : <text x={x} y={y + 12} textAnchor="middle" fontFamily={FONT} fontSize={36} fontWeight={700} fill={YELLOW} opacity={p(f, 515, 540)}>asimov</text>}
                  {mixed && <Label x={x} y={y - R - 22} text="asimov" o={p(f, 520, 545)} color={YELLOW} size={36} />}
                  <text x={x} y={y - R - (mixed ? 74 : 24)} textAnchor="middle" fontFamily={FONT} fontSize={24} fill={GREY} opacity={p(f, 540, 560) * (1 - p(f, 930, 945))}>porta única para LLMs</text>
                  <text x={x} y={y - R - (mixed ? 74 : 24)} textAnchor="middle" fontFamily={FONT} fontSize={28} fontWeight={600} fill={GREEN} opacity={authOk * (1 - p(f, 1030, 1045))}>✓ lumen autenticado</text>
                </g>
              );
            })()}

            {/* Cotas de tokens */}
            {SVCS.map((s, i) => {
              const o = p(f, 748 + i * 10, 770 + i * 10);
              const dim = s === 'lumen' ? 1 : 1 - 0.75 * focus;
              const hi = s === 'lumen' ? quotaHi : 0;
              const x0 = 840, y0 = 630 + i * 44, w = 240;
              const fill = quotaVal(s) * p(f, 760 + i * 10, 800 + i * 10);
              return (
                <g key={s} opacity={o * dim} fontFamily={FONT}>
                  <text x={x0 - 14} y={y0 + 14} textAnchor="end" fontSize={22} fill={hi ? WHITE : GREY}>{s}</text>
                  <rect x={x0} y={y0} width={w} height={18} rx={9} fill="none" stroke={GREY} strokeOpacity={0.6} strokeWidth={2} />
                  <rect x={x0} y={y0} width={w * fill} height={18} rx={9} fill={interpolateColors(fill, [0, 0.7, 0.9], [TEAL, YELLOW, RED])} opacity={0.6 + 0.4 * hi} />
                  <text x={x0 + w + 14} y={y0 + 15} fontSize={20} fill={GREY}>{Math.round(fill * 100)}%</text>
                </g>
              );
            })}
            <text x={960} y={612} textAnchor="middle" fontFamily={FONT} fontSize={20} fill={GREY} letterSpacing={2} opacity={p(f, 745, 765) * (1 - focus * 0.5)}>COTA DE TOKENS HOJE</text>
            {spent > 0 && (
              <text x={1150} y={640 - 40 * spent} fontFamily={FONT} fontSize={26} fontWeight={700} fill={YELLOW} opacity={Math.sin(spent * Math.PI) * 1.2}>+18 mil tokens</text>
            )}

            {/* Pacotes da chamada */}
            {(() => {
              const items: React.ReactNode[] = [];
              const packet = (t: number, color: string, label: string, icon: 'badge' | 'env' | 'resp', key: string) => {
                const pt = at(lumenPath, t);
                items.push(
                  <g key={key} transform={`translate(${pt.x} ${pt.y})`}>
                    <circle r={18} fill={color} opacity={0.5} filter="url(#glow)" />
                    {mixed
                      ? icon === 'badge' ? <Badge body="#F4F6FA" accent="#FF8A65" s={0.75} />
                        : <Envelope body={icon === 'env' ? '#F4F6FA' : YELLOW} line={icon === 'env' ? '#2A3550' : '#7A5B00'} s={0.8} />
                      : <circle r={10} fill={color} />}
                    <text y={-38} textAnchor="middle" fontFamily={FONT} fontSize={22} fill={color}>{label}</text>
                  </g>,
                );
              };
              if (req1 > 0 && req1 < 1) packet(req1 * 0.5, WHITE, 'token do lumen', 'badge', 'a');
              if (req2 > 0 && req2 < 1) packet(0.5 + req2 * 0.5, BLUE, 'pedido + chave', 'env', 'b');
              if (resp1 > 0 && resp1 < 1) packet(1 - resp1 * 0.5, YELLOW, 'resposta', 'resp', 'c');
              if (resp2 > 0 && resp2 < 1) packet(0.5 - resp2 * 0.5, YELLOW, 'resposta', 'resp', 'd');
              return items;
            })()}
          </g>
        </svg>

        {/* Resumo */}
        {shrink > 0 && (
          <div style={{position: 'absolute', left: 1020, top: 230, width: 820, fontFamily: FONT, color: WHITE}}>
            <div style={{fontSize: 50, fontWeight: 700, lineHeight: 1.2}}>
              <Write text="Precisa de um LLM?" start={1285} dur={18} /><br />
              <span style={{color: YELLOW}}><Write text="Fale com o asimov." start={1305} dur={18} /></span>
            </div>
            {[
              'Nenhum produto guarda chave de provedor.',
              'Cada produto tem um orçamento de tokens.',
              'O gasto de IA tem dono: dá para ver quem gastou o quê.',
            ].map((t, i) => {
              const s0 = 1340 + i * 30;
              const o = p(f, s0, s0 + 14);
              const C = 2 * Math.PI * 20;
              return (
                <div key={i} style={{display: 'flex', alignItems: 'center', gap: 22, marginTop: 34, fontSize: 32, opacity: o > 0 ? 1 : 0}}>
                  <svg width={50} height={50} style={{flex: 'none'}}>
                    <circle cx={25} cy={25} r={20} fill="none" stroke={BLUE} strokeWidth={3} strokeDasharray={C} strokeDashoffset={C * (1 - o)} transform="rotate(-90 25 25)" />
                    <text x={25} y={33} textAnchor="middle" fontFamily={FONT} fontSize={22} fill={BLUE} opacity={o}>{i + 1}</text>
                  </svg>
                  <Write text={t} start={s0 + 4} dur={22} />
                </div>
              );
            })}
          </div>
        )}
      </AbsoluteFill>
      <Captions />
    </AbsoluteFill>
  );
};
