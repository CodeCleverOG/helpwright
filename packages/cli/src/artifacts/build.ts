/**
 * Builds all the artifacts of one app from the engine's output: hashes, derived indexes and
 * the manifest with its coverage stats. Pure and deterministic: same input, same artifacts.
 */
import {
  Artifacts,
  SCHEMA_VERSION,
  TOOL_NAME,
  type ArtifactNode,
  type Manifest,
} from '@helpwright/core';
import { cover, type CoveragePlace } from '../engine/coverage.ts';
import { compareEdges, type Extraction } from '../engine/extract.ts';
import { orderValues } from '../engine/text.ts';
import { errorsIndex, flowsIndex, gapsIndex, orphansOf, pathsIndex } from './derived.ts';
import { withHashes } from './hash.ts';

/** What the manifest says about the app and the scan, besides what the artifacts itself shows. */
export interface ScanFacts {
  toolVersion: string;
  app: Manifest['app'];
  platforms: Manifest['platforms'];
  defaultLocale: string;
  profiles: string[];
  toolchain: Record<string, string>;
}

/**
 * The locale of the app's own words: the configured one (`default_locale`, `en` unless set), or,
 * when the app's translations have no file for it but a regional form of its language
 * (`en-US.json` for `en`), that form, first by name. Different languages are left
 * as configured: only the app's author knows which is its own.
 */
export function appLocale(nodes: Extraction['nodes'], configured: string): string {
  const translated = new Set<string>();
  for (const n of nodes)
    if (n.kind === 'string' && n.key !== null)
      for (const l of Object.keys(n.values)) translated.add(l);
  if (translated.size === 0 || translated.has(configured)) return configured;
  const lang = (l: string) => l.split(/[_-]/)[0];
  return [...translated].sort().find((l) => lang(l) === lang(configured)) ?? configured;
}

export function buildArtifacts(e: Extraction, scan: ScanFacts): Artifacts {
  // Engine edges are checked by the contract below (`Artifacts.parse`), so the cast is safe.
  const edges = [...e.edges].sort(compareEdges) as Artifacts['edges'];
  // The texts read from code are in the app's language: they move to its locale with the rest.
  const locale = appLocale(e.nodes, scan.defaultLocale);
  const moved = e.nodes.map((n) => {
    if (locale === scan.defaultLocale || n.kind !== 'string') return n;
    const { [scan.defaultLocale]: text, ...rest } = n.values;
    const values =
      text === undefined || Object.hasOwn(rest, locale) ? n.values : { ...rest, [locale]: text };
    return { ...n, values: orderValues(values, locale) };
  });
  const sorted = [...moved].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const nodes: ArtifactNode[] = withHashes(sorted, edges, locale);
  const paths = pathsIndex(nodes, edges);
  // A screen no entry reaches and nothing opens is code Helpwright didn't explain either: the
  // gap points at it. The screens below it have paths from it, so they are no gaps.
  const orphans = orphansOf(paths);
  // A UI item is linked when one of its screens has a path from an entry (not from an orphan).
  const entries = new Set(paths.entries);
  const unlinked = paths.screens
    .filter((s) => !s.paths.some((p) => entries.has(p.start)))
    .map((s) => s.screen);
  const orphanGaps = nodes
    .filter((n) => orphans.has(n.id))
    .map((n) => ({
      kind: 'orphan_screen' as const,
      file: n.source.file,
      line: n.source.line,
      detail: n.id,
      // Where code that runs creates it. None: Helpwright found no code that opens it.
      ...(e.openedAt?.[n.id] ? { opened_at: e.openedAt[n.id] } : {}),
    }));
  const covered = cover({
    items: e.inventory,
    places: [...placesOf(nodes, edges, locale), ...(e.linkedPlaces ?? [])],
    reached: e.reached,
    excluded: e.excluded,
    declarations: e.codeIndex.declarations,
    orphans: unlinked,
    generated: e.generated ?? [],
  });
  const derived = {
    paths,
    flows: flowsIndex(e.submits),
    errors: errorsIndex(nodes, edges, e.submits),
    gaps: gapsIndex([...e.gaps, ...orphanGaps, ...covered.gaps]),
  };
  const gapCount = (kind: Artifacts['derived']['gaps'][number]['kind']) =>
    derived.gaps.filter((g) => g.kind === kind).length;

  const kinds: Partial<Record<ArtifactNode['kind'], number>> = {};
  const confidence = { exact: 0, inferred: 0, traced: 0 };
  for (const n of nodes) {
    kinds[n.kind] = (kinds[n.kind] ?? 0) + 1;
    confidence[n.source.confidence]++;
  }
  for (const edge of edges) if (edge.source) confidence[edge.source.confidence]++;
  const locales = new Set<string>([locale]);
  for (const n of nodes)
    if (n.kind === 'string') for (const l of Object.keys(n.values)) locales.add(l);

  const manifest: Manifest = {
    schema_version: SCHEMA_VERSION,
    tool: { name: TOOL_NAME, version: scan.toolVersion },
    app: scan.app,
    stack: { language: 'dart', framework: 'flutter' },
    platforms: [...scan.platforms].sort(),
    locales: [...locales].sort(),
    default_locale: locale,
    profiles: [...scan.profiles].sort(),
    toolchain: scan.toolchain,
    coverage: {
      nodes: kinds,
      edges: edges.length,
      actions_labeled: nodes.filter((n) => n.kind === 'action' && n.label !== null).length,
      confidence,
      opaque_ui: gapCount('opaque_ui'),
      opaque_conditions: nodes.filter((n) => n.kind === 'condition' && n.type === 'opaque').length,
      unresolved_effects: gapCount('unresolved_effect'),
      // One key missing in many places is one missing translation.
      unresolved_strings: new Set(
        derived.gaps.filter((g) => g.kind === 'unresolved_string').map((g) => g.detail),
      ).size,
      orphan_screens: orphans.size,
      packages_without_profile: e.packagesRead,
      inventory: covered.stats,
    },
  };
  // The contract checks shapes and integrity: broken artifacts are a bug, never written.
  return Artifacts.parse({ manifest, nodes, edges, derived });
}

/** Where each fact sits, with the words it shows and the screen it belongs to. */
function placesOf(
  nodes: readonly ArtifactNode[],
  edges: Artifacts['edges'],
  locale: string,
): CoveragePlace[] {
  const forms = new Map<string, string[]>();
  for (const n of nodes) if (n.kind === 'string') forms.set(n.id, stringForms(n, locale));
  const screenOf = new Map<string, string>();
  for (const e of edges)
    if (e.type === 'contains' && e.from.startsWith('screen.')) screenOf.set(e.to, e.from);
  const host = (id: string): string[] => {
    if (id.startsWith('screen.')) return [id];
    const screen = screenOf.get(id);
    return screen ? [screen] : [];
  };
  const cited = new Map<string, Set<string>>();
  const cite = (id: string | null | undefined, screens: readonly string[]) => {
    if (!id || !forms.has(id)) return;
    const set = cited.get(id) ?? new Set<string>();
    for (const screen of screens) set.add(screen);
    cited.set(id, set);
  };
  for (const n of nodes) for (const id of textIds(n)) cite(id, host(n.id));
  const words = (ids: readonly (string | null | undefined)[]) => [
    ...new Set(ids.flatMap((id) => (id ? (forms.get(id) ?? []) : []))),
  ];
  const places: CoveragePlace[] = [];
  for (const n of nodes) {
    places.push({
      file: n.source.file,
      line: n.source.line,
      ...(n.source.symbol ? { symbol: n.source.symbol } : {}),
      texts: n.kind === 'string' ? (forms.get(n.id) ?? []) : words(textIds(n)),
      screens: n.kind === 'string' ? [...(cited.get(n.id) ?? [])] : host(n.id),
    });
  }
  for (const e of edges) {
    if (!e.source) continue;
    places.push({
      file: e.source.file,
      line: e.source.line,
      ...(e.source.symbol ? { symbol: e.source.symbol } : {}),
      texts: [],
      screens: host(e.from),
    });
  }
  return places;
}

/** The string as shown, and `{key}` for a translation, which is how the inventory writes it. */
function stringForms(n: Extract<ArtifactNode, { kind: 'string' }>, locale: string): string[] {
  const out: string[] = [];
  const value = n.values[locale];
  if (value) out.push(value);
  if (n.key) out.push(`{${n.key}}`);
  return out;
}

/** String ids a node shows. */
function textIds(n: ArtifactNode): (string | null | undefined)[] {
  switch (n.kind) {
    case 'screen':
      return [n.title, ...(n.texts ?? []).map((t) => t.text)];
    case 'action':
      return [
        n.label,
        ...(n.label_variants ?? []).map((v) => v.label),
        ...(n.effects ?? []).flatMap((effect) => effect.texts ?? []),
      ];
    case 'field':
      return [n.label, n.hint];
    case 'message':
      return [n.text, n.title];
    case 'setting':
      return [n.label];
    default:
      return [];
  }
}
