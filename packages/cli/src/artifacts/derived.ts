/**
 * Derived indexes (`fixtures/README.md` § Derived indexes), computed from the
 * graph alone, so they are as deterministic as the artifacts. Everything is sorted by id, never by
 * location, so moving code doesn't reorder them.
 */
import type { Artifacts, ArtifactEdge, ArtifactNode } from '@helpwright/core';

/** A form submit and its screen's fields in UI order (from the engine; not a artifact fact). */
export interface SubmitFact {
  action: string;
  screen: string;
  fields: string[];
}

/**
 * Shortest paths kept per screen. Counting all of them can grow exponentially in a large app;
 * the first ones in id order are kept, so the index stays deterministic and small.
 */
export const MAX_PATHS = 10;

type Node = Pick<ArtifactNode, 'id' | 'kind'> & { entry?: boolean; type?: string };
type Edge = Pick<ArtifactEdge, 'from' | 'type' | 'to'> & {
  when?: string[] | undefined;
  via?: Hop['via'];
};
type Path = Artifacts['derived']['paths']['screens'][number]['paths'][number];
type Hop = Path['hops'][number];

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sortedUnique = (ids: Iterable<string>) => [...new Set(ids)].sort(byId);

function comparePaths(a: Path, b: Path): number {
  const keyA = [a.start, ...a.hops.flatMap((h) => [h.action, h.to, h.via ?? ''])];
  const keyB = [b.start, ...b.hops.flatMap((h) => [h.action, h.to, h.via ?? ''])];
  for (let i = 0; i < Math.min(keyA.length, keyB.length); i++) {
    const c = byId(keyA[i] ?? '', keyB[i] ?? '');
    if (c !== 0) return c;
  }
  return keyA.length - keyB.length;
}

/**
 * Entries are the nav sections (except those a screen's tab action opens) plus the entry screens
 * not reached via one. Every screen is listed with all its shortest paths (up to
 * {@link MAX_PATHS}) over `navigates_to`, from any entry: a tab's root screen is at distance 0 from
 * its section. A screen no entry reaches gets its paths from a root (an orphan): one nothing
 * opens, else the first by id of a loop of screens that only open each other.
 */
export function pathsIndex(
  nodes: readonly Node[],
  edges: readonly Edge[],
): Artifacts['derived']['paths'] {
  const screens = nodes
    .filter((n) => n.kind === 'screen')
    .map((n) => n.id)
    .sort(byId);
  // A tab a screen's own tab action opens (a shell without a router) is reached through that
  // screen, so its section is not where paths start.
  const tabbed = new Set(
    edges.flatMap((e) =>
      e.type === 'navigates_to' && 'mode' in e && e.mode === 'tab' ? [e.to] : [],
    ),
  );
  const opened = new Set(
    edges.filter((e) => e.type === 'reached_via' && tabbed.has(e.from)).map((e) => e.to),
  );
  const sections = nodes
    .filter((n) => n.kind === 'nav_section' && !opened.has(n.id))
    .map((n) => n.id)
    .sort(byId);
  const reachedVia = new Map<string, string[]>();
  const viaTab = new Set<string>();
  const screenOf = new Map<string, string>();
  const hops = new Map<string, Hop[]>();
  for (const e of edges) {
    if (e.type === 'reached_via') {
      reachedVia.set(e.to, [...(reachedVia.get(e.to) ?? []), e.from]);
      viaTab.add(e.from);
    }
    if (e.type === 'contains') screenOf.set(e.to, e.from);
  }
  for (const e of edges) {
    if (e.type !== 'navigates_to') continue;
    // A screen that moves on by itself is its own hop's action.
    const from = e.from.startsWith('screen.') ? e.from : screenOf.get(e.from);
    if (from === undefined) continue;
    const list = hops.get(from) ?? [];
    const via = e.via;
    if (!list.some((h) => h.action === e.from && h.to === e.to && h.via === via))
      list.push({ action: e.from, to: e.to, ...(via ? { via } : {}) });
    hops.set(from, list);
  }
  for (const list of hops.values())
    list.sort(
      (a, b) => byId(a.action, b.action) || byId(a.to, b.to) || byId(a.via ?? '', b.via ?? ''),
    );

  const entryScreens = nodes
    .filter((n) => n.kind === 'screen' && n.entry === true && !viaTab.has(n.id))
    .map((n) => n.id);
  const entries = sortedUnique([...sections, ...entryScreens]);

  // Breadth-first from all entries at once; each screen keeps every path of its shortest length.
  const best = new Map<string, Path[]>();
  let frontier: string[] = [];
  // Screens an entry reaches keep only their paths from entries.
  const fromEntry = new Set<string>();
  const reach = (screen: string, path: Path) => {
    if (fromEntry.has(screen)) return;
    const known = best.get(screen);
    if (known === undefined) {
      best.set(screen, [path]);
      frontier.push(screen);
    } else if (known[0]?.hops.length === path.hops.length) known.push(path);
  };
  const trim = (s: string) =>
    best.set(s, (best.get(s) ?? []).sort(comparePaths).slice(0, MAX_PATHS));
  const spread = () => {
    frontier.forEach(trim);
    while (frontier.length > 0) {
      const level = [...new Set(frontier)].sort(byId);
      frontier = [];
      for (const from of level) {
        for (const hop of hops.get(from) ?? []) {
          const known = best.get(hop.to);
          if (
            known !== undefined &&
            known[0] &&
            known[0].hops.length <= (best.get(from)?.[0]?.hops.length ?? 0)
          )
            continue;
          for (const p of best.get(from) ?? [])
            reach(hop.to, { start: p.start, hops: [...p.hops, hop] });
        }
      }
      new Set(frontier).forEach(trim);
    }
  };
  for (const entry of entries) {
    const starts = entry.startsWith('nav_section.') ? (reachedVia.get(entry) ?? []) : [entry];
    for (const s of starts) reach(s, { start: entry, hops: [] });
  }
  spread();
  for (const s of best.keys()) fromEntry.add(s);
  // Screens no entry reaches: each one nothing opens is a root, and the screens below it
  // get their paths from there. Then, for a loop of screens that only open each other, its first
  // page by id (a dialog or sheet is opened from a page), else its first screen, until every
  // screen has a place.
  const hopTargets = new Set([...hops.values()].flatMap((list) => list.map((h) => h.to)));
  const roots: string[] = [];
  const root = (screen: string) => {
    roots.push(screen);
    reach(screen, { start: screen, hops: [] });
  };
  for (const s of screens) if (!best.has(s) && !hopTargets.has(s) && !viaTab.has(s)) root(s);
  spread();
  const overlay = new Set(
    nodes.flatMap((n) =>
      n.kind === 'screen' && (n.type === 'dialog' || n.type === 'sheet' || n.type === 'drawer')
        ? [n.id]
        : [],
    ),
  );
  const unplaced = () =>
    screens.find((s) => !best.has(s) && !overlay.has(s)) ?? screens.find((s) => !best.has(s));
  for (let left = unplaced(); left; left = unplaced()) {
    root(left);
    spread();
  }
  return {
    entries,
    ...(roots.length ? { roots: roots.sort(byId) } : {}),
    screens: screens.map((screen) => ({ screen, paths: best.get(screen) ?? [] })),
  };
}

/** The orphan screens of a paths index: its roots. */
export function orphansOf(paths: Artifacts['derived']['paths']): Set<string> {
  return new Set(paths.roots ?? []);
}

/** One flow per form submit: the screen, its fields in UI order, then the submit action. */
export function flowsIndex(submits: readonly SubmitFact[]): Artifacts['derived']['flows'] {
  return [...submits]
    .sort((a, b) => byId(a.action, b.action))
    .map((s) => ({
      id: `flow.${s.action.slice('action.'.length)}`,
      end_reason: 'submit' as const,
      steps: [s.screen, ...s.fields, s.action],
    }));
}

/**
 * Every `error` message and every validation, with where it appears and what causes it: a
 * message's screens contain it and its triggers trigger it (their `when` conditions are its
 * conditions); a validation appears on its field's screens and is triggered by the submits whose
 * flow includes that field.
 */
export function errorsIndex(
  nodes: readonly Node[],
  edges: readonly Edge[],
  submits: readonly SubmitFact[],
): Artifacts['derived']['errors'] {
  const containedBy = new Map<string, string[]>();
  const validatedBy = new Map<string, string[]>();
  const triggeredBy = new Map<string, Edge[]>();
  for (const e of edges) {
    const add = <T>(m: Map<string, T[]>, k: string, v: T) => m.set(k, [...(m.get(k) ?? []), v]);
    if (e.type === 'contains') add(containedBy, e.to, e.from);
    if (e.type === 'validates') add(validatedBy, e.to, e.from);
    if (e.type === 'triggers') add(triggeredBy, e.to, e);
  }
  const out: Artifacts['derived']['errors'] = [];
  for (const n of nodes) {
    if (n.kind === 'message' && n.type === 'error') {
      const triggers = triggeredBy.get(n.id) ?? [];
      out.push({
        message: n.id,
        screens: sortedUnique(containedBy.get(n.id) ?? []),
        triggers: sortedUnique(triggers.map((e) => e.from)),
        fields: [],
        conditions: sortedUnique(triggers.flatMap((e) => e.when ?? [])),
      });
    } else if (n.kind === 'validation') {
      const fields = sortedUnique(validatedBy.get(n.id) ?? []);
      out.push({
        message: n.id,
        screens: sortedUnique(fields.flatMap((f) => containedBy.get(f) ?? [])),
        triggers: sortedUnique(
          submits.filter((s) => s.fields.some((f) => fields.includes(f))).map((s) => s.action),
        ),
        fields,
        conditions: [],
      });
    }
  }
  return out.sort((a, b) => byId(a.message, b.message));
}

/** A gap the engine reported (not an artifact fact); `file` is empty and `line` 0 when it has no place. */
export interface GapFact {
  kind: Artifacts['derived']['gaps'][number]['kind'];
  file: string;
  line: number;
  detail: string;
  symbol?: string;
  texts?: readonly string[];
  opened_at?: { symbol: string; file: string; line: number }[];
}

/**
 * Gaps, each once (a trace can report the same gap twice), sorted by kind and detail before
 * location, so moving code changes line numbers but not the order. Two strings on one line stay
 * apart: the text is part of the key.
 */
export function gapsIndex(gaps: readonly GapFact[]): Artifacts['derived']['gaps'] {
  const seen = new Map<string, Artifacts['derived']['gaps'][number]>();
  for (const g of gaps) {
    const texts = g.texts?.filter((t) => t.length > 0);
    const key = JSON.stringify([g.kind, g.file, g.line, g.detail, g.symbol ?? '', texts ?? []]);
    if (!seen.has(key))
      seen.set(key, {
        kind: g.kind,
        detail: g.detail,
        ...(g.symbol ? { symbol: g.symbol } : {}),
        ...(texts && texts.length > 0 ? { texts: [...texts] } : {}),
        ...(g.opened_at && g.opened_at.length > 0 ? { opened_at: g.opened_at } : {}),
        ...(g.file && g.line > 0 ? { file: g.file, line: g.line } : {}),
      });
  }
  const cmp = (a: string | number, b: string | number) => (a < b ? -1 : a > b ? 1 : 0);
  const words = (g: Artifacts['derived']['gaps'][number]) => g.texts?.join('\0') ?? '';
  return [...seen.values()].sort(
    (a, b) =>
      cmp(a.kind, b.kind) ||
      cmp(a.detail, b.detail) ||
      cmp(a.file ?? '', b.file ?? '') ||
      cmp(a.line ?? 0, b.line ?? 0) ||
      cmp(a.symbol ?? '', b.symbol ?? '') ||
      cmp(words(a), words(b)),
  );
}
