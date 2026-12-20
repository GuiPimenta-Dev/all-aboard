import { describe, expect, it } from 'vitest';
import { parseSceneData, Theme } from '../src/schemas.js';
import { ink, seriesColors } from '../src/scenes/icons.js';

const system = (steps: Array<{ from: string; to: string; label: string }>) => ({
  heading: 'Quem fala com quem',
  nodes: [
    { id: 'a', label: 'portal', icon: 'browser', column: 1 },
    { id: 'b', label: 'api', icon: 'server', column: 2 },
  ],
  steps,
});

describe('Cena system (ADR 0021)', () => {
  it('aceita passos entre nós que existem', () => {
    expect(parseSceneData('system', system([{ from: 'a', to: 'b', label: 'chama' }])).ok).toBe(
      true,
    );
  });

  it('aceita ação interna (passo de um nó para ele mesmo)', () => {
    expect(
      parseSceneData('system', system([{ from: 'b', to: 'b', label: 'confere a cota' }])).ok,
    ).toBe(true);
  });

  it('recusa passo para nó desconhecido e ícone fora da Biblioteca', () => {
    const r = parseSceneData('system', system([{ from: 'a', to: 'x', label: 'chama' }]));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('nó desconhecido: x');
    const bad = system([{ from: 'a', to: 'b', label: 'chama' }]);
    bad.nodes[0]!.icon = 'unicorn';
    expect(parseSceneData('system', bad).ok).toBe(false);
  });

  it('não tem mais a Cena code', () => {
    expect(parseSceneData('code', { heading: 'x' }).ok).toBe(false);
  });
});

describe('seriesColors', () => {
  it('sai da primária em direção à de destaque, sem chegar nela', () => {
    const theme = Theme.parse({ organization: 'x', primary: '#000000', accent: '#ffffff' });
    expect(seriesColors(theme, 4)).toEqual(['#000000', '#5d5d5d', '#808080', '#c9c9c9']);
  });
});

describe('ink', () => {
  it('texto escuro em cor clara, branco em cor escura', () => {
    expect(ink('#dfbbfe')).toBe('#16161a');
    expect(ink('#2d2d2d')).toBe('#ffffff');
  });
});
