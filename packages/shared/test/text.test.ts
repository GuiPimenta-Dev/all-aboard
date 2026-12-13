import { describe, expect, it } from 'vitest';
import { isSecretFile, parseConfig, redactSecrets, REDACTED } from '../src/index.js';

describe('segredos (decisão 80)', () => {
  it('pula arquivos de segredo, mas não exemplos', () => {
    expect(isSecretFile('.env')).toBe(true);
    expect(isSecretFile('apps/api/.env.production')).toBe(true);
    expect(isSecretFile('certs/server.key')).toBe(true);
    expect(isSecretFile('.env.example')).toBe(false);
    expect(isSecretFile('src/env.ts')).toBe(false);
  });

  it('troca chaves por [removido]', () => {
    const text = [
      'const token = "ghp_abcdefghijklmnopqrstuvwxyz0123456789";',
      'API_KEY=sk-ant-api03-abcdefghijklmnopqrstuvwxyz',
      'password: "hunter2hunter2"',
      'const apiKey = process.env.API_KEY;',
      'postgres://user:senha@db:5432/x',
    ].join('\n');
    const out = redactSecrets(text);
    expect(out).not.toContain('ghp_abc');
    expect(out).not.toContain('sk-ant');
    expect(out).not.toContain('hunter2');
    expect(out).not.toContain('senha');
    expect(out).toContain('process.env.API_KEY');
    expect(out).toContain(REDACTED);
  });
});

describe('onboarded.yaml', () => {
  it('lê Organização e Fontes com padrões', () => {
    const c = parseConfig(`
organization: { name: Acme, website: https://acme.com }
sources:
  - kind: github
    repo: acme/api
  - kind: jira
    site: acme.atlassian.net
    project: MD
`);
    expect(c.sources).toHaveLength(2);
    expect(c.schedule.scan).toBe('0 * * * *');
    expect(c.ingest.maxFileBytes).toBe(200_000);
  });

  it('recusa Fonte mal configurada', () => {
    expect(() =>
      parseConfig('organization: { name: A }\nsources:\n  - kind: github\n    repo: sem-barra\n'),
    ).toThrow();
  });
});
