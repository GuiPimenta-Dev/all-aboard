import { describe, expect, it } from 'vitest';
import { brandSignals, pageAssets } from '../src/index.js';

const html = `<html><head>
<meta name="theme-color" content="#2D2D2D">
<link rel="stylesheet" href="/css/site.css?v=1">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>:root { --brand-primary: #DFBBFE; } h1 { font-family: "Helvetica Now", Arial; }</style>
</head><body style="color: rgb(234, 232, 228)">
<img class="site-logo" src="https://cdn.acme.com/logo.svg" alt="Acme">
<img src="/hero.jpg" alt="foto">
</body></html>`;

describe('sinais da Identidade visual (decisão 36)', () => {
  it('acha folhas de estilo e candidatos a logo com URL absoluta', () => {
    const a = pageAssets(html, 'https://www.acme.com/');
    expect(a.stylesheets).toEqual(['https://www.acme.com/css/site.css?v=1']);
    expect(a.logos.map((l) => l.url)).toEqual([
      'https://www.acme.com/favicon.svg',
      'https://cdn.acme.com/logo.svg',
    ]);
  });

  it('conta cores, variáveis, fontes e as cores do SVG do logo', () => {
    const s = brandSignals(
      html,
      'https://www.acme.com/',
      ['a { color: #2d2d2d } b { color: #fff; background: #2d2d2d; font-family: Helvetica Now }'],
      ['<svg><circle fill="#2c2d38"/><g fill="#dfbbfe"/></svg>'],
    );
    expect(s.themeColor).toBe('#2d2d2d');
    expect(s.colors[0]).toEqual(['#2d2d2d', 2]);
    expect(s.colors.map(([c]) => c)).toContain('#eae8e4');
    expect(s.variables).toEqual([['--brand-primary', '#dfbbfe']]);
    expect(s.fonts[0]).toEqual(['Helvetica Now', 2]);
    expect(s.logoColors).toEqual(['#2c2d38', '#dfbbfe']);
  });
});
