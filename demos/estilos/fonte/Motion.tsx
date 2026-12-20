import React from 'react';
import {AbsoluteFill, spring, useCurrentFrame} from 'remotion';
import {
  Badge, Bubble, Captions, Cloud, Coin, Envelope, FONT, Key, PROVS, PROV_NAME, QUOTA, ROLE, SVCS, Server, Vault, Write,
  at, mix, p, pos, quad, route, toD,
} from './common';

// Motion design leve: fundo claro, ilustrações chapadas, molas
const BG = '#F5EFE6', NAVY = '#22304A', CORAL = '#FF7A59', TEAL = '#2EC4B6', YELLOW = '#FFC857', LAV = '#8E7CC3', INK = '#5B6475', GREEN = '#3BB273', RED = '#E5484D';
const SVC_COLOR: Record<string, string> = {lumen: CORAL, orion: LAV, vega: TEAL};
const sp = (f: number, start: number, damping = 11) => spring({frame: f - start, fps: 30, config: {damping, stiffness: 140, mass: 0.8}});

const Pill: React.FC<{x: number; y: number; text: string; sub?: string; color: string; s: number}> = ({x, y, text, sub, color, s}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fontFamily={FONT}>
    <rect x={-80} y={-22} width={160} height={44} rx={22} fill={color} />
    <text y={9} textAnchor="middle" fontSize={26} fontWeight={700} fill="#fff">{text}</text>
    {sub && <text y={52} textAnchor="middle" fontSize={21} fill={INK}>{sub}</text>}
  </g>
);
const Donut: React.FC<{v: number; color: string; s?: number}> = ({v, color, s = 1}) => {
  const C = 2 * Math.PI * 22;
  return (
    <g transform={`scale(${s})`}>
      <circle r={30} fill="#fff" />
      <circle r={22} fill="none" stroke="#E7E1D6" strokeWidth={9} />
      <circle r={22} fill="none" stroke={color} strokeWidth={9} strokeDasharray={C} strokeDashoffset={C * (1 - v)} transform="rotate(-90)" strokeLinecap="round" />
      <text y={6} textAnchor="middle" fontFamily={FONT} fontSize={14} fontWeight={700} fill={NAVY}>{Math.round(v * 100)}%</text>
    </g>
  );
};
const Receipt: React.FC<{t: number}> = ({t}) => (
  <g>
    <path d="M -70 -90 H 70 V 80 L 56 92 L 42 80 L 28 92 L 14 80 L 0 92 L -14 80 L -28 92 L -42 80 L -56 92 L -70 80 Z" fill="#fff" />
    <text y={-52} textAnchor="middle" fontFamily={FONT} fontSize={20} fontWeight={700} fill={INK}>CONTA DE IA</text>
    {[-24, -4, 16].map((y, i) => <rect key={y} x={-50} y={y} width={100 - i * 20} height={8} rx={4} fill="#E7E1D6" />)}
    <text y={66} textAnchor="middle" fontFamily={FONT} fontSize={30} fontWeight={800} fill={RED}>R$ {['???', '?!?', '!!?'][Math.floor(t / 6) % 3]}</text>
  </g>
);

export const Motion: React.FC = () => {
  const f = useCurrentFrame();
  const focus = p(f, 822, 846);
  const shrink = p(f, 1262, 1305);
  const fadeAll = 1 - p(f, 1475, 1500);
  const oldOut = 1 - p(f, 490, 515);
  const vaultY = mix(-260, pos.asimov.y, sp(f, 520, 9));
  const keysFly = p(f, 600, 680);
  const newLines = p(f, 720, 760);
  const req1 = p(f, 862, 930), authOk = sp(f, 934), quotaHi = p(f, 975, 1000);
  const req2 = p(f, 1055, 1100), think = p(f, 1100, 1118), resp = p(f, 1118, 1200), spent = p(f, 1175, 1205);
  const dimOf = (yes: boolean) => (yes ? 1 : 1 - 0.65 * focus);
  const lumenPath = route('lumen', 'anthropic', 1, 70, 90);

  // ---------- Abertura ----------
  const intro = f < 155 && (() => {
    const out = p(f, 128, 152);
    return (
      <AbsoluteFill style={{transform: `translateY(${-out * 120}px)`, opacity: 1 - out}}>
        <svg width={1920} height={1080} style={{position: 'absolute'}}>
          <circle cx={1650} cy={200} r={260 * sp(f, 0, 20)} fill={YELLOW} opacity={0.25} />
          <circle cx={260} cy={900} r={200 * sp(f, 6, 20)} fill={TEAL} opacity={0.18} />
          {[
            [700, <Server key="s" body={CORAL} dark="rgba(0,0,0,0.2)" led="#fff" blink={f} />],
            [960, <Vault key="v" body={NAVY} dark="#16203A" accent={YELLOW} rot={f * 3} />],
            [1220, <Cloud key="c" body="#fff" accent={TEAL} spark={Math.sin(f / 6) * 0.3} />],
          ].map(([x, el], i) => (
            <g key={i} transform={`translate(${x as number} ${700 + Math.sin(f / 10 + i) * 8}) scale(${1.2 * sp(f, 40 + i * 8)})`}>{el as React.ReactNode}</g>
          ))}
        </svg>
        <div style={{position: 'absolute', top: 250, width: '100%', textAlign: 'center', fontFamily: FONT}}>
          <div style={{display: 'inline-block', background: NAVY, color: '#fff', borderRadius: 999, padding: '10px 26px', fontSize: 26, fontWeight: 600, transform: `scale(${sp(f, 4)})`}}>Capítulo 3 · Plataforma de IA</div>
          <div style={{fontSize: 76, fontWeight: 800, color: NAVY, marginTop: 26, transform: `translateY(${(1 - sp(f, 14, 14)) * 60}px)`, opacity: p(f, 14, 26)}}>Como nossos produtos usam IA</div>
        </div>
      </AbsoluteFill>
    );
  })();

  return (
    <AbsoluteFill style={{background: BG}}>
      {intro}
      <AbsoluteFill style={{opacity: fadeAll}}>
        <svg width={1920} height={1080}>
          <g transform={`translate(${-470 * shrink + 960} ${60 * shrink + 540}) scale(${1 - 0.36 * shrink}) translate(-960 -540)`}>
            {/* Linhas diretas e bagunçadas */}
            {oldOut > 0 && SVCS.map((s, i) => PROVS.map((pr, j) => {
              const k = i * 2 + j;
              const o = p(f, 285 + k * 10, 305 + k * 10) * oldOut;
              return <path key={k} d={toD(route(s, pr, 0, 70, 90))} fill="none" stroke={SVC_COLOR[s]} strokeWidth={7} strokeLinecap="round" strokeDasharray="2 16" strokeDashoffset={-f * 1.5} opacity={o * 0.9} />;
            }))}
            {/* Ligações novas pelo asimov */}
            {newLines > 0 && SVCS.map((s, i) => PROVS.map((pr, j) => (
              <path key={`${i}${j}`} d={toD(route(s, pr, 1, 70, 90))} fill="none" stroke={s === 'lumen' && pr === 'anthropic' ? NAVY : '#CFC6B8'} strokeOpacity={s === 'lumen' && pr === 'anthropic' ? 0.25 + 0.5 * focus : 1} strokeWidth={6} strokeLinecap="round" strokeDasharray="1 14" strokeDashoffset={-f * 1.2} opacity={newLines * dimOf(s === 'lumen' && pr === 'anthropic')} />
            )))}

            {/* Conta sem dono */}
            {f > 410 && f < 520 && (
              <g transform={`translate(960 ${200 + Math.sin(f / 5) * 6}) rotate(${Math.sin(f / 4) * 6}) scale(${sp(f, 418) * oldOut})`}><Receipt t={f} /></g>
            )}

            {/* Produtos */}
            {SVCS.map((s, i) => {
              const {x, y} = pos[s];
              const k = sp(f, 165 + i * 12);
              const nervous = f > 330 && f < 500 ? Math.sin(f / 2.5 + i) * 3 : 0;
              const hl = s === 'lumen' ? 1 + 0.08 * focus : 1;
              return (
                <g key={s} opacity={dimOf(s === 'lumen')}>
                  <g transform={`translate(${x} ${y - 10}) rotate(${nervous}) scale(${1.15 * k * hl})`}>
                    <Server body={SVC_COLOR[s]} dark="rgba(0,0,0,0.18)" led="#fff" blink={f + i * 9} />
                  </g>
                  <Pill x={x} y={y + 80} text={s} sub={ROLE[s]} color={NAVY} s={sp(f, 185 + i * 12)} />
                  {/* Duas chaves por produto */}
                  {[0, 1].map((j) => {
                    const start = {x: x + 92, y: y - 50 + j * 34};
                    const pt = quad(start, pos.asimov, 160, keysFly);
                    const o = sp(f, 362 + (i * 2 + j) * 6) * (1 - p(f, 670, 685));
                    return o > 0.01 && (
                      <g key={j} transform={`translate(${pt.x} ${pt.y}) rotate(${keysFly * 360 + (f < 500 ? Math.sin(f / 5 + j) * 10 : 0)}) scale(${o * (1 - 0.4 * keysFly)})`}>
                        <Key color={YELLOW} />
                      </g>
                    );
                  })}
                  {/* Cota */}
                  {(() => {
                    const v = (s === 'lumen' ? QUOTA.lumen + 0.02 * spent : QUOTA[s]) * p(f, 765 + i * 8, 805 + i * 8);
                    const sc = sp(f, 752 + i * 8) * (s === 'lumen' ? 1 + 0.45 * quotaHi : 1);
                    return sc > 0.01 && <g transform={`translate(${x + 110} ${y - 52}) scale(${sc})`}><Donut v={v} color={v > 0.75 ? RED : SVC_COLOR[s]} /></g>;
                  })()}
                </g>
              );
            })}

            {/* Provedores */}
            {PROVS.map((pr, j) => {
              const {x, y} = pos[pr];
              const k = sp(f, 232 + j * 14);
              const pulse = pr === 'anthropic' ? Math.sin(think * Math.PI) : 0;
              return (
                <g key={pr} opacity={dimOf(pr === 'anthropic')}>
                  <g transform={`translate(${x} ${y + Math.sin(f / 12 + j) * 5}) scale(${1.35 * k * (1 + 0.1 * pulse)})`}>
                    <Cloud body="#fff" accent={TEAL} spark={pulse + Math.sin(f / 10) * 0.1} />
                  </g>
                  <Pill x={x} y={y + 90} text={PROV_NAME[pr]} sub="provedor de LLM" color={TEAL} s={sp(f, 250 + j * 14)} />
                </g>
              );
            })}

            {/* asimov */}
            {f > 518 && (() => {
              const {x} = pos.asimov;
              const squash = f > 528 && f < 545 ? 1 + 0.12 * Math.sin(((f - 528) / 17) * Math.PI) : 1;
              const puffs = p(f, 532, 560);
              return (
                <g>
                  {puffs > 0 && puffs < 1 && [-1, 1].map((d) => [0, 1, 2].map((n) => (
                    <circle key={`${d}${n}`} cx={x + d * (100 + puffs * 80 + n * 25)} cy={vaultY + 90 - n * 12} r={(16 - n * 4) * (1 - puffs)} fill="#D9CFBF" />
                  )))}
                  <g transform={`translate(${x} ${vaultY}) scale(${1.5 * squash} ${1.5 / squash})`}>
                    <Vault body={NAVY} dark="#16203A" accent={YELLOW} rot={p(f, 680, 730) * 360 + p(f, 1040, 1055) * 120} light={authOk > 0.5 ? GREEN : RED} />
                  </g>
                  <Pill x={x} y={vaultY + 135} text="asimov" sub="porta única para LLMs" color={NAVY} s={sp(f, 548)} />
                  {authOk > 0.01 && f < 1045 && (
                    <g transform={`translate(${x + 110} ${vaultY - 110}) scale(${authOk})`}>
                      <circle r={28} fill={GREEN} />
                      <path d="M -12 0 L -3 10 L 13 -9" stroke="#fff" strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                    </g>
                  )}
                </g>
              );
            })()}

            {/* A chamada do lumen */}
            {req1 > 0 && req1 < 1 && (() => {
              const pt = quad({x: pos.lumen.x + 60, y: pos.lumen.y}, pos.asimov, 120, req1);
              return <g transform={`translate(${pt.x} ${pt.y}) rotate(${Math.sin(req1 * 12) * 10}) scale(1.3)`}><Badge body="#fff" accent={CORAL} /></g>;
            })()}
            {req2 > 0 && req2 < 1 && (() => {
              const pt = at(lumenPath, 0.5 + req2 * 0.5);
              return (
                <g transform={`translate(${pt.x} ${pt.y - 10})`}>
                  <g transform="scale(1.2)"><Envelope body="#fff" line={NAVY} /></g>
                  <g transform="translate(-10 -38) rotate(-20) scale(0.7)"><Key color={YELLOW} /></g>
                </g>
              );
            })()}
            {resp > 0 && resp < 1 && (() => {
              const pt = at(lumenPath, 1 - resp);
              return <g transform={`translate(${pt.x} ${pt.y - 20}) scale(1.3)`}><Bubble body={TEAL} dot="#fff" t={f} /></g>;
            })()}
            {spent > 0 && spent < 1 && [0, 1, 2].map((n) => {
              const pt = quad(pos.asimov, {x: pos.lumen.x + 110, y: pos.lumen.y - 52}, 140 + n * 30, p(f, 1172 + n * 5, 1200 + n * 5));
              return <g key={n} transform={`translate(${pt.x} ${pt.y})`}><Coin s={1.2} /></g>;
            })}
            {spent > 0 && (
              <text x={pos.lumen.x + 170} y={pos.lumen.y - 100 - 30 * spent} fontFamily={FONT} fontSize={30} fontWeight={800} fill="#B07A10" opacity={Math.min(1, Math.sin(spent * Math.PI) * 1.5)}>+18 mil tokens</text>
            )}
          </g>
        </svg>

        {/* Resumo em cartões */}
        {shrink > 0 && (
          <div style={{position: 'absolute', left: 1010, top: 200, width: 840, fontFamily: FONT, color: NAVY}}>
            <div style={{fontSize: 54, fontWeight: 800, lineHeight: 1.15, transform: `translateY(${(1 - sp(f, 1280, 14)) * 40}px)`, opacity: p(f, 1280, 1292)}}>
              Precisa de um LLM?<br /><span style={{color: CORAL}}>Fale com o asimov.</span>
            </div>
            {[
              ['Nenhum produto guarda chave de provedor.', 'key'],
              ['Cada produto tem um orçamento de tokens.', 'donut'],
              ['O gasto de IA tem dono: dá para ver quem gastou o quê.', 'coin'],
            ].map(([t, icon], i) => {
              const k = sp(f, 1330 + i * 22);
              return (
                <div key={i} style={{display: 'flex', alignItems: 'center', gap: 24, marginTop: 26, background: '#fff', borderRadius: 22, padding: '18px 26px', fontSize: 30, fontWeight: 600, boxShadow: '0 8px 0 #E7DFD2', transform: `translateX(${(1 - k) * 160}px) scale(${0.9 + 0.1 * k})`, opacity: Math.min(1, k * 1.5)}}>
                  <svg width={64} height={64} viewBox="-40 -40 80 80" style={{flex: 'none'}}>
                    {icon === 'key' && <Key color={YELLOW} s={1.1} />}
                    {icon === 'donut' && <Donut v={0.64} color={CORAL} s={1.1} />}
                    {icon === 'coin' && <Coin s={1.8} />}
                  </svg>
                  {t}
                </div>
              );
            })}
          </div>
        )}
      </AbsoluteFill>
      <Captions light />
    </AbsoluteFill>
  );
};
