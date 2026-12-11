/**
 * Rename detection, used by change detection in Phase 4. For each pair of one
 * removed and one added node of the same kind, signals add up to a score:
 *
 * | Signal                                      | Weight |
 * |---------------------------------------------|--------|
 * | same l10n key (of its first text)           | 4      |
 * | same effect targets (navigates_to/triggers) | 3      |
 * | same parent screen                          | 2      |
 * | label similarity (1 − normalized edit distance), times | 2 |
 *
 * A pair is a rename when it scores at least {@link THRESHOLD}, is the best pair of both its
 * nodes, and no other pair of either node comes within {@link MARGIN} of it. Anything else,
 * ties included, stays removed + added: deterministic, never a guess.
 */
import type { Artifacts, ArtifactNode } from '@helpwright/core';
import { TEXT_KEYS } from './hash.ts';

export const THRESHOLD = 4;
export const MARGIN = 1;

export interface Rename {
  from: string;
  to: string;
  score: number;
}

interface Profile {
  id: string;
  kind: string;
  key: string | null;
  label: string;
  effects: string;
  parent: string | null;
}

/** Edit distance between two strings, by code point. */
export function editDistance(a: string, b: string): number {
  const x = Array.from(a);
  const y = Array.from(b);
  let row = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++) {
      next[j] = Math.min(
        (row[j] ?? 0) + 1,
        (next[j - 1] ?? 0) + 1,
        (row[j - 1] ?? 0) + (x[i - 1] === y[j - 1] ? 0 : 1),
      );
    }
    row = next;
  }
  return row[y.length] ?? 0;
}

function similarity(a: string, b: string): number {
  if (a === '' || b === '') return 0;
  const longest = Math.max(Array.from(a).length, Array.from(b).length);
  return 1 - editDistance(a.toLowerCase(), b.toLowerCase()) / longest;
}

function profiles(artifacts: Artifacts): Map<string, Profile> {
  const strings = new Map<string, Extract<ArtifactNode, { kind: 'string' }>>();
  for (const n of artifacts.nodes) if (n.kind === 'string') strings.set(n.id, n);
  const effects = new Map<string, string[]>();
  const parent = new Map<string, string>();
  for (const e of artifacts.edges) {
    if (e.type === 'navigates_to' || e.type === 'triggers')
      effects.set(e.from, [...(effects.get(e.from) ?? []), e.to]);
    if (e.type === 'contains') parent.set(e.to, e.from);
  }
  const locale = artifacts.manifest.default_locale;
  const out = new Map<string, Profile>();
  for (const n of artifacts.nodes) {
    const fields = n as Record<string, unknown>;
    const ref = TEXT_KEYS.map((k) => fields[k]).find((v): v is string => typeof v === 'string');
    const s = ref ? strings.get(ref) : undefined;
    out.set(n.id, {
      id: n.id,
      kind: n.kind,
      key: s?.key ?? null,
      label: s ? (s.values[locale] ?? Object.values(s.values)[0] ?? '') : '',
      effects: [...new Set(effects.get(n.id) ?? [])].sort().join(' '),
      parent: parent.get(n.id) ?? null,
    });
  }
  return out;
}

function score(a: Profile, b: Profile): number {
  let s = 0;
  if (a.key !== null && a.key === b.key) s += 4;
  if (a.effects !== '' && a.effects === b.effects) s += 3;
  if (a.parent !== null && a.parent === b.parent) s += 2;
  s += 2 * similarity(a.label, b.label);
  return Math.round(s * 1000) / 1000;
}

/** Renames between an old and new artifacts of the same app, sorted by old id. */
export function detectRenames(before: Artifacts, after: Artifacts): Rename[] {
  const old = profiles(before);
  const now = profiles(after);
  const removed = [...old.values()].filter((p) => !now.has(p.id));
  const added = [...now.values()].filter((p) => !old.has(p.id));
  const pairs: Rename[] = [];
  for (const r of removed)
    for (const a of added)
      if (r.kind === a.kind) pairs.push({ from: r.id, to: a.id, score: score(r, a) });

  // The two best scores of every node's pairs: a pair wins only when it is clearly the best.
  const top = new Map<string, [number, number]>();
  const note = (id: string, s: number) => {
    const [first, second] = top.get(id) ?? [-1, -1];
    top.set(id, s > first ? [s, first] : [first, Math.max(second, s)]);
  };
  for (const p of pairs) {
    note(`-${p.from}`, p.score);
    note(`+${p.to}`, p.score);
  }
  const clear = (id: string, s: number) => {
    const [first, second] = top.get(id) ?? [-1, -1];
    return s === first && second <= s - MARGIN;
  };
  return pairs
    .filter(
      (p) => p.score >= THRESHOLD && clear(`-${p.from}`, p.score) && clear(`+${p.to}`, p.score),
    )
    .sort((a, b) => (a.from < b.from ? -1 : 1));
}
