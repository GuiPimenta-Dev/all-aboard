import { domainError, err, ok, type GraphNode, type RawItem, type Result } from '@onboarded/domain';
import type { Deps } from './types.js';

export interface IngestReport {
  sourceId: string;
  items: number;
  snippets: { created: number; changed: number; unchanged: number; removed: number };
  edges: number;
  removedNodes: number;
  /** Nós cujos Trechos mudaram: a extração de Conceitos roda de novo só neles. */
  changedNodeIds: string[];
}

/**
 * Varre uma Fonte e grava no Grafo: nós, Trechos (com versão estável) e ligações com prova.
 * Pode rodar de novo sem duplicar nada (decisão 73).
 */
export const ingestSource = async (
  deps: Pick<Deps, 'repo' | 'connectors' | 'logger'>,
  sourceId: string,
): Promise<Result<IngestReport>> => {
  const { repo, logger } = deps;
  const source = await repo.getSource(sourceId);
  if (!source) return err(domainError('ingest.no_source', `Fonte ${sourceId} não existe`));
  const connector = deps.connectors.get(source.kind);
  if (!connector)
    return err(domainError('ingest.no_connector', `sem conector para ${source.kind}`));

  logger.info('varrendo Fonte', { source: source.name, kind: source.kind });
  const scan = await connector.scan(source);
  if (!scan.ok) return scan;

  const report: IngestReport = {
    sourceId,
    items: scan.value.items.length,
    snippets: { created: 0, changed: 0, unchanged: 0, removed: 0 },
    edges: 0,
    removedNodes: 0,
    changedNodeIds: [],
  };

  // 1ª passada: nós e Trechos.
  const nodeByKey = new Map<string, GraphNode>();
  for (const item of scan.value.items) {
    const node = await repo.upsertNode({
      kind: item.nodeKind,
      key: item.key,
      name: item.name,
      summary: item.summary,
      sourceId,
      url: item.url,
      attributes: item.attributes,
    });
    nodeByKey.set(item.key, node);
    let changed = false;
    for (const s of item.snippets) {
      const r = await repo.upsertSnippet({ ...s, sourceId, nodeId: node.id, isPublic: false });
      report.snippets[r.status]++;
      if (r.status !== 'unchanged') changed = true;
    }
    const removed = await repo.pruneSnippetsOfNode(
      node.id,
      item.snippets.map((s) => s.locator),
    );
    report.snippets.removed += removed;
    if (changed || removed) report.changedNodeIds.push(node.id);
  }

  // 2ª passada: ligações. Toda ligação aponta o Trecho que a prova.
  for (const item of scan.value.items) {
    report.edges += await linkItem(deps, sourceId, source.kind, item, nodeByKey.get(item.key)!);
  }

  // O que sumiu da Fonte é apagado (decisão 83).
  if (scan.value.complete) {
    const keep = new Set(scan.value.complete.keys);
    for (const kind of scan.value.complete.kinds) {
      for (let offset = 0; ; offset += 1000) {
        const existing = await repo.listNodes({ kind, sourceId, limit: 1000, offset });
        const gone = existing.filter((n) => !keep.has(n.key)).map((n) => n.id);
        await repo.deleteNodes(gone);
        report.removedNodes += gone.length;
        if (existing.length < 1000) break;
        offset -= gone.length;
      }
    }
  }

  await repo.markScanned(sourceId, scan.value.cursor);
  logger.info('Fonte varrida', {
    source: source.name,
    ...report.snippets,
    items: report.items,
    removedNodes: report.removedNodes,
  });
  return ok(report);
};

const linkItem = async (
  { repo }: Pick<Deps, 'repo'>,
  sourceId: string,
  sourceKind: string,
  item: RawItem,
  node: GraphNode,
): Promise<number> => {
  const origin = `ingest:${sourceKind}:${item.key}`;
  await repo.deleteEdgesByOrigin(origin);
  let n = 0;
  for (const link of item.links) {
    let target = await repo.findNodeByKey(link.targetKind, link.targetKey);
    // Alvo ainda não visto (ex.: ticket de outra Fonte): nasce como esboço e é completado quando a Fonte dele for varrida.
    target ??= await repo.upsertNode({
      kind: link.targetKind,
      key: link.targetKey,
      name: link.targetName ?? link.targetKey,
    });
    const proof = link.proofLocator ? await repo.findSnippet(sourceId, link.proofLocator) : null;
    const [fromId, toId] = link.direction === 'out' ? [node.id, target.id] : [target.id, node.id];
    await repo.upsertEdge({
      kind: link.kind,
      fromId,
      toId,
      snippetId: proof?.id ?? null,
      rationale: link.rationale ?? null,
      origin,
    });
    n++;
  }
  return n;
};
