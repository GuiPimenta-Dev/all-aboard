import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { extractBrandTask } from '@onboarded/llm';
import { createContainer, createQueue, enqueue, syncSources } from '@onboarded/container';
import {
  embedPendingSnippets,
  extractConcepts,
  linkPrerequisites,
  mergeConcepts,
  readBrandSignals,
  runResearcher,
} from '@onboarded/fontes';
import {
  chapterToMarkdown,
  costReport,
  planVideo,
  produceVideo,
  detectOutdatedChapters,
  editTrail,
  generateChapter,
  generateTrail,
  planTrail,
  reportConfusion,
  trailProgress,
  welcomeTrail,
  type TrailProgress,
} from '@onboarded/pipeline';
import { allSourceNodeIds, runPipeline } from './pipeline.js';

const HELP = `onboarded <comando>

  migrate              aplica as migrações do banco
  sources              grava as Fontes do onboarded.yaml e lista
  scan [--source X]    varre as Fontes (todas ou uma) e roda o M1 em sequência
       [--no-concepts] só ingestão e vetores, sem LLM
       [--research]    roda também o Pesquisador
  concepts [--all]     extrai Conceitos (dos nós alterados ou de --all), funde e liga pré-requisitos
  research             roda só o Pesquisador
  embed                calcula vetores pendentes
  stats                números do grafo
  search <texto>       busca híbrida nos Trechos
  enqueue <job>        manda um job para o worker (scan-all, research, merge-concepts...)

  ask "<Pedido>"       monta a Trilha de um Pedido (rascunho)  [--yes gera em seguida] [--lang pt-BR]
  welcome              monta a Trilha de boas-vindas           [--yes gera em seguida]
  trails               lista as Trilhas
  trail <id>           mostra uma Trilha e o progresso
       [--remove <capítuloId>] [--add <conceitoId>]  ajusta o rascunho
  generate <trailId>   gera todos os Capítulos da Trilha
  chapter <id>         mostra um Capítulo em Markdown (e marca como visto)  [--regenerate]
  understood <id>      "entendi" para um Capítulo
  confused <id> --trail <trailId> --note "o que ficou confuso"
  outdated             confere o frescor dos Capítulos e refaz os desatualizados

  video <capítuloId>   faz (ou refaz) o vídeo de um Capítulo pronto e diz onde está o arquivo
  brand                lê a Identidade visual do site e renderiza uma Cena de prévia
  cost                 custo médio por Capítulo (narração, LLM, render)
`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    source: { type: 'string' },
    'no-concepts': { type: 'boolean', default: false },
    research: { type: 'boolean', default: false },
    all: { type: 'boolean', default: false },
    limit: { type: 'string', default: '10' },
    yes: { type: 'boolean', default: false },
    lang: { type: 'string', default: 'pt-BR' },
    remove: { type: 'string', multiple: true },
    add: { type: 'string', multiple: true },
    trail: { type: 'string' },
    note: { type: 'string' },
    regenerate: { type: 'boolean', default: false },
  },
});

const [cmd, ...rest] = positionals;
if (!cmd || cmd === 'help') {
  console.log(HELP);
  process.exit(0);
}

const c = await createContainer({ name: 'cli', migrate: true, videoInline: true });
const print = (x: unknown) => console.log(JSON.stringify(x, null, 2));

const ICON: Record<string, string> = {
  ready: '✓',
  pending: '○',
  scripting: '✎',
  reviewing: '⌕',
  failed: '✗',
  outdated: '↻',
};
const showProgress = (p: TrailProgress | null) => {
  if (!p) return console.log('Trilha não encontrada');
  console.log(
    `\n${p.trail.title}  [${p.trail.status}]  ${p.done}/${p.total} prontos   (id ${p.trail.id})`,
  );
  if (p.trail.statusReason) console.log(`  ${p.trail.statusReason}`);
  p.chapters.forEach((c, i) =>
    console.log(
      `  ${String(i + 1).padStart(2)}. ${ICON[c.status] ?? '?'} ${c.title}${c.reused ? ' (reaproveitado)' : ''}  ${c.chapterId}${c.statusReason ? `\n        ${c.statusReason}` : ''}`,
    ),
  );
  for (const g of p.trail.gaps) console.log(`  ! ${g.topic}: ${g.reason}`);
};
const generateAndShow = async (trailId: string) => {
  const r = await generateTrail(c.pipeline, trailId, (p) =>
    console.log(`  ${p.done}/${p.total} Capítulos prontos`),
  );
  if (!r.ok) throw new Error(r.error.message);
  showProgress(await trailProgress(c.pipeline, trailId));
};

try {
  switch (cmd) {
    case 'migrate':
      console.log('banco em dia');
      break;
    case 'sources':
      print((await syncSources(c)).map((s) => ({ id: s.id, kind: s.kind, name: s.name })));
      break;
    case 'scan': {
      await syncSources(c);
      const sources = await c.repo.listSources();
      const pick = values.source
        ? sources.filter((s) => s.name === values.source || s.id === values.source)
        : undefined;
      if (values.source && !pick?.length)
        throw new Error(`Fonte "${values.source}" não está no onboarded.yaml`);
      print(
        await runPipeline(c, {
          sourceIds: pick?.map((s) => s.id),
          concepts: !values['no-concepts'],
          research: values.research,
        }),
      );
      break;
    }
    case 'concepts': {
      const ids = await allSourceNodeIds(c);
      if (values.all) await extractConcepts(c.deps, ids);
      else
        console.log(
          'dica: use --all para extrair de todos os nós; sem isso só funde e liga pré-requisitos',
        );
      print(await mergeConcepts(c.deps));
      print(await linkPrerequisites(c.deps));
      break;
    }
    case 'research':
      print(await runResearcher(c.deps));
      await embedPendingSnippets(c.deps);
      break;
    case 'embed':
      print({ embedded: await embedPendingSnippets(c.deps) });
      break;
    case 'stats':
      print(await c.repo.stats());
      break;
    case 'search': {
      const q = rest.join(' ');
      const [embedding] = await c.embeddings.embed([q], 'query');
      const hits = await c.repo.searchSnippets({ embedding, text: q, limit: Number(values.limit) });
      for (const h of hits)
        console.log(
          `${h.score.toFixed(4)}  ${h.snippet.locator}\n    ${h.snippet.text.slice(0, 160).replace(/\s+/g, ' ')}`,
        );
      break;
    }
    case 'enqueue': {
      const queue = createQueue(c.env.REDIS_URL);
      const job = await enqueue(queue, rest[0] as 'scan-all', {});
      console.log(`job ${job.name} (${job.id}) na fila`);
      await queue.close();
      break;
    }
    case 'ask': {
      const r = await planTrail(c.pipeline, rest.join(' '), values.lang);
      if (!r.ok) throw new Error(r.error.message);
      showProgress(await trailProgress(c.pipeline, r.value.trail.id));
      if (values.yes) await generateAndShow(r.value.trail.id);
      else
        console.log(
          `\nAjuste com "trail ${r.value.trail.id} --remove/--add" e gere com "generate ${r.value.trail.id}".`,
        );
      break;
    }
    case 'welcome': {
      const r = await welcomeTrail(c.pipeline, values.lang);
      if (!r.ok) throw new Error(r.error.message);
      showProgress(await trailProgress(c.pipeline, r.value.id));
      if (values.yes) await generateAndShow(r.value.id);
      break;
    }
    case 'trails':
      for (const t of await c.learning.listTrails())
        console.log(`${t.id}  [${t.status}]  ${t.title}  (${t.items.length} Capítulos)`);
      break;
    case 'trail': {
      const id = rest[0]!;
      if (values.remove?.length || values.add?.length) {
        const r = await editTrail(c.pipeline, id, {
          remove: values.remove,
          addConcepts: values.add,
        });
        if (!r.ok) throw new Error(r.error.message);
      }
      showProgress(await trailProgress(c.pipeline, id));
      break;
    }
    case 'generate':
      await generateAndShow(rest[0]!);
      break;
    case 'chapter': {
      const id = rest[0]!;
      if (values.regenerate) {
        const r = await generateChapter(c.pipeline, id);
        if (!r.ok) throw new Error(r.error.message);
      }
      const ch = await c.learning.getChapter(id);
      if (!ch?.currentVersionId)
        throw new Error(
          ch ? `Capítulo ainda não tem Roteiro (${ch.status})` : 'Capítulo não existe',
        );
      const v = (await c.learning.getVersion(ch.currentVersionId))!;
      console.log(chapterToMarkdown(ch, v, await c.learning.citations(v.id)));
      await c.learning.markSeen(id);
      break;
    }
    case 'understood':
      await c.learning.addFeedback({ chapterId: rest[0]!, kind: 'understood', note: null });
      console.log('anotado');
      break;
    case 'confused': {
      if (!values.trail || !values.note)
        throw new Error('use --trail <id> --note "o que ficou confuso"');
      const r = await reportConfusion(c.pipeline, values.trail, rest[0]!, values.note);
      if (!r.ok) throw new Error(r.error.message);
      showProgress(await trailProgress(c.pipeline, values.trail));
      break;
    }
    case 'outdated': {
      const r = await detectOutdatedChapters(c.pipeline);
      if (!r.ok) throw new Error(r.error.message);
      print(r.value);
      for (const id of r.value.outdated) await generateChapter(c.pipeline, id);
      break;
    }
    case 'video': {
      if (!c.video) throw new Error(c.videoOff!);
      const planned = await planVideo(c.pipeline, c.video, rest[0]!);
      if (!planned.ok) throw new Error(planned.error.message);
      const produced = await produceVideo(c.pipeline, c.video, planned.value.id);
      if (!produced.ok) throw new Error(produced.error.message);
      const v = produced.value;
      console.log(
        `vídeo pronto: ${Math.round((v.durationMs ?? 0) / 1000)}s, ${v.scenes.length} Cenas`,
      );
      console.log(`arquivo: ${await c.storage.getFile(v.videoKey!)}`);
      break;
    }
    case 'brand': {
      if (!c.config.organization.website)
        throw new Error('falta organization.website no onboarded.yaml');
      const signals = await readBrandSignals(c.config.organization.website);
      if (!signals.ok) throw new Error(signals.error.message);
      const r = await c.deps.llm.run(extractBrandTask, {
        organization: c.config.organization.name,
        website: c.config.organization.website,
        signals: signals.value,
      });
      if (!r.ok) throw new Error(r.error.message);
      const file = join(c.env.DATA_DIR, 'brand.json');
      await writeFile(file, JSON.stringify(r.value.output, null, 2));
      print(r.value.output);
      console.log(
        `salvo em ${file}. Ajuste o que quiser em "brand:" no onboarded.yaml (vence o que veio do site).`,
      );
      if (c.video) {
        const { theme } = await c.video.brand('pt-BR');
        const { RemotionRender } = await import('@onboarded/cenas/render');
        const preview = await new RemotionRender({
          workDir: join(c.env.DATA_DIR, 'render'),
          browserExecutable: c.env.CHROME_EXECUTABLE ?? null,
        }).renderScene({
          scene: {
            type: 'title',
            data: {
              kicker: 'Prévia',
              title: c.config.organization.name,
              subtitle: 'Assim os Capítulos vão ficar',
            },
          },
          section: 'Identidade visual',
          checkpointLabel: 'Faz sentido?',
          theme,
          audioPath: null,
          durationMs: 3000,
        });
        console.log(`prévia: ${preview.path}`);
      } else console.log(`(sem prévia: ${c.videoOff})`);
      break;
    }
    case 'cost': {
      if (!c.video) throw new Error(c.videoOff!);
      const chapters = await c.learning.listChapters({ status: 'ready' });
      print(
        await costReport(
          c.video,
          chapters.map((x) => x.id),
        ),
      );
      break;
    }
    default:
      console.log(HELP);
      process.exitCode = 1;
  }
} finally {
  await c.close();
}
