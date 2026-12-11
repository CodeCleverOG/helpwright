/**
 * The compact view of one screen for agents (`helpwright show --brief <screen>`): everything a
 * KB section about the screen uses, from the files an agent would otherwise read one by one
 * (the screen file, its edges, paths, texts, conditions, gaps), without the bookkeeping (hashes,
 * extractor names, confidence, edge sources). Every id a section may cite stays. Long lists are
 * cut and the view says so, naming the file that has the rest.
 */
import type { Artifacts, ArtifactEdge, ArtifactNode } from '@helpwright/core';
import type { ArtifactsView } from './inspect.ts';

type Node<K extends ArtifactNode['kind']> = Extract<ArtifactNode, { kind: K }>;
type Gap = Artifacts['derived']['gaps'][number];

/** How many items of a list the view shows; the rest are named as cut. */
export const BRIEF_LIMITS = {
  paths: 3,
  opened_from: 10,
  reaches: 8,
  gaps: 15,
  /** Characters of a condition's expression. */
  expression: 160,
} as const;

/** The gap kinds the skill opens for a screen it writes (`reading-artifacts.md`). */
const SCREEN_GAPS = new Set<Gap['kind']>([
  'unreached_ui',
  'unresolved_effect',
  'unknown_route',
  'opaque_ui',
  'unresolved_string',
]);

export interface ScreenBrief {
  screen: string;
  /** The view, one fact per line. */
  text: string;
  /** What was cut short, one entry per list (`paths`, `reaches of action.x`, …). */
  cut: string[];
}

/** The screen's file in the artifacts folder. */
export const screenFile = (id: string) => `screens/${id.slice('screen.'.length)}.json`;

const json = (s: string) => JSON.stringify(s);

export function screenBrief(view: ArtifactsView, id: string): ScreenBrief | null {
  const screen = view.nodes.get(id);
  if (screen?.kind !== 'screen') return null;
  const { artifacts } = view;
  const locale = artifacts.manifest.default_locale;
  const out = (from: string) => artifacts.edges.filter((e) => e.from === from);
  const lines: string[] = [];
  const cut: string[] = [];

  // Conditions are numbered in order of first use (`c1 & c2`: both hold) and written out once, at the end.
  const conds = new Map<string, string>();
  const c = (ids: readonly string[] | undefined) =>
    (ids ?? [])
      .map((cid) => {
        if (!conds.has(cid)) conds.set(cid, `c${conds.size + 1}`);
        return conds.get(cid);
      })
      .join(' & ');
  const when = (ids: readonly string[] | undefined) => (ids?.length ? `  when ${c(ids)}` : '');

  /** A text with its id: `"Cancel" [string.lit.cancel]`, its locale when not the default one. */
  const str = (sid: string | null | undefined): string => {
    if (sid == null) return 'no text';
    const s = view.nodes.get(sid);
    if (s?.kind !== 'string') return `[${sid}]`;
    const own = s.values[locale];
    if (own !== undefined) return `${json(own)} [${sid}]`;
    const [other, text] = Object.entries(s.values).sort(([a], [b]) => (a < b ? -1 : 1))[0] ?? [];
    return other === undefined
      ? `no text [${sid}]`
      : `${json(text ?? '')} (${other} only) [${sid}]`;
  };
  const title = (sid: string) => {
    const t = view.text((view.nodes.get(sid) as Node<'screen'> | undefined)?.title);
    return t === null ? '' : ` ${json(t)}`;
  };
  const screenFileOf = screen.source.file;
  const at = (s: { file?: string | undefined; line?: number | undefined }) =>
    !s.file ? '' : s.file === screenFileOf ? `:${s.line ?? '?'}` : `${s.file}:${s.line ?? '?'}`;
  const conf = (n: ArtifactNode) => (n.source.confidence === 'exact' ? [] : [n.source.confidence]);
  const capped = <T>(items: readonly T[], max: number, what: string, where: string) => {
    if (items.length > max) cut.push(`${what} (${items.length - max} more in ${where})`);
    return items.slice(0, max);
  };

  // ── The screen ──
  lines.push(`${screen.id} · ${screen.type} · ${str(screen.title)}`);
  const paths = view.pathsTo(id);
  const roots = new Set(artifacts.derived.paths.roots ?? []);
  lines.push(
    [
      `file ${screenFileOf}:${screen.source.line}`,
      ...conf(screen),
      screen.routes.length ? `routes ${screen.routes.join(' ')}` : '',
      screen.entry ? 'entry' : '',
      roots.has(id)
        ? 'orphan: no entry reaches it and nothing Helpwright read opens it'
        : paths.length && paths.every((p) => roots.has(p.start))
          ? 'no entry reaches it: paths start at an orphan'
          : '',
    ]
      .filter(Boolean)
      .join(' · '),
  );
  const screenEdges = out(id);
  const edgeLines = (edges: ArtifactEdge[], indent: string) => {
    const gates = edges.filter((e) => e.type === 'gated_by').map((e) => e.to);
    return [
      ...(gates.length ? [`${indent}shown when ${c(gates)}`] : []),
      ...edges.flatMap((e) => {
        switch (e.type) {
          case 'navigates_to': {
            const via = e.via ? `, via ${e.via}${e.source ? ` at ${at(e.source)}` : ''}` : '';
            return [`${indent}→ ${e.mode}${via} ${e.to}${title(e.to)}${when(e.when)}`];
          }
          case 'triggers': {
            const m = view.nodes.get(e.to) as Node<'message'> | undefined;
            const text = m
              ? ` (${m.type}) ${str(m.text)}${m.title ? ` title ${str(m.title)}` : ''}`
              : '';
            return [`${indent}→ shows ${e.to}${text}${when(e.when)}`];
          }
          case 'requires':
            return [`${indent}needs ${e.to} ${json(view.name(e.to) ?? '')}`];
          case 'gated_by':
            return []; // all of them on one line, first
          case 'reached_via': {
            const s = view.nodes.get(e.to) as Node<'nav_section'> | undefined;
            return [`${indent}reached via ${e.to}${s ? ` (${s.type}) ${str(s.label)}` : ''}`];
          }
          case 'in_group':
            return [`${indent}in route group ${e.to} ${view.name(e.to) ?? ''}`];
          case 'validates': {
            const v = view.nodes.get(e.to) as Node<'validation'> | undefined;
            return [`${indent}validated by ${e.to}${v ? ` ${v.rule} ${str(v.message)}` : ''}`];
          }
          default:
            return [];
        }
      }),
    ];
  };
  lines.push(
    ...edgeLines(
      screenEdges.filter((e) => e.type !== 'contains'),
      '  ',
    ),
  );
  for (const e of artifacts.edges)
    if (e.type === 'opens' && e.to === id)
      lines.push(`  deep link ${e.from} ${json(view.name(e.from) ?? '')}`);

  if (screen.texts?.length) {
    lines.push('texts:');
    for (const t of screen.texts) lines.push(`  ${str(t.text)}${when(t.when)}`);
  }

  if (paths.length) {
    lines.push(
      paths.every((p) => roots.has(p.start)) ? 'paths from an orphan:' : 'paths from an entry:',
    );
    for (const p of capped(paths, BRIEF_LIMITS.paths, 'paths', 'derived/paths.json')) {
      const hops = p.hops.flatMap((h) => {
        const how =
          h.via === 'back'
            ? 'back'
            : h.via === 'redirect'
              ? 'redirected'
              : h.via === 'app_event'
                ? 'link or app event'
                : h.action.startsWith('screen.')
                  ? 'moves on by itself'
                  : `tap ${h.action}${(() => {
                      const n = view.name(h.action);
                      return n === null ? '' : ` ${json(n)}`;
                    })()}`;
        return [how, h.to];
      });
      const start = roots.has(p.start) ? `orphan ${p.start}` : p.start;
      lines.push(`  ${[start, ...hops].join(' › ')}`);
    }
  }

  const incoming = artifacts.edges.filter(
    (e): e is Extract<ArtifactEdge, { type: 'navigates_to' }> =>
      e.type === 'navigates_to' && e.to === id,
  );
  if (incoming.length) {
    lines.push('opened from:');
    for (const e of capped(incoming, BRIEF_LIMITS.opened_from, 'opened from', 'edges.jsonl')) {
      const on = view.screenOf.get(e.from);
      const name = view.name(e.from);
      lines.push(
        `  ${e.from}${name === null ? '' : ` ${json(name)}`}${on ? ` on ${on}` : ''} · ${e.mode}${e.via ? `, via ${e.via}` : ''}${when(e.when)}`,
      );
    }
  }

  const flows = artifacts.derived.flows.filter((f) =>
    f.steps.some((s) => s === id || view.screenOf.get(s) === id),
  );
  if (flows.length) lines.push(`in flows: ${flows.map((f) => f.id).join(', ')}`);

  // ── What is on it ──
  const members = screenEdges.filter((e) => e.type === 'contains').map((e) => e.to);
  if (members.length) lines.push(`elements (${members.length}):`);
  for (const mid of members) {
    const n = view.nodes.get(mid);
    if (!n) continue;
    lines.push(`- ${elementHead(n)}`);
    if (n.kind === 'action') {
      for (const v of n.label_variants ?? [])
        lines.push(`    label ${str(v.label)}${when(v.when)}`);
      for (const u of n.unresolved ?? []) {
        const cands = u.candidates ? `; candidates ${u.candidates.map(str).join(', ')}` : '';
        lines.push(
          `    missing ${u.part}: ${u.reason}${u.symbol ? ` at ${u.symbol}` : ''}${u.file ? ` (${u.file}:${u.line ?? '?'})` : ''}${cands}`,
        );
      }
      for (const x of n.effects ?? []) {
        const texts = x.texts ? ` texts ${x.texts.map(str).join(', ')}` : '';
        lines.push(`    ${x.kind}${x.target ? ` ${x.target}` : ''}${texts}${when(x.when)}`);
      }
    }
    lines.push(...edgeLines(out(mid), '    '));
    if (n.kind === 'action' && n.reaches?.length) {
      const shown = capped(n.reaches, BRIEF_LIMITS.reaches, `reaches of ${mid}`, screenFile(id));
      lines.push(`    reaches: ${shown.map((r) => `${r.symbol} ${r.file}:${r.line}`).join('; ')}`);
    }
  }

  function elementHead(n: ArtifactNode): string {
    const parts: string[] = [n.id];
    switch (n.kind) {
      case 'action':
        parts.push(n.element, ...(n.gesture ? [n.gesture] : []), str(n.label));
        if (n.icon) parts.push(`icon ${n.icon}`);
        if (n.range) parts.push(`range ${JSON.stringify(n.range)}`);
        break;
      case 'field':
        parts.push(`field ${n.input_type}`, `label ${str(n.label)}`);
        if (n.hint) parts.push(`hint ${str(n.hint)}`);
        if (n.required) parts.push('required');
        if (n.secure) parts.push('secure');
        break;
      case 'message':
        parts.push(`message ${n.type}`, str(n.text));
        if (n.title) parts.push(`title ${str(n.title)}`);
        break;
      case 'setting':
        parts.push(`setting ${n.type}`, str(n.label));
        if (n.default !== undefined) parts.push(`default ${JSON.stringify(n.default)}`);
        if (n.persisted_key) parts.push(`key ${n.persisted_key}`);
        break;
      default:
        break;
    }
    if ('slot' in n && n.slot) parts.push(`slot ${n.slot}`);
    parts.push(...conf(n), at(n.source));
    return parts.join(' · ');
  }

  // ── Conditions, numbered above: known ones first, then the code Helpwright saw, by file ──
  if (conds.size) {
    lines.push('conditions:');
    const byFile = new Map<string, string[]>();
    let longExpressions = 0;
    for (const [cid, num] of conds) {
      const n = view.nodes.get(cid) as Node<'condition'> | undefined;
      if (!n) {
        lines.push(`  ${num} ${cid}`);
        continue;
      }
      let expr = n.expression.replace(/\s+/g, ' ');
      if (expr.length > BRIEF_LIMITS.expression) {
        expr = `${expr.slice(0, BRIEF_LIMITS.expression - 1)}…`;
        longExpressions++;
      }
      if (n.type !== 'opaque') {
        const platforms = n.platforms ? ` (true on ${n.platforms.join(', ')})` : '';
        lines.push(`  ${num} ${n.type}: ${expr}${platforms}`);
        continue;
      }
      const list = byFile.get(n.source.file) ?? [];
      list.push(`    ${num} :${n.source.line} ${expr}`);
      byFile.set(n.source.file, list);
    }
    for (const [file, list] of [...byFile].sort(([a], [b]) => (a < b ? -1 : 1))) {
      lines.push(`  code in ${file}:`, ...list);
    }
    if (longExpressions) {
      cut.push(
        `${longExpressions} long condition expressions (conditions.json, by the source line)`,
      );
    }
  }

  // ── Gaps in the files this screen is built from ──
  const files = new Set([
    screenFileOf,
    ...members.flatMap((m) => view.nodes.get(m)?.source.file ?? []),
  ]);
  const gaps = artifacts.derived.gaps.filter(
    (g) =>
      (g.kind === 'orphan_screen' && g.detail === id) ||
      (SCREEN_GAPS.has(g.kind) && g.file !== undefined && files.has(g.file)),
  );
  if (gaps.length) {
    lines.push(`gaps in this screen's files (${gaps.length}):`);
    for (const g of capped(gaps, BRIEF_LIMITS.gaps, 'gaps', 'derived/gaps.json')) {
      const opened = g.opened_at
        ? `; opened at ${g.opened_at.map((o) => `${o.file}:${o.line} (${o.symbol})`).join(', ')}`
        : '';
      const texts = g.texts ? `; texts ${g.texts.map(json).join(', ')}` : '';
      const place = g.file ? ` ${g.file}:${g.line ?? '?'}` : '';
      lines.push(
        `  ${g.kind}${place} ${g.kind === 'orphan_screen' ? 'no entry reaches it and nothing Helpwright read opens it' : g.detail}${g.symbol ? ` in ${g.symbol}` : ''}${texts}${opened}`,
      );
    }
  }

  const others = artifacts.manifest.locales.filter((l) => l !== locale);
  lines.push(
    `texts are in ${locale}${others.length ? `; other locales (${others.join(', ')}) in strings/<locale>.json` : ''}`,
  );
  if (cut.length) {
    lines.push(
      `cut short: ${cut.join('; ')}. The full screen is ${screenFile(id)}; its edges are in edges.jsonl.`,
    );
  }
  return { screen: id, text: lines.join('\n'), cut };
}

/** A screen id from what an agent typed: the id itself, or its name without `screen.`. */
export function screenIdOf(view: ArtifactsView, asked: string): string | null {
  for (const id of [asked, `screen.${asked}`]) if (view.nodes.get(id)?.kind === 'screen') return id;
  return null;
}
