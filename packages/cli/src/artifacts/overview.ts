/**
 * `overview.json`: the first file an agent reads. The app at a glance,
 * computed from the artifacts alone, sorted by id, so it is as deterministic as they are.
 */
import type { Artifacts, ArtifactNode, Overview } from '@helpwright/core';
import { orphansOf } from './derived.ts';

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sortedUnique = (ids: Iterable<string>) => [...new Set(ids)].sort(byId);
const CONTAINED = ['action', 'field', 'message', 'setting'] as const;

export function overview(artifacts: Artifacts): Overview {
  const { manifest, nodes, edges, derived } = artifacts;
  const byNode = new Map<string, ArtifactNode>(nodes.map((n) => [n.id, n]));
  // A text in the default locale, or null when it has none there.
  const text = (id: string | null) => {
    const s = id ? byNode.get(id) : undefined;
    return s?.kind === 'string' ? (s.values[manifest.default_locale] ?? null) : null;
  };

  const screenOf = new Map<string, string>();
  const reachedVia = new Map<string, string[]>();
  for (const e of edges) {
    if (e.type === 'contains') screenOf.set(e.to, e.from);
    if (e.type === 'reached_via') reachedVia.set(e.to, [...(reachedVia.get(e.to) ?? []), e.from]);
  }
  const opens = new Map<string, string[]>();
  const contains = new Map<string, Partial<Record<(typeof CONTAINED)[number], number>>>();
  for (const e of edges) {
    // From a screen itself: it moves on without a tap.
    const screen = byNode.get(e.from)?.kind === 'screen' ? e.from : screenOf.get(e.from);
    if (e.type === 'navigates_to' && screen !== undefined) {
      opens.set(screen, [...(opens.get(screen) ?? []), e.to]);
    }
    const kind = byNode.get(e.to)?.kind;
    if (e.type === 'contains' && CONTAINED.some((k) => k === kind)) {
      const counts = contains.get(e.from) ?? {};
      const k = kind as (typeof CONTAINED)[number];
      counts[k] = (counts[k] ?? 0) + 1;
      contains.set(e.from, counts);
    }
  }
  const orphans = orphansOf(derived.paths);

  const screenTypes: Overview['counts']['screens'] = {};
  for (const n of nodes)
    if (n.kind === 'screen') screenTypes[n.type] = (screenTypes[n.type] ?? 0) + 1;

  const gaps: Overview['gaps'] = {};
  for (const g of derived.gaps) gaps[g.kind] = (gaps[g.kind] ?? 0) + 1;

  return {
    app: manifest.app,
    default_locale: manifest.default_locale,
    locales: manifest.locales,
    platforms: manifest.platforms,
    entries: derived.paths.entries,
    ...(derived.paths.roots ? { roots: derived.paths.roots } : {}),
    sections: nodes.flatMap((n) =>
      n.kind === 'nav_section'
        ? [
            {
              id: n.id,
              type: n.type,
              label: text(n.label),
              ...(n.icon ? { icon: n.icon } : {}),
              screens: sortedUnique(reachedVia.get(n.id) ?? []),
            },
          ]
        : [],
    ),
    screens: nodes.flatMap((n) =>
      n.kind === 'screen'
        ? [
            {
              id: n.id,
              type: n.type,
              title: text(n.title),
              routes: n.routes,
              entry: n.entry,
              source: `${n.source.file}:${n.source.line}`,
              opens: sortedUnique(opens.get(n.id) ?? []),
              contains: contains.get(n.id) ?? {},
              orphan: orphans.has(n.id),
            },
          ]
        : [],
    ),
    flows: derived.flows.map((f) => ({
      id: f.id,
      screen: f.steps[0] ?? '',
      steps: f.steps.length,
    })),
    counts: {
      nodes: manifest.coverage.nodes,
      screens: screenTypes,
      edges: manifest.coverage.edges,
    },
    gaps,
    inventory: manifest.coverage.inventory,
  };
}
