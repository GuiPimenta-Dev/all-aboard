import { describe, expect, it } from 'vitest';
import { parseSceneData, sceneCatalog } from '../src/index.js';
import { layoutSystem } from '../src/scenes/components.js';

const nodes = [
  { id: 'lumen', label: 'lumen', kind: 'service' as const },
  { id: 'asimov', label: 'asimov', kind: 'gateway' as const },
  { id: 'anthropic', label: 'Anthropic', kind: 'provider' as const },
];

describe('Biblioteca de cenas', () => {
  it('não tem mais Cena de código', () => {
    expect(parseSceneData('code', { heading: 'x', file: 'a.ts', code: 'x' }).ok).toBe(false);
    expect(sceneCatalog()).not.toContain('- code:');
  });

  it('aceita pontos de slide com e sem ilustração', () => {
    const r = parseSceneData('slide', { heading: 'h', points: ['a', { text: 'b', icon: 'key' }] });
    expect(r.ok).toBe(true);
  });

  it('valida a arquitetura: ligações e passos só entre nós que existem', () => {
    const ok = parseSceneData('system', {
      nodes,
      links: [{ from: 'lumen', to: 'asimov' }],
      steps: [{ from: 'lumen', to: 'asimov', carry: 'credential', label: 'token do lumen' }],
    });
    expect(ok.ok).toBe(true);
    const bad = parseSceneData('system', {
      nodes,
      steps: [{ from: 'lumen', to: 'vega', carry: 'request', label: 'x' }],
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toContain('vega');
  });

  it('põe quem chama à esquerda de quem é chamado', () => {
    const pos = layoutSystem(
      nodes,
      [
        { from: 'lumen', to: 'asimov' },
        { from: 'asimov', to: 'anthropic' },
      ],
      0,
    );
    expect(pos.get('lumen')!.x).toBeLessThan(pos.get('asimov')!.x);
    expect(pos.get('asimov')!.x).toBeLessThan(pos.get('anthropic')!.x);
  });

  it('a demo começa sem gravação até os Tours existirem', () => {
    const r = parseSceneData('demo', { heading: 'Painel' });
    expect(r.ok && r.scene.type === 'demo' && r.scene.data.clip).toBe(null);
  });
});
