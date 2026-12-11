/**
 * The two hashes of every node. Neither covers location (`source`,
, an action's `reaches` and the place of a missing
 * effect), so moving code causes no churn:
 *
 * - `meaning`: the node's own non-text fields, its parent (the screen that contains it, the
 *   field a validation belongs to) and what it does: its outgoing edges except `contains` (a new
 *   button doesn't change its screen's meaning). A condition or validation an edge points at is
 *   hashed by its content (type and expression, rule), not its id, so renumbered opaque
 *   conditions don't churn and a rule change (`min_length:6` → `8`) is a meaning change.
 * - `text`: every visible text the node shows, in the default locale (with template params), plus
 *   the candidate texts of a missing label. The KB and FAQs are written in the default locale and
 *   other locales are rendered from the ids, so a translation edit is no change to them (else a
 *   community translation would mark almost every FAQ stale).
 *
 * Algorithm: SHA-256 of canonical JSON (sorted keys), first 8 hex characters.
 */
import { createHash } from 'node:crypto';
import type { ArtifactEdge, ArtifactNode } from '@helpwright/core';

/** Visible text fields: they hold `string` node ids. */
export const TEXT_KEYS = ['title', 'label', 'hint', 'text', 'message', 'usage_description'];

/** JSON with object keys sorted at every level: the same value always gives the same text. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function hash8(value: unknown): string {
  return createHash('sha256').update(canonical(value)).digest('hex').slice(0, 8);
}

export type Unhashed = {
  [K in ArtifactNode['kind']]: Omit<Extract<ArtifactNode, { kind: K }>, 'hash'>;
}[ArtifactNode['kind']];
type Edge = Pick<ArtifactEdge, 'from' | 'type' | 'to'> & {
  mode?: string;
  via?: string | undefined;
  when?: string[] | undefined;
};

/** Adds `hash: { meaning, text }` to every node. Nodes and edges must be all the artifacts. */
export function withHashes(
  nodes: readonly Unhashed[],
  edges: readonly Edge[],
  locale: string,
): ArtifactNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = new Map<string, Edge[]>();
  const parent = new Map<string, string>();
  for (const e of edges) {
    if (e.type === 'contains' || e.type === 'validates') parent.set(e.to, e.from);
    if (e.type === 'contains') continue;
    const list = out.get(e.from) ?? [];
    list.push(e);
    out.set(e.from, list);
  }
  // What an edge target means: a condition or validation by content, anything else by id.
  const target = (id: string): unknown => {
    const n = byId.get(id) as Record<string, unknown> | undefined;
    if (n?.kind === 'condition')
      return { type: n.type, expression: n.expression, platforms: n.platforms };
    if (n?.kind === 'validation') return { rule: n.rule };
    return id;
  };
  const shownText = (s: { values: Record<string, string>; params?: unknown }) => ({
    value: s.values[locale] ?? null,
    params: s.params,
  });
  const texts = (ids: readonly (string | null | undefined)[]) =>
    ids.map((id) => {
      const s = id ? byId.get(id) : undefined;
      return s?.kind === 'string' ? shownText(s) : null;
    });

  return nodes.map((n) => {
    const own: Record<string, unknown> = {};
    const shown: (string | null | undefined)[] = [];
    for (const [k, v] of Object.entries(n)) {
      if (k === 'id' || k === 'source' || k === 'reaches') continue;
      if (TEXT_KEYS.includes(k)) {
        shown.push(v as string | null);
        own[k] = v === null ? null : 'text'; // whether it shows a text is meaning; which, text
      } else if (k === 'label_variants' && Array.isArray(v)) {
        own[k] = v.map((x: { label: string; when?: string[] }) => {
          shown.push(x.label);
          return { label: 'text', when: x.when?.map(target) };
        });
      } else if (k === 'texts' && Array.isArray(v)) {
        own[k] = v.map((x: { text: string; when?: string[] }) => {
          shown.push(x.text);
          return { text: 'text', when: x.when?.map(target) };
        });
      } else if (k === 'effects' && Array.isArray(v)) {
        own[k] = v.map((x: { when?: string[] }) => ({ ...x, when: x.when?.map(target) }));
      } else if (k === 'unresolved' && Array.isArray(v)) {
        own[k] = v.map(({ candidates, ...rest }: { candidates?: string[] }) => {
          shown.push(...(candidates ?? []));
          return { ...rest, file: undefined, line: undefined };
        });
      } else own[k] = v;
    }
    let text: unknown = texts(shown);
    if (n.kind === 'string') {
      delete own.values;
      delete own.params;
      text = shownText(n);
    }
    const effects = (out.get(n.id) ?? [])
      .map((e) => ({
        type: e.type,
        to: target(e.to),
        mode: e.mode,
        via: e.via,
        when: e.when?.map(target),
      }))
      .map(canonical)
      .sort();
    const p = parent.get(n.id);
    const meaning = { ...own, parent: p === undefined ? null : target(p), effects };
    return { ...n, hash: { meaning: hash8(meaning), text: hash8(text) } };
  });
}
