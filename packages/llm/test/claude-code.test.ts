import { describe, expect, it } from 'vitest';
import { ClaudeCodeLlm, extractConceptsTask, extractJson } from '../src/index.js';

const logger = { info() {}, warn() {}, error() {}, debug() {} };
const input = {
  organization: 'Acme',
  sourceKind: 'github',
  sourceName: 'acme/api',
  knownConcepts: [],
  snippets: [{ id: 't1', locator: 'README.md#inicio', text: 'Um media plan reúne flights.' }],
};

const llmWith = (stdout: string, capture?: (args: string[], stdin: string) => void) =>
  new ClaudeCodeLlm({
    bin: 'claude',
    models: { strong: 'opus', fast: 'haiku' },
    timeoutMs: 1000,
    logger,
    cwd: '/tmp',
    exec: async (args, stdin) => {
      capture?.(args, stdin);
      return { code: 0, stdout, stderr: '' };
    },
  });

describe('ClaudeCodeLlm (ADR 0017)', () => {
  it('chama claude -p com esquema JSON e sem ferramentas, e valida a saída', async () => {
    let args: string[] = [];
    let stdin = '';
    const output = {
      concepts: [
        {
          name: 'media plan',
          aliases: [],
          definition: 'Plano.',
          evidence: [{ snippetId: 't1', relation: 'explains' }],
        },
      ],
    };
    const llm = llmWith(
      JSON.stringify({
        type: 'result',
        is_error: false,
        structured_output: output,
        total_cost_usd: 0.01,
      }),
      (a, s) => {
        args = a;
        stdin = s;
      },
    );
    const r = await llm.run(extractConceptsTask, input);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.output.concepts[0]!.name).toBe('media plan');
    expect(r.value.promptVersion).toBe('extract-concepts@1');
    expect(args).toContain('-p');
    expect(args[args.indexOf('--model') + 1]).toBe('opus');
    expect(args[args.indexOf('--tools') + 1]).toBe('');
    expect(JSON.parse(args[args.indexOf('--json-schema') + 1]!)).toHaveProperty(
      'properties.concepts',
    );
    expect(stdin).toContain('<trecho id="t1"');
  });

  it('aceita JSON no texto quando não há structured_output', async () => {
    const llm = llmWith(
      JSON.stringify({ is_error: false, result: '```json\n{"concepts": []}\n```' }),
    );
    const r = await llm.run(extractConceptsTask, input);
    expect(r.ok && r.value.output.concepts).toEqual([]);
  });

  it('devolve erro como valor (decisão 73)', async () => {
    const r1 = await llmWith(JSON.stringify({ is_error: true, result: 'Not logged in' })).run(
      extractConceptsTask,
      input,
    );
    expect(r1.ok).toBe(false);
    const r2 = await llmWith(
      JSON.stringify({ is_error: false, structured_output: { concepts: [{ name: 'x' }] } }),
    ).run(extractConceptsTask, input);
    expect(!r2.ok && r2.error.code).toBe('llm.bad_output');
    const r3 = await llmWith('não é json').run(extractConceptsTask, input);
    expect(!r3.ok && r3.error.code).toBe('llm.bad_response');
  });

  it('extrai JSON de texto com cercas', () => {
    expect(JSON.parse(extractJson('aqui:\n```json\n{"a":1}\n```'))).toEqual({ a: 1 });
  });
});
