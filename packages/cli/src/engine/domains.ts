/**
 * Value domains: the constants an app field can hold, and what UI
 * that depends on the field shows for each one.
 *
 * The helper turns a constant map or list looked up by a field into one branch per value
 * (`field == value ? page : …`). This module reads those branches and the constants a handler
 * writes, so a tap that sets the field and then opens something opens only the view that
 * value shows. A branch the written value rules out is dropped. One it doesn't settle stays,
 * under `when: field == value`.
 */
import type { Cond, Ncm } from '@helpwright/core';
import type { When } from '../profiles/path.ts';

/** A constant's identity: the same literal, or the same enum constant. Undefined otherwise. */
export function constIdentity(n: Ncm): string | undefined {
  if (n.t === 'literal') return `v:${JSON.stringify(n.value)}`;
  if (n.t !== 'const') return undefined;
  if (n.value.t === 'literal') return `v:${JSON.stringify(n.value.value)}`;
  if (n.value.t === 'invoke') return `s:${n.symbol}`;
  return undefined;
}

/**
 * `field == value` when [holds] is the side where that equality is true (`eq` on the true
 * side, `ne` on the false side). The field may be either side (`_page == Ids.about`, or the
 * constant first, which is how a map lookup is written). A `.value` read names the field
 * through `notifier`.
 */
export function fieldEquality(
  cond: Cond,
  holds: boolean,
): { field: string; value: Ncm } | undefined {
  if (cond.op !== 'eq' && cond.op !== 'ne') return undefined;
  if ((cond.op === 'eq') !== holds) return undefined;
  return pair(cond.left, cond.right) ?? pair(cond.right, cond.left);
}

function pair(value: Ncm, field: Ncm): { field: string; value: Ncm } | undefined {
  if (field.t !== 'expr') return undefined;
  const name = field.notifier ?? field.symbol;
  if (!name || constIdentity(value) === undefined) return undefined;
  return { field: name, value };
}

/** [node] with every read of a bound field replaced by the constant written there. */
export function substitute(node: Ncm, bound: ReadonlyMap<string, Ncm>): Ncm {
  if (node.t === 'expr') {
    const hit =
      (node.notifier && bound.get(node.notifier)) || (node.symbol && bound.get(node.symbol));
    if (hit) return hit;
  }
  if (node.t === 'invoke' && node.receiver)
    return { ...node, receiver: substitute(node.receiver, bound) };
  if (node.t === 'const') return { ...node, value: substitute(node.value, bound) };
  return node;
}

function substituteCond(cond: Cond, bound: ReadonlyMap<string, Ncm>): Cond {
  const sub = (n: Ncm) => substitute(n, bound);
  switch (cond.op) {
    case 'not':
      return { ...cond, arg: substituteCond(cond.arg, bound) };
    case 'and':
    case 'or':
      return { ...cond, args: cond.args.map((a) => substituteCond(a, bound)) };
    case 'test':
    case 'is':
    case 'is_not':
      return { ...cond, value: sub(cond.value) };
    default:
      return { ...cond, left: sub(cond.left), right: sub(cond.right) };
  }
}

/**
 * Whether [test] follows under [bound]. `true` or `false` when the constants settle it,
 * undefined when it still depends on the run.
 */
export function settled(
  test: When,
  bound: ReadonlyMap<string, Ncm>,
  known: (cond: Cond) => boolean | undefined,
): boolean | undefined {
  const k = known(substituteCond(test.cond, bound));
  return k === undefined ? undefined : k === test.holds;
}

/**
 * Whether [tests] hold given the constants written so far. `no` when one is false, so that
 * view is not what this tap shows. `yes` when every one follows. `maybe` when a test still
 * depends on the run: the view stays, with its `when`.
 */
export function testsHold(
  tests: readonly When[],
  bound: ReadonlyMap<string, Ncm>,
  known: (cond: Cond) => boolean | undefined,
): 'yes' | 'no' | 'maybe' {
  let maybe = false;
  for (const w of tests) {
    const result = settled(w, bound, known);
    if (result === undefined) maybe = true;
    else if (!result) return 'no';
  }
  return maybe ? 'maybe' : 'yes';
}
