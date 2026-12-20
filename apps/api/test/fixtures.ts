/**
 * Mundo de teste: Postgres + pgvector de verdade, um repositório git local como Fonte e uma
 * LLM falsa que responde cada tarefa a partir do material que recebe, como a real faria.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { sql } from 'drizzle-orm';
import {
  domainError,
  err,
  ok,
  type LlmPort,
  type LlmRun,
  type LlmTask,
  type Result,
  type ScanResult,
  type Source,
  type SourceConnector,
  type SourceKind,
} from '@onboarded/domain';
import { scanGitRepo, type Deps } from '@onboarded/fontes';
import {
  createDb,
  DrizzleGraphRepository,
  DrizzleLearningRepository,
  runMigrations,
  type Db,
} from '@onboarded/grafo';
import {
  extractConceptsTask,
  HashEmbeddings,
  linkPrerequisitesTask,
  mergeConceptsTask,
  planTrailTask,
  researchTask,
  reviewDidacticsTask,
  reviewFidelityTask,
  reviewFreshnessTask,
  reviewSensitivityTask,
  triageChangeTask,
  answerQuestionTask,
  writeScriptTask,
} from '@onboarded/llm';
import type { PipelineDeps } from '@onboarded/pipeline';

export const DB_URL =
  process.env.DATABASE_URL_TEST ?? 'postgres://onboarded:onboarded@localhost:5432/onboarded_test';
export const silent = { info() {}, warn() {}, error() {}, debug() {} };

/** Conector de teste: o mesmo scanner git dos conectores reais, clonando de uma pasta local. */
class LocalGitConnector implements SourceConnector {
  readonly kind = 'github' as const;
  constructor(
    private readonly origin: string,
    private readonly dataDir: string,
  ) {}
  async scan(source: Source): Promise<Result<ScanResult>> {
    const prev = source.cursor ? (JSON.parse(source.cursor) as { sha: string }).sha : null;
    const r = await scanGitRepo({
      sourceName: source.name,
      cloneUrl: this.origin,
      dataDir: this.dataDir,
      maxFileBytes: 100_000,
      include: [],
      exclude: [],
      previousSha: prev,
      blobUrl: (p, sha) => `file://${this.origin}/${p}@${sha}`,
    });
    return ok({
      items: r.items,
      complete: r.unchanged ? null : { kinds: ['module', 'document'], keys: r.keys },
      cursor: JSON.stringify({ sha: r.sha }),
    });
  }
}

type Snip = { id: string; locator: string; text: string };

export class FakeLlm implements LlmPort {
  calls: string[] = [];
  /** Tópicos pedidos ao Pesquisador. */
  researched: string[][] = [];

  async run<I, O, P>(task: LlmTask<I, O, P>, rawInput: I): Promise<Result<LlmRun<O>>> {
    this.calls.push(task.name);
    const parsed = task.input.safeParse(rawInput);
    if (!parsed.success)
      return err(domainError('fake', `entrada inválida em ${task.name}`, parsed.error.issues));
    const input = parsed.data as Record<string, unknown>;
    const output = this.answer(task.name, input);
    const out = task.output.safeParse(output);
    if (!out.success)
      return err(domainError('fake', `saída inválida em ${task.name}`, out.error.issues));
    return ok({
      output: out.data,
      task: task.name,
      promptVersion: task.version,
      model: 'fake',
      durationMs: 1,
      costUsd: 0,
    });
  }

  private answer(name: string, input: Record<string, unknown>): unknown {
    switch (name) {
      case 'extract-concepts': {
        const snippets = input.snippets as Snip[];
        const concepts = [];
        const glossary = snippets.find((s) => s.locator.startsWith('docs/glossario.md#media-plan'));
        const flightDoc = snippets.find((s) => s.locator.startsWith('docs/glossario.md#flight'));
        const code = snippets.find((s) => s.locator.includes('media-plan.ts'));
        if (glossary)
          concepts.push({
            name: 'Media plan',
            aliases: ['MP'],
            definition: 'Reúne os flights de uma campanha.',
            evidence: [{ snippetId: glossary.id, relation: 'explains' }],
          });
        if (flightDoc)
          concepts.push({
            name: 'Flight',
            aliases: [],
            definition: 'Período em que um anúncio roda.',
            evidence: [{ snippetId: flightDoc.id, relation: 'explains' }],
          });
        if (code) {
          concepts.push({
            name: 'Plano de mídia',
            aliases: [],
            definition: 'Interface MediaPlan.',
            evidence: [{ snippetId: code.id, relation: 'implements' }],
          });
          concepts.push({
            name: 'Flights',
            aliases: [],
            definition: 'Interface Flight.',
            evidence: [{ snippetId: code.id, relation: 'implements' }],
          });
        }
        concepts.push({
          name: 'Inventado',
          aliases: [],
          definition: 'Sem prova.',
          evidence: [{ snippetId: 't999', relation: 'explains' }],
        });
        return { concepts };
      }
      case 'merge-concepts': {
        const cs = input.concepts as Array<{ id: string; name: string }>;
        const mp = cs.find((c) => c.name === 'Media plan');
        const pm = cs.find((c) => c.name === 'Plano de mídia');
        return {
          groups:
            mp && pm ? [{ keepId: mp.id, mergeIds: [pm.id], canonicalName: 'Media plan' }] : [],
        };
      }
      case 'link-prerequisites': {
        const cs = input.concepts as Array<{
          id: string;
          name: string;
          snippets: Array<{ id: string }>;
        }>;
        const mp = cs.find((c) => c.name === 'Media plan');
        const fl = cs.find((c) => c.name === 'Flight');
        return {
          prerequisites:
            mp && fl
              ? [
                  {
                    beforeId: fl.id,
                    afterId: mp.id,
                    snippetId: mp.snippets[0]!.id,
                    rationale: 'Um media plan é feito de flights.',
                  },
                  {
                    beforeId: mp.id,
                    afterId: fl.id,
                    snippetId: mp.snippets[0]!.id,
                    rationale: 'ciclo, deve ser recusado',
                  },
                ]
              : [],
        };
      }
      case 'research-organization': {
        const topics = input.unexplainedConcepts as string[];
        this.researched.push(topics);
        return {
          pages: [
            {
              url: 'https://acme.example/sobre',
              title: 'Sobre a Acme',
              category: 'company',
              excerpts: [
                {
                  text: 'A Acme entrega mídia digital para anunciantes.',
                  about: 'o que a empresa faz',
                },
              ],
            },
          ],
          concepts: [
            {
              name: 'Flight',
              aliases: [],
              definition: 'Definição pública que não deve vencer a interna.',
              pageIndex: 0,
              excerptIndex: 0,
            },
            {
              name: 'Anunciante',
              aliases: ['advertiser'],
              definition: 'Quem compra mídia.',
              pageIndex: 0,
              excerptIndex: 0,
            },
          ],
        };
      }
      case 'plan-trail': {
        const request = String(input.request).toLowerCase();
        const cs = input.candidates as Array<{ id: string; name: string }>;
        const targets = cs
          .filter((c) => request.includes(c.name.toLowerCase()))
          .map((c) => ({ conceptId: c.id, why: 'citado no Pedido' }));
        const gaps = request.includes('orçamento')
          ? [{ topic: 'orçamento de mídia', reason: 'nenhum Conceito fala de orçamento' }]
          : [];
        return {
          title: `Entender ${targets.map((t) => cs.find((c) => c.id === t.conceptId)!.name).join(' e ') || 'o pedido'}`,
          targets,
          gaps,
        };
      }
      case 'write-script': {
        const snippets = input.snippets as Snip[];
        const first = snippets[0]!.id;
        const rewrite = Boolean(input.previous);
        const subject = String(input.subject);
        return {
          title: `Capítulo: ${subject}`,
          sections: [
            {
              kind: 'why_it_matters',
              heading: 'Por que importa',
              claims: [
                {
                  id: 'x1',
                  text: `${subject} organiza o trabalho de Media Delivery.`,
                  snippetIds: [first],
                },
              ],
            },
            {
              kind: 'concept',
              heading: 'O Conceito',
              claims: [
                {
                  id: 'x2',
                  text: `${subject} é definido nas Fontes.`,
                  snippetIds: [first, 'tNaoExiste'],
                },
                { id: 'x3', text: 'Afirmação sem prova nenhuma.', snippetIds: [] },
                // Na primeira tentativa vem um dado pessoal, que o Revisor de sensibilidade barra.
                ...(rewrite
                  ? []
                  : [{ id: 'x4', text: 'Fale com joana@acme.com.', snippetIds: [first] }]),
              ],
            },
            {
              kind: 'what_to_say',
              heading: 'O que dizer',
              claims: [{ id: 'x5', text: `Eu sei explicar ${subject}.`, snippetIds: [first] }],
            },
          ],
          gaps: [],
          seeAlso: [],
        };
      }
      case 'answer-question': {
        const snippets = input.snippets as Snip[];
        const question = String(input.question);
        return {
          tooBig: question.includes('tudo'),
          claims: [
            { id: 'r1', text: `Sobre ${question}: veja as Fontes.`, snippetIds: [snippets[0]!.id] },
            { id: 'r2', text: 'Inventado sem prova.', snippetIds: ['tNaoExiste'] },
          ],
        };
      }
      case 'review-sensitivity': {
        const script = String(input.script);
        const m = /\((a\d+)\) [^\n]*@acme\.com/.exec(script);
        return m
          ? {
              approved: false,
              issues: [{ claimId: m[1], problem: 'e-mail de pessoa', action: 'remove' }],
            }
          : { approved: true, issues: [] };
      }
      case 'review-fidelity':
      case 'review-freshness':
      case 'review-didactics':
        return { approved: true, issues: [] };
      case 'plan-scenes': {
        const claimIds = [...String(input.script).matchAll(/\((a\d+)\)/g)].map((m) => m[1]!);
        const [first, ...others] = claimIds;
        const last = others.pop();
        return {
          scenes: [
            {
              section: 'why_it_matters',
              type: 'title',
              data: {
                kicker: 'Capítulo',
                title: 'Media plan',
                subtitle: 'O que é e por que importa',
                icons: ['document', 'chart'],
              },
              narration: 'Vamos falar de media plan.',
              claimIds: first ? [first] : [],
            },
            {
              section: 'concept',
              type: 'definition',
              data: {
                term: 'Media plan',
                aliases: ['MP'],
                definition: 'Reúne os flights de uma campanha.',
                icon: 'document',
              },
              narration: 'Um media plan reúne os flights.',
              claimIds: others,
            },
            {
              section: 'in_practice',
              type: 'system',
              data: {
                heading: 'Quem fala com quem',
                nodes: [
                  { id: 'web', label: 'portal', icon: 'browser', column: 1 },
                  { id: 'api', label: 'trafficking-api', icon: 'server', column: 2 },
                  { id: 'db', label: 'planos', icon: 'database', column: 3 },
                ],
                steps: [
                  { from: 'web', to: 'api', label: 'envia o media plan', carry: 'document' },
                  { from: 'api', to: 'db', label: 'grava os flights' },
                ],
              },
              narration: 'O portal manda o plano para a api, que grava os flights.',
              claimIds: [],
            },
            // Dados inválidos (flow com um passo só): vira slide.
            {
              section: 'concept',
              type: 'flow',
              data: { heading: 'Fluxo', steps: [{ label: 'só um' }] },
              narration: 'Um fluxo curto. Com duas frases.',
              claimIds: [],
            },
            {
              section: 'concept',
              type: 'checkpoint',
              data: { question: 'Faz sentido o que é um media plan?' },
              narration: 'Faz sentido?',
              claimIds: [],
            },
          ],
          // A última afirmação fica de fora de propósito: o pipeline precisa incluí-la.
          _forgot: last,
        };
      }
      case 'triage-change':
        return { matters: String(input.after).includes('NOVO SENTIDO'), reason: 'mudou o sentido' };
      default:
        throw new Error(`tarefa sem resposta falsa: ${name}`);
    }
  }
}

export interface World {
  deps: Deps;
  pipeline: PipelineDeps;
  repo: DrizzleGraphRepository;
  learning: DrizzleLearningRepository;
  db: Db;
  llm: FakeLlm;
  sourceId: string;
  origin: string;
  write(path: string, content: string): void;
  git(...args: string[]): void;
  close(): Promise<void>;
}

export const createWorld = async (): Promise<World> => {
  const admin = createDb(DB_URL);
  await admin.db.execute(
    sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`,
  );
  await admin.close();
  await runMigrations(DB_URL);
  const conn = createDb(DB_URL);
  const repo = new DrizzleGraphRepository(conn.db);
  const learning = new DrizzleLearningRepository(conn.db);
  const llm = new FakeLlm();

  const work = mkdtempSync(join(tmpdir(), 'onboarded-e2e-'));
  const origin = join(work, 'origin');
  const write = (path: string, content: string) => {
    mkdirSync(dirname(join(origin, path)), { recursive: true });
    writeFileSync(join(origin, path), content);
  };
  const git = (...args: string[]) =>
    void execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
      cwd: origin,
    });

  mkdirSync(origin, { recursive: true });
  git('init', '-q', '-b', 'main');
  write('README.md', '# Ad Platform\n\nPlataforma de Media Delivery.\n');
  write('package.json', '{"name":"ad-platform"}');
  write('services/trafficking/package.json', '{"name":"trafficking"}');
  write(
    'services/trafficking/src/media-plan.ts',
    'export interface MediaPlan {\n  flights: Flight[];\n}\n\nexport interface Flight {\n  start: Date;\n  end: Date;\n}\n',
  );
  write(
    'docs/glossario.md',
    '# Glossário\n\n## Media plan\n\nUm media plan (MP) reúne os flights de uma campanha.\n\n## Flight\n\nPeríodo em que um anúncio roda.\n',
  );
  write('docs/velho.md', '# Velho\n\nDocumento que vai sumir.\n');
  write('.env', 'SECRET=abc');
  write('CODEOWNERS', '* @acme/plataforma\n/services/trafficking/ @acme/trafficking\n');
  git('add', '-A');
  git('commit', '-qm', 'init');

  const organization = {
    name: 'Acme',
    website: 'https://acme.example',
    myTeam: 'acme/trafficking',
  };
  const embeddings = new HashEmbeddings();
  const deps: Deps = {
    repo,
    connectors: new Map<SourceKind, SourceConnector>([
      ['github', new LocalGitConnector(origin, join(work, 'data'))],
    ]),
    llm,
    embeddings,
    tasks: {
      extractConcepts: extractConceptsTask,
      mergeConcepts: mergeConceptsTask,
      linkPrerequisites: linkPrerequisitesTask,
      research: researchTask,
    },
    organization,
    logger: silent,
  };
  const { runResearcher } = await import('@onboarded/fontes');
  const pipeline: PipelineDeps = {
    graph: repo,
    learning,
    llm,
    embeddings,
    organization,
    logger: silent,
    tasks: {
      planTrail: planTrailTask,
      writeScript: writeScriptTask,
      reviewFidelity: reviewFidelityTask,
      reviewFreshness: reviewFreshnessTask,
      reviewDidactics: reviewDidacticsTask,
      reviewSensitivity: reviewSensitivityTask,
      triageChange: triageChangeTask,
      answerQuestion: answerQuestionTask,
    },
    research: async (topics) => void (await runResearcher(deps, { topics })),
  };
  const sourceId = (
    await repo.upsertSource({ kind: 'github', name: 'acme/ad-platform', config: {} })
  ).id;

  return {
    deps,
    pipeline,
    repo,
    learning,
    db: conn.db,
    llm,
    sourceId,
    origin,
    write,
    git,
    close: async () => {
      await conn.close();
      rmSync(work, { recursive: true, force: true });
    },
  };
};
