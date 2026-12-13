import { parseArgs } from 'node:util';
import { createContainer, createQueue, enqueue, syncSources } from '@onboarded/container';
import {
  embedPendingSnippets,
  extractConcepts,
  linkPrerequisites,
  mergeConcepts,
  runResearcher,
} from '@onboarded/fontes';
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
`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    source: { type: 'string' },
    'no-concepts': { type: 'boolean', default: false },
    research: { type: 'boolean', default: false },
    all: { type: 'boolean', default: false },
    limit: { type: 'string', default: '10' },
  },
});

const [cmd, ...rest] = positionals;
if (!cmd || cmd === 'help') {
  console.log(HELP);
  process.exit(0);
}

const c = await createContainer({ name: 'cli', migrate: true });
const print = (x: unknown) => console.log(JSON.stringify(x, null, 2));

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
    default:
      console.log(HELP);
      process.exitCode = 1;
  }
} finally {
  await c.close();
}
