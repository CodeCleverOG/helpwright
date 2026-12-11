/**
 * Reading a written artifacts for people: what `helpwright status` and `helpwright show` report. Pure
 * functions over parsed artifacts; the commands only find the artifact folders and print.
 */
import type { Artifacts, ArtifactEdge, ArtifactNode } from '@helpwright/core';
import { symbolPackage } from '../engine/symbols.ts';
import { orphansOf } from './derived.ts';

type Gap = Artifacts['derived']['gaps'][number];
type StringNode = Extract<ArtifactNode, { kind: 'string' }>;
type ScreenNode = Extract<ArtifactNode, { kind: 'screen' }>;
type ConditionNode = Extract<ArtifactNode, { kind: 'condition' }>;
type Path = Artifacts['derived']['paths']['screens'][number]['paths'][number];

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Node lookups shared by the reports. */
export class ArtifactsView {
  readonly nodes: Map<string, ArtifactNode>;
  /** Element id → the screen that contains it. */
  readonly screenOf = new Map<string, string>();

  readonly artifacts: Artifacts;

  constructor(artifacts: Artifacts) {
    this.artifacts = artifacts;
    this.nodes = new Map(artifacts.nodes.map((n) => [n.id, n]));
    for (const e of artifacts.edges) if (e.type === 'contains') this.screenOf.set(e.to, e.from);
  }

  /** A string's text in the default locale, else its first locale. */
  text(id: string | null | undefined): string | null {
    if (id == null) return null;
    const s = this.nodes.get(id);
    if (s?.kind !== 'string') return null;
    return s.values[this.artifacts.manifest.default_locale] ?? Object.values(s.values)[0] ?? null;
  }

  /** What a person would call the node: its title, label, text, pattern or expression. */
  name(id: string): string | null {
    const n = this.nodes.get(id);
    if (!n) return null;
    switch (n.kind) {
      case 'screen':
        return this.text(n.title);
      case 'action':
      case 'field':
      case 'setting':
      case 'nav_section':
        return this.text(n.label);
      case 'message':
        return this.text(n.text) ?? this.text(n.title);
      case 'validation':
        return this.text(n.message) ?? n.rule;
      case 'string':
        return this.text(n.id);
      case 'condition':
        return n.expression;
      case 'permission':
        return n.name;
      case 'deep_link':
        return n.pattern;
      case 'route_group':
        return n.prefix;
      case 'policy':
        return n.title;
    }
  }

  /** `id "name"`, or the id alone when the node has no name. */
  label(id: string): string {
    const name = this.name(id);
    return name === null ? id : `${id} "${oneLine(name)}"`;
  }

  /** The label, plus what kind of element it is: `action.x "Save" (button, icon save)`. */
  element(id: string): string {
    const n = this.nodes.get(id);
    const what =
      n?.kind === 'action'
        ? [n.element, n.gesture, n.icon && `icon ${n.icon}`, n.range && rangeText(n.range), n.slot]
        : n?.kind === 'field' || n?.kind === 'setting'
          ? [n.kind === 'field' ? n.input_type : n.type, n.slot]
          : n?.kind === 'message' || n?.kind === 'screen'
            ? [n.type]
            : [];
    const parts = what.filter((x): x is string => typeof x === 'string' && x !== '');
    return `${this.label(id)}${parts.length ? ` (${parts.join(', ')})` : ''}`;
  }

  /** The paths to a screen, or to the screen an element is on. */
  pathsTo(id: string): Path[] {
    const screen = this.nodes.get(id)?.kind === 'screen' ? id : this.screenOf.get(id);
    return this.artifacts.derived.paths.screens.find((s) => s.screen === screen)?.paths ?? [];
  }
}

/** Long texts (and texts with line breaks) cut to one short line for listings. */
function oneLine(text: string, max = 60): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

const where = (s: { file?: string | undefined; line?: number | undefined }) =>
  s.file ? `${s.file}:${s.line ?? '?'}` : '(no location)';

// ── status ───────────────────────────────────────────────────────────────────────────────────

/** Actions' missing parts with one package and symbol, counted by part and reason. */
export interface MissingPartGroup {
  /** The package that declares `symbol`, or null when the trail ended on a runtime value. */
  package: string | null;
  symbol: string | null;
  parts: { part: 'label' | 'effect'; reason: string; count: number }[];
  actions: string[];
}

export interface StatusReport {
  app: Artifacts['manifest']['app'];
  tool: Artifacts['manifest']['tool'];
  toolchain: Artifacts['manifest']['toolchain'];
  profiles: string[];
  locales: string[];
  coverage: {
    screens: { total: number; by_type: Record<string, number>; entry: number; orphan: number };
    actions: { total: number; labeled: number; with_missing_parts: number };
    nodes: Artifacts['manifest']['coverage']['nodes'];
    edges: number;
    confidence: Artifacts['manifest']['coverage']['confidence'];
    inventory: Artifacts['manifest']['coverage']['inventory'];
  };
  gaps: {
    unresolved_effects: Gap[];
    unresolved_strings: Gap[];
    unknown_routes: Gap[];
    /** Pages route entries create that Helpwright couldn't read. */
    unplaced_pages: Gap[];
    opaque_ui: Gap[];
    unread_declarations: Gap[];
    unreached_ui: Gap[];
    unexplained_strings: Gap[];
    unreached_declarations: Gap[];
    unreached_widgets: Gap[];
    opaque_conditions: { id: string; expression: string; file: string; line: number }[];
    /** `opened_at`: where code that runs creates it; omitted when no app code does. */
    orphan_screens: {
      id: string;
      file: string;
      line: number;
      opened_at?: { symbol: string; file: string; line: number }[];
    }[];
    missing_parts: MissingPartGroup[];
  };
  /** Dependency packages whose code was read because no profile module covers them. */
  packages_without_profile: string[];
}

export function statusReport(artifacts: Artifacts): StatusReport {
  const { manifest, nodes, derived } = artifacts;
  const screens = nodes.filter((n): n is ScreenNode => n.kind === 'screen');
  const actions = nodes.filter((n) => n.kind === 'action');
  const byType: Record<string, number> = {};
  for (const s of screens) byType[s.type] = (byType[s.type] ?? 0) + 1;
  const orphans = orphansOf(derived.paths);

  const groups = new Map<string, MissingPartGroup>();
  for (const a of actions) {
    for (const u of a.unresolved ?? []) {
      const symbol = u.symbol ?? null;
      const key = symbol ?? '';
      const g = groups.get(key) ?? {
        package: symbol === null ? null : symbolPackage(symbol),
        symbol,
        parts: [],
        actions: [],
      };
      const p = g.parts.find((x) => x.part === u.part && x.reason === u.reason);
      if (p) p.count++;
      else g.parts.push({ part: u.part, reason: u.reason, count: 1 });
      if (!g.actions.includes(a.id)) g.actions.push(a.id);
      groups.set(key, g);
    }
  }
  const missing = [...groups.values()]
    .map((g) => ({
      ...g,
      parts: g.parts.sort((a, b) => byId(a.part, b.part) || byId(a.reason, b.reason)),
      actions: g.actions.sort(byId),
    }))
    // Most affected first, so the symbol worth a profile rule leads; then by package, symbol.
    .sort(
      (a, b) =>
        b.actions.length - a.actions.length ||
        byId(a.package ?? '', b.package ?? '') ||
        byId(a.symbol ?? '', b.symbol ?? ''),
    );
  const gaps = (kind: Gap['kind']) => derived.gaps.filter((g) => g.kind === kind);

  return {
    app: manifest.app,
    tool: manifest.tool,
    toolchain: manifest.toolchain,
    profiles: manifest.profiles,
    locales: manifest.locales,
    coverage: {
      screens: {
        total: screens.length,
        by_type: byType,
        entry: screens.filter((s) => s.entry).length,
        orphan: orphans.size,
      },
      actions: {
        total: actions.length,
        labeled: actions.filter((a) => a.label !== null).length,
        with_missing_parts: actions.filter((a) => a.unresolved).length,
      },
      nodes: manifest.coverage.nodes,
      edges: artifacts.edges.length,
      confidence: manifest.coverage.confidence,
      inventory: manifest.coverage.inventory,
    },
    gaps: {
      unresolved_effects: gaps('unresolved_effect'),
      unresolved_strings: gaps('unresolved_string'),
      unknown_routes: gaps('unknown_route'),
      unplaced_pages: gaps('unplaced_page'),
      opaque_ui: gaps('opaque_ui'),
      unread_declarations: gaps('unread_declaration'),
      unreached_ui: gaps('unreached_ui'),
      unexplained_strings: gaps('unexplained_string'),
      unreached_declarations: gaps('unreached_declaration'),
      unreached_widgets: gaps('unreached_widget'),
      opaque_conditions: nodes
        .filter((n): n is ConditionNode => n.kind === 'condition' && n.type === 'opaque')
        .map((c) => ({ id: c.id, expression: c.expression, ...at(c) })),
      orphan_screens: screens
        .filter((s) => orphans.has(s.id))
        .map((s) => {
          const opened = gaps('orphan_screen').find((g) => g.detail === s.id)?.opened_at;
          return { id: s.id, ...at(s), ...(opened ? { opened_at: opened } : {}) };
        }),
      missing_parts: missing,
    },
    packages_without_profile: manifest.coverage.packages_without_profile,
  };
}

const at = (n: ArtifactNode) => ({ file: n.source.file, line: n.source.line });

/** How many items of a list the text output shows; `--json` has them all. */
export const LIST_LIMIT = 10;

function capped<T>(items: readonly T[], line: (item: T) => string, indent = '    '): string[] {
  const shown = items.slice(0, LIST_LIMIT).map((i) => `${indent}${line(i)}`);
  const more = items.length - LIST_LIMIT;
  return more > 0 ? [...shown, `${indent}… ${more} more (--json lists all)`] : shown;
}

const pct = (n: number, of: number) => (of === 0 ? '' : ` (${Math.round((100 * n) / of)}%)`);

function inventoryLine(r: StatusReport): string {
  const { explained, linked, total } = r.coverage.inventory.ui;
  return `  inventory: ${explained} of ${total} explained${pct(explained, total)}, ${linked} linked${pct(linked, total)}`;
}

function stringsLine(r: StatusReport): string {
  const s = r.coverage.inventory.strings;
  const reasons = Object.entries(s.reasons)
    .sort(([a], [b]) => byId(a, b))
    .map(([reason, n]) => `${reason} ${n}`)
    .join(', ');
  return `  strings: ${s.shown} shown, ${s.not_ui} not UI${reasons ? ` (${reasons})` : ''}, ${s.not_explained} not explained`;
}

export function statusText(r: StatusReport, dir: string): string {
  const { screens, actions, confidence } = r.coverage;
  const facts = confidence.exact + confidence.inferred + confidence.traced;
  const types = Object.entries(screens.by_type)
    .sort(([a], [b]) => byId(a, b))
    .map(([t, n]) => `${n} ${t}`)
    .join(', ');
  const others = Object.entries(r.coverage.nodes)
    .filter(([k]) => k !== 'screen' && k !== 'action')
    .sort(([a], [b]) => byId(a, b))
    .map(([k, n]) => `${n} ${k}`)
    .join(', ');
  const name = `${r.app.name}${r.app.version ? ` ${r.app.version}` : ''}`;
  const lines = [
    `${name}${r.app.root === '.' ? '' : ` (${r.app.root})`} → ${dir}/`,
    `  scanned by ${r.tool.name} ${r.tool.version} with ${Object.entries(r.toolchain)
      .map(([t, v]) => `${t} ${v}`)
      .join(', ')}; locales ${r.locales.join(', ')}`,
    `  profiles: ${r.profiles.join(', ') || '(none)'}`,
    '',
    'Coverage',
    `  screens: ${screens.total}${types ? ` (${types})` : ''}, ${screens.entry} entry, ${screens.orphan} not reachable`,
    `  actions: ${actions.total}, ${actions.labeled} with a label${pct(actions.labeled, actions.total)}, ${actions.with_missing_parts} with a missing part`,
    ...(others ? [`  also: ${others}; ${r.coverage.edges} edges`] : []),
    `  confidence: ${confidence.exact} exact${pct(confidence.exact, facts)}, ${confidence.inferred} inferred, ${confidence.traced} traced`,
    inventoryLine(r),
    stringsLine(r),
  ];
  const g = r.gaps;
  const gapLines: string[] = [];
  const section = <T>(title: string, items: readonly T[], line: (i: T) => string) => {
    if (items.length) gapLines.push(`  ${title}: ${items.length}`, ...capped(items, line));
  };
  const gapLine = (x: Gap) => `${where(x)}  ${oneLine(x.detail, 80)}`;
  const placeLine = (x: Gap) => {
    const parts = [x.detail, x.symbol, x.texts?.join(' · ')].filter((p) => p);
    return `${where(x)}  ${oneLine(parts.join('  '), 80)}`;
  };
  section('missing parts, by symbol', g.missing_parts, (m) => {
    const parts = m.parts.map((p) => `${p.part} ${p.count} (${p.reason})`).join(', ');
    return `${m.symbol ?? '(runtime value)'}: ${parts} on ${m.actions.length} action${m.actions.length === 1 ? '' : 's'}`;
  });
  section('unresolved effects', g.unresolved_effects, gapLine);
  section('unknown navigation targets', g.unknown_routes, gapLine);
  section('uses of l10n keys with no translation', g.unresolved_strings, gapLine);
  section('UI code not understood', g.opaque_ui, gapLine);
  section('code the analyzer could not read', g.unread_declarations, gapLine);
  section(
    'conditions not understood',
    g.opaque_conditions,
    (c) => `${where(c)}  ${oneLine(c.expression, 80)}`,
  );
  section('pages in route entries Helpwright could not read', g.unplaced_pages, gapLine);
  section('screens nothing navigates to', g.orphan_screens, (s) => {
    const first = s.opened_at?.[0];
    const opened = first
      ? `created at ${where(first)} (${first.symbol})${s.opened_at && s.opened_at.length > 1 ? ` +${s.opened_at.length - 1}` : ''}`
      : 'no code found that opens it';
    return `${s.id}  ${where(s)}  ${opened}`;
  });
  section('UI nothing explains', g.unreached_ui, placeLine);
  section('texts nothing explains', g.unexplained_strings, placeLine);
  section('declarations nothing reaches', g.unreached_declarations, placeLine);
  section('widgets no screen reaches', g.unreached_widgets, gapLine);
  lines.push('', gapLines.length ? 'Gaps' : 'Gaps: none', ...gapLines);
  if (r.packages_without_profile.length) {
    lines.push(
      '',
      `Packages read without a profile module (${r.packages_without_profile.length}):`,
      `  ${r.packages_without_profile.join(', ')}`,
    );
  }
  return lines.join('\n');
}

// ── show <id> ────────────────────────────────────────────────────────────────────────────────

export interface NodeReport {
  node: ArtifactNode;
  /** The screen an element is on. */
  screen: string | null;
  /** Its edges, except a screen's `contains` (those are `elements`). */
  out: ArtifactEdge[];
  in: ArtifactEdge[];
  /** For a screen: what it contains, each with its own edges (what a tap does, its gates). */
  elements: { id: string; edges: ArtifactEdge[] }[];
  /** Shortest paths from an entry to the node's screen. */
  paths: Path[];
  /** Conditions on the node and on its edges' `when`. */
  conditions: ConditionNode[];
  /** Every text the node and its neighbours show, with all locales. */
  strings: StringNode[];
  /** The other ends of its edges. */
  neighbours: ArtifactNode[];
  flows: string[];
  error: Artifacts['derived']['errors'][number] | null;
}

export function nodeReport(view: ArtifactsView, id: string): NodeReport | null {
  const node = view.nodes.get(id);
  if (!node) return null;
  const { artifacts } = view;
  const outAll = artifacts.edges.filter((e) => e.from === id);
  const out = outAll.filter((e) => e.type !== 'contains');
  const inc = artifacts.edges.filter((e) => e.to === id);
  const elements = outAll
    .filter((e) => e.type === 'contains')
    .map((e) => ({
      id: e.to,
      edges: artifacts.edges.filter((x) => x.from === e.to),
    }));
  const elementEdges = elements.flatMap((el) => el.edges);
  const neighbourIds = [
    ...new Set([
      ...outAll.map((e) => e.to),
      ...inc.map((e) => e.from),
      ...elementEdges.map((e) => e.to),
    ]),
  ].sort(byId);
  const neighbours = neighbourIds.flatMap((n) => view.nodes.get(n) ?? []);
  const conditionIds = new Set<string>();
  for (const e of [...out, ...inc, ...elementEdges]) {
    if ('when' in e) e.when?.forEach((c) => conditionIds.add(c));
    if (e.type === 'gated_by' && e.to !== id) conditionIds.add(e.to);
  }
  const stringIds = new Set<string>();
  for (const n of [node, ...neighbours]) {
    for (const key of TEXT_FIELDS) {
      const v = (n as Record<string, unknown>)[key];
      if (typeof v === 'string') stringIds.add(v);
    }
    if (n.kind === 'action')
      n.unresolved?.forEach((u) => u.candidates?.forEach((c) => stringIds.add(c)));
  }
  if (node.kind === 'screen')
    for (const t of node.texts ?? []) {
      stringIds.add(t.text);
      t.when?.forEach((c) => conditionIds.add(c));
    }
  if (node.kind === 'string') stringIds.add(node.id);
  const pick = <T extends ArtifactNode>(ids: Iterable<string>) =>
    [...ids].sort(byId).flatMap((i) => (view.nodes.get(i) as T | undefined) ?? []);
  return {
    node,
    screen: view.screenOf.get(id) ?? null,
    out,
    in: inc,
    elements,
    paths: view.pathsTo(id),
    conditions: pick<ConditionNode>(conditionIds),
    strings: pick<StringNode>(stringIds),
    neighbours,
    flows: artifacts.derived.flows.filter((f) => f.steps.includes(id)).map((f) => f.id),
    error: artifacts.derived.errors.find((e) => e.message === id) ?? null,
  };
}

/** Node fields that hold a string id (visible text is always a string node). */
const TEXT_FIELDS = ['title', 'label', 'hint', 'message', 'text', 'usage_description'] as const;

/** Fields shown in the header line or elsewhere; the rest are listed as `key: value`. */
const SHOWN = new Set([
  'id',
  'kind',
  'source',
  'hash',
  'type',
  'element',
  'unresolved',
  'reaches',
  'values',
  'texts',
]);

/** How a hop not started by a tap reads; a listener's hop reads as its tap. */
const HOP_TEXT: Record<string, string> = {
  back: 'press back',
  redirect: 'redirected',
  app_event: 'opened by a link or app event',
};

function pathText(view: ArtifactsView, p: Path): string {
  const orphan = view.artifacts.derived.paths.roots?.includes(p.start) ?? false;
  return [
    `${orphan ? '(orphan) ' : ''}${view.label(p.start)}`,
    ...p.hops.flatMap((h) => [
      HOP_TEXT[h.via ?? ''] ??
        (h.action.startsWith('screen.') ? 'moves on by itself' : `tap ${view.label(h.action)}`),
      h.to,
    ]),
  ].join(' › ');
}

function edgeText(view: ArtifactsView, e: ArtifactEdge, other: string, arrow: string): string {
  const mode = 'mode' in e ? ` (${e.mode}${e.via ? `, via ${e.via}` : ''})` : '';
  const when = 'when' in e && e.when ? ` when ${e.when.join(' and ')}` : '';
  const src = e.source ? `  ${where(e.source)}` : '';
  return `${e.type}${mode} ${arrow} ${view.element(other)}${when}${src}`;
}

/** A slider's known numbers: `10 to 500, 4 steps, starts at 0.25` (`?` for an unknown end). */
function rangeText(r: NonNullable<Extract<ArtifactNode, { kind: 'action' }>['range']>): string {
  const ends =
    r.min !== undefined || r.max !== undefined ? [`${r.min ?? '?'} to ${r.max ?? '?'}`] : [];
  return [
    ...ends,
    ...(r.divisions ? [`${r.divisions} steps`] : []),
    ...(r.value !== undefined ? [`starts at ${r.value}`] : []),
  ].join(', ');
}

export function nodeText(view: ArtifactsView, r: NodeReport): string {
  const n = r.node;
  const subtype = 'type' in n ? n.type : 'element' in n ? n.element : null;
  const name = view.name(n.id);
  const lines = [
    `${n.id}  ${n.kind}${subtype ? ` · ${subtype}` : ''}${name !== null ? `  "${oneLine(name, 80)}"` : ''}`,
  ];
  for (const [k, v] of Object.entries(n)) {
    if (SHOWN.has(k) || v === undefined) continue;
    const shown =
      typeof v === 'string' && (TEXT_FIELDS as readonly string[]).includes(k)
        ? view.label(v)
        : JSON.stringify(v);
    lines.push(`  ${k}: ${shown}`);
  }
  if (r.screen) lines.push(`  on screen: ${view.label(r.screen)}`);
  const s = n.source;
  lines.push(
    `  found at: ${where(s)}${s.symbol ? ` in ${s.symbol}` : ''} · ${s.confidence} · ${s.extractor}`,
  );
  if (n.kind === 'action') {
    for (const r of n.reaches ?? []) lines.push(`  reaches: ${r.symbol} ${r.file}:${r.line}`);
    for (const u of n.unresolved ?? []) {
      const cands = u.candidates
        ? `; candidates ${u.candidates.map((c) => view.label(c)).join(', ')}`
        : '';
      lines.push(`  missing ${u.part}: ${u.reason}${u.symbol ? ` at ${u.symbol}` : ''}${cands}`);
    }
  }
  const list = (title: string, items: string[]) => {
    if (items.length) lines.push('', title, ...items.map((i) => `  ${i}`));
  };
  list(
    'On this screen',
    r.elements.flatMap((el) => {
      const n = view.nodes.get(el.id);
      return [
        `${view.element(el.id)}${n ? `  ${where(n.source)}` : ''}`,
        ...el.edges.map((e) => `  ${edgeText(view, e, e.to, '→')}`),
        ...(n?.kind === 'action' ? (n.effects ?? []) : []).map(
          (x) =>
            `  ${x.kind}${x.target ? ` ${x.target}` : ''}${x.when ? ` when ${x.when.join(' and ')}` : ''}`,
        ),
      ];
    }),
  );
  list(
    'Texts',
    (n.kind === 'screen' ? (n.texts ?? []) : []).map(
      (t) => `${view.label(t.text)}${t.when ? ` when ${t.when.join(' and ')}` : ''}`,
    ),
  );
  list(
    'Out',
    r.out.map((e) => edgeText(view, e, e.to, '→')),
  );
  list(
    'In',
    r.in.map((e) => edgeText(view, e, e.from, '←')),
  );
  if (n.kind === 'screen' || r.screen) {
    const lines2 = r.paths.length
      ? r.paths.map((p) => pathText(view, p))
      : ['(none: nothing navigates to this screen)'];
    list(`Paths${r.screen ? ` to ${r.screen}` : ''}`, lines2);
  }
  list(
    'Conditions',
    r.conditions.map(
      (c) => `${c.id}: ${c.type} · ${oneLine(c.expression, 80)}  ${where(c.source)}`,
    ),
  );
  list(
    'Strings',
    r.strings.flatMap((str) => [
      `${str.id}${str.key ? ` (key ${str.key})` : ''}  ${where(str.source)}`,
      ...Object.entries(str.values)
        .sort(([a], [b]) => byId(a, b))
        .map(([locale, text]) => `  ${locale}: ${oneLine(text, 80)}`),
    ]),
  );
  list('In flows', r.flows);
  if (r.error) {
    list('Error index', [
      `screens: ${r.error.screens.join(', ') || '-'}`,
      `triggered by: ${r.error.triggers.join(', ') || '-'}`,
      `fields: ${r.error.fields.join(', ') || '-'}`,
      `conditions: ${r.error.conditions.join(', ') || '-'}`,
    ]);
  }
  return lines.join('\n');
}

/** Ids like the one asked for, for a "did you mean" fix: containing it, then sharing its tail. */
export function similarIds(artifacts: Artifacts, asked: string, max = 5): string[] {
  const q = asked.toLowerCase();
  const tail = q.slice(q.lastIndexOf('.') + 1);
  const ids = artifacts.nodes.map((n) => n.id).sort(byId);
  const hits = ids.filter((id) => id.toLowerCase().includes(q));
  const near = tail
    ? ids.filter((id) => !hits.includes(id) && id.toLowerCase().includes(tail))
    : [];
  return [...hits, ...near].slice(0, max);
}

// ── show --screens ───────────────────────────────────────────────────────────────────────────

export interface TreeNode {
  id: string;
  name: string | null;
  /** The action whose tap opens this screen from its parent; null for a root. */
  via: string | null;
  children: TreeNode[];
}

/**
 * The screens as a tree by entry point (nav sections and entry screens), built from each
 * screen's first shortest path: its parent is the screen that holds the last tap. Every screen
 * appears once; the ones no path reaches are listed apart.
 */
export function screenTree(view: ArtifactsView): {
  roots: TreeNode[];
  orphans: TreeNode[];
  unreachable: string[];
} {
  const { paths } = view.artifacts.derived;
  const make = (id: string, via: string | null): TreeNode => ({
    id,
    name: view.name(id),
    via,
    children: [],
  });
  const tree = new Map<string, TreeNode>(
    [...paths.entries, ...(paths.roots ?? [])].map((e) => [e, make(e, null)]),
  );
  const unreachable: string[] = [];
  const placed: { screen: string; parent: string; via: string | null }[] = [];
  for (const { screen, paths: ps } of paths.screens) {
    const first = ps[0];
    if (!first) {
      unreachable.push(screen);
      continue;
    }
    const last = first.hops.at(-1);
    if (!last) {
      // An entry screen is its own root; a tab's screen hangs under its section.
      if (first.start !== screen) placed.push({ screen, parent: first.start, via: null });
      continue;
    }
    placed.push({
      screen,
      parent:
        view.screenOf.get(last.action) ??
        (last.action.startsWith('screen.') ? last.action : first.start),
      via: last.action,
    });
  }
  for (const p of placed) if (!tree.has(p.screen)) tree.set(p.screen, make(p.screen, p.via));
  for (const p of placed) {
    const node = tree.get(p.screen);
    if (node && p.parent !== p.screen) tree.get(p.parent)?.children.push(node);
  }
  const sortTree = (t: TreeNode) => {
    t.children.sort((a, b) => byId(a.id, b.id));
    t.children.forEach(sortTree);
  };
  const roots = paths.entries.flatMap((e) => tree.get(e) ?? []);
  roots.forEach(sortTree);
  // Orphans: roots of their own, with the screens they open under them.
  const orphans = (paths.roots ?? []).flatMap((r) => tree.get(r) ?? []);
  orphans.forEach(sortTree);
  return { roots, orphans, unreachable };
}

export function screenTreeText(view: ArtifactsView, t: ReturnType<typeof screenTree>): string {
  const lines: string[] = [];
  const describe = (id: string) => {
    const n = view.nodes.get(id);
    if (n?.kind === 'screen') {
      const routes = n.routes.length ? `, ${n.routes.join(' ')}` : '';
      return `${view.label(id)}  (${n.type}${routes}${n.entry ? ', entry' : ''})`;
    }
    if (n?.kind === 'nav_section') return `${view.label(id)}  (${n.type})`;
    return view.label(id);
  };
  const walk = (node: TreeNode, depth: number) => {
    const via = node.via ? `  ← tap ${view.label(node.via)}` : '';
    lines.push(`${'  '.repeat(depth)}${describe(node.id)}${via}`);
    for (const c of node.children) walk(c, depth + 1);
  };
  for (const r of t.roots) walk(r, 0);
  if (!t.roots.length) lines.push('No entry points found.');
  if (t.orphans.length) {
    lines.push('', 'Not reachable from an entry (orphans, and the screens they open):');
    for (const o of t.orphans) walk(o, 1);
  }
  if (t.unreachable.length) {
    lines.push(
      '',
      'Not reachable from an entry:',
      ...t.unreachable.map((id) => `  ${describe(id)}`),
    );
  }
  return lines.join('\n');
}

// ── show --flows ─────────────────────────────────────────────────────────────────────────────

export function flowsText(view: ArtifactsView): string {
  const { flows } = view.artifacts.derived;
  if (!flows.length) return 'No candidate flows.';
  return flows
    .map((f) =>
      [
        `${f.id}  (ends in ${f.end_reason.replace('_', ' ')})`,
        ...f.steps.map((s, i) => `  ${i + 1}. ${view.label(s)}`),
      ].join('\n'),
    )
    .join('\n\n');
}
