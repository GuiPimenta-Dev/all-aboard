import { describe, expect, it } from 'vitest';
import {
  adfToText,
  chunkCode,
  chunkMarkdown,
  classifyFile,
  classifyOwner,
  findModuleRoots,
  findTicketKeys,
  htmlToText,
  moduleOf,
  ownersOf,
  parseCodeowners,
} from '../src/index.js';

describe('Trechos', () => {
  it('divide Markdown por título com âncoras estáveis', () => {
    const chunks = chunkMarkdown(
      '# Plano de mídia\n\nIntro.\n\n## Flight\n\nUm flight é...\n\n## Flight\n\nDe novo.',
    );
    expect(chunks.map((c) => c.anchor)).toEqual(['#plano-de-midia', '#flight', '#flight-2']);
  });

  it('divide código em blocos com linhas', () => {
    const code = Array.from({ length: 130 }, (_, i) =>
      i % 20 === 19 ? '' : `linha ${i + 1}`,
    ).join('\n');
    const chunks = chunkCode(code);
    expect(chunks[0]!.anchor).toMatch(/^#L1-L\d+$/);
    expect(chunks.at(-1)!.endLine).toBe(130);
  });

  it('converte HTML e ADF em texto', () => {
    expect(htmlToText('<h2>Título</h2><p>a &amp; b</p><ul><li>x</li></ul>')).toBe(
      '## Título\n\na & b\n\n- x',
    );
    const adf = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Olá' }] }],
    };
    expect(adfToText(adf).trim()).toBe('Olá');
  });

  it('acha chaves de ticket sem falsos positivos', () => {
    expect(findTicketKeys('Resolve MD-123 e ENG-9; usa UTF-8 e SHA-256')).toEqual([
      'MD-123',
      'ENG-9',
    ]);
  });
});

describe('repositório', () => {
  it('classifica arquivos e ignora o que não interessa', () => {
    expect(classifyFile('src/plan.ts')).toBe('code');
    expect(classifyFile('docs/intro.md')).toBe('doc');
    expect(classifyFile('node_modules/x/index.js')).toBeNull();
    expect(classifyFile('pnpm-lock.yaml')).toBeNull();
    expect(classifyFile('.env')).toBeNull();
    expect(classifyFile('logo.png')).toBeNull();
  });

  it('acha Módulos pelos manifestos e pastas de monorepo', () => {
    const roots = findModuleRoots([
      'package.json',
      'services/billing/go.mod',
      'services/billing/main.go',
      'apps/web/src/a.ts',
    ]);
    expect(roots).toContain('services/billing');
    expect(roots).toContain('apps/web');
    expect(moduleOf('services/billing/main.go', roots)).toBe('services/billing');
    expect(moduleOf('README.md', roots)).toBe('');
  });

  it('lê CODEOWNERS: a última regra vence', () => {
    const rules = parseCodeowners(
      '# donos\n* @acme/plataforma\n/services/billing/ @acme/financeiro @joana\n',
    );
    expect(ownersOf('services/billing/x.go', rules)?.owners).toEqual([
      '@acme/financeiro',
      '@joana',
    ]);
    expect(ownersOf('apps/web/a.ts', rules)?.owners).toEqual(['@acme/plataforma']);
    expect(classifyOwner('@acme/financeiro')).toEqual({ kind: 'team', name: 'acme/financeiro' });
    expect(classifyOwner('@joana').kind).toBe('person');
  });
});
