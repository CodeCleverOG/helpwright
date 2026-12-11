/**
 * Values with their surroundings. The engine reads a wrapper component's tree, or a helper
 * method's calls, with the caller's arguments in place of the parameters: in
 * `PrimaryButton(label: 'Continue', onTap: …)`, the `ElevatedButton` inside reads `'Continue'`
 * where `PrimaryButton`'s tree says `label`.
 *
 * - **Bindings** say what a parameter or a widget field stands for: a parameter by name (NCM
 *   `expr.param`), a field by symbol (`my_app#PrimaryButton.label`, read in `build` or through
 *   `widget.label`).
 * - **Closures keep their bindings**: a handler built inside a wrapper is traced later, with
 *   the wrapper's arguments still in place.
 * - **Origins**: a value passed in from a call site remembers that site (the outermost one), so
 *   a fact found inside a wrapper is recorded where the app uses the wrapper.
 */
import type { Cond, Declaration, Invoke, Ncm } from '@helpwright/core';

export interface Bindings {
  fields: ReadonlyMap<string, Ncm>;
  params: ReadonlyMap<string, Ncm>;
  /** Loop variables by name (NCM `expr.each`): the item, and the fields its constructor sets. */
  each?: ReadonlyMap<string, EachItem> | undefined;
  /** What `this` is, inside a getter read on a known item (`tier.label` on `AccessTier.full`). */
  self?: Ncm | undefined;
}

/** One item of a list a loop walks: `NavItem(label: 'Feed')`, `SortOrder.newest`. */
export interface EachItem {
  item: Ncm;
  fields: ReadonlyMap<string, Ncm>;
}

export const NO_BINDINGS: Bindings = { fields: new Map(), params: new Map() };

/** Where a value was passed in from: a call site in the app's code. */
export interface Site {
  file: string;
  line: number;
  /** False when the value only went through a subclass's constructor (`PillButton` *is* a button). */
  inferred: boolean;
}

const closureBindings = new WeakMap<object, Bindings>();
const origins = new WeakMap<object, Site>();

export function bindingsOf(closure: Ncm): Bindings {
  return closureBindings.get(closure) ?? NO_BINDINGS;
}

export function originOf(value: Ncm): Site | undefined {
  return origins.get(value);
}

/** A literal, template, constant or expression: a value a branch can hand on as it is. */
function handed(node: Ncm): boolean {
  return node.t === 'literal' || node.t === 'template' || node.t === 'const' || node.t === 'expr';
}

/** The same handed value: one object, the same parameter, or the same string literal. */
function sameHanded(a: Ncm, b: Ncm): boolean {
  if (a === b) return true;
  if (a.t === 'expr' && b.t === 'expr' && a.param !== undefined && a.param === b.param) return true;
  return (
    a.t === 'literal' && b.t === 'literal' && typeof a.value === 'string' && a.value === b.value
  );
}

/** Whether `node` reads `value` (the receiver or an argument of a call that transforms it). */
function usesHanded(node: Ncm, value: Ncm): boolean {
  if (sameHanded(node, value)) return true;
  switch (node.t) {
    case 'invoke':
      return (
        (node.receiver !== undefined && usesHanded(node.receiver, value)) ||
        Object.values(node.args).some((arg) => usesHanded(arg, value))
      );
    case 'const':
      return usesHanded(node.value, value);
    default:
      return false;
  }
}

/**
 * A test Helpwright can't decide where one branch hands the value on unchanged and the other changes
 * it (`isTrimmed ? _trim(m) : m`). The unchanged value. Undefined when both branches are real
 * texts or neither hands the other on.
 */
export function unchanged(node: Ncm): Ncm | undefined {
  if (node.t !== 'conditional' || !node.else) return undefined;
  const { then, else: other } = node;
  if (handed(other) && !handed(then) && usesHanded(then, other)) return other;
  if (handed(then) && !handed(other) && usesHanded(other, then)) return then;
  return undefined;
}

/**
 * `node` with every unchanged branch replaced by the value it hands on. The same node
 * when nothing changes, so a caller can tell whether a text was kept.
 */
export function foldUnchanged(node: Ncm): Ncm {
  const kept = unchanged(node);
  if (kept) return kept;
  switch (node.t) {
    case 'invoke': {
      let changed = false;
      const args: Record<string, Ncm> = {};
      for (const [key, value] of Object.entries(node.args)) {
        const next = foldUnchanged(value);
        args[key] = next;
        if (next !== value) changed = true;
      }
      const receiver = node.receiver ? foldUnchanged(node.receiver) : undefined;
      if (receiver && receiver !== node.receiver) changed = true;
      if (!changed) return node;
      return { ...node, args, ...(receiver ? { receiver } : {}) };
    }
    case 'conditional': {
      const then = foldUnchanged(node.then);
      const other = node.else ? foldUnchanged(node.else) : undefined;
      if (then === node.then && other === node.else) return node;
      return { ...node, then, ...(other ? { else: other } : {}) };
    }
    case 'const': {
      const value = foldUnchanged(node.value);
      return value === node.value ? node : { ...node, value };
    }
    case 'list': {
      const items = node.items.map((item) => foldUnchanged(item));
      return items.every((item, i) => item === node.items[i]) ? node : { ...node, items };
    }
    default:
      return node;
  }
}

const isEmpty = (b: Bindings) =>
  b.fields.size === 0 && b.params.size === 0 && (b.each?.size ?? 0) === 0 && !b.self;

export function merge(outer: Bindings, inner: Bindings): Bindings {
  if (isEmpty(outer)) return inner;
  if (isEmpty(inner)) return outer;
  const each = new Map([...(outer.each ?? []), ...(inner.each ?? [])]);
  const self = inner.self ?? outer.self;
  return {
    fields: new Map([...outer.fields, ...inner.fields]),
    params: new Map([...outer.params, ...inner.params]),
    ...(each.size ? { each } : {}),
    ...(self ? { self } : {}),
  };
}

/** Bindings that put `item` in place of the loop variable `name`. */
export function eachBinding(name: string, item: EachItem): Bindings {
  return { fields: new Map(), params: new Map(), each: new Map([[name, item]]) };
}

/**
 * The entry of a known map (`{'title': 'History'}`) by a constant key, or a known list's item by
 * its position. Undefined when the item isn't one, or has no such entry.
 */
function entryOf(item: Ncm, key: string | number): Ncm | undefined {
  const made = item.t === 'const' ? item.value : item;
  if (made.t === 'list') return typeof key === 'number' ? made.items[key] : undefined;
  if (made.t !== 'map') return undefined;
  for (const e of made.entries) {
    const k = e.key.t === 'const' ? e.key.value : e.key;
    if (k.t === 'literal' && k.value === key) return e.value;
  }
  return undefined;
}

/** `node` with every bound parameter and field replaced by its value. */
export function bind(node: Ncm, b: Bindings): Ncm {
  if (isEmpty(b)) return node;
  const go = (n: Ncm): Ncm => bind(n, b);
  switch (node.t) {
    case 'expr': {
      // A loop variable is only ever its item, or one of the item's fields.
      if (node.each !== undefined) {
        const e = b.each?.get(node.each);
        if (!e) return node;
        if (node.key !== undefined) return entryOf(e.item, node.key) ?? node;
        if (node.source === node.each) return e.item;
        return (node.symbol === undefined ? undefined : e.fields.get(node.symbol)) ?? node;
      }
      if (b.self && node.source === 'this' && node.symbol === undefined) return b.self;
      const byParam = node.param === undefined ? undefined : b.params.get(node.param);
      if (byParam) return byParam;
      const byField = node.symbol === undefined ? undefined : b.fields.get(node.symbol);
      return byField ?? node;
    }
    case 'invoke':
      return boundCall(node, b) ?? bindInvoke(node, b);
    case 'conditional':
      return {
        ...node,
        cond: bindCond(node.cond, b),
        then: go(node.then),
        else: node.else && go(node.else),
      };
    case 'repeat':
      return { ...node, source: go(node.source), item: go(node.item) };
    case 'template':
      return { ...node, parts: node.parts.map(go) };
    case 'list':
      return { ...node, items: node.items.map(go) };
    case 'map':
      return {
        ...node,
        entries: node.entries.map((e) => ({ ...e, key: go(e.key), value: go(e.value) })),
      };
    case 'closure': {
      const copy = { ...node, returns: node.returns.map(go) };
      closureBindings.set(copy, merge(bindingsOf(node), b));
      return copy;
    }
    default:
      return node;
  }
}

/**
 * A call of a function field the caller filled (`builder(context, state)` in a component given
 * `builder: (c, s) => Shell()`, also `widget.builder(…)`): what that function returns, as the
 * helper already does for a parameter. Its own parameters stay unknown values. Undefined
 * when the field isn't bound to a function written in the app.
 */
function boundCall(node: Invoke, b: Bindings): Ncm | undefined {
  const fn = b.fields.get(node.symbol);
  if (fn?.t !== 'closure' || node.type === undefined) return undefined;
  const r = node.receiver;
  if (r && !(r.t === 'expr' && (r.source === 'widget' || r.source === 'this'))) return undefined;
  const [only, ...more] = fn.returns;
  return only && more.length === 0 ? only : fn;
}

export function bindInvoke(node: Invoke, b: Bindings): Invoke {
  if (isEmpty(b)) return node;
  const args: Record<string, Ncm> = {};
  for (const [k, v] of Object.entries(node.args)) args[k] = bind(v, b);
  return {
    ...node,
    ...(node.receiver ? { receiver: bind(node.receiver, b) } : {}),
    args,
    ...(node.modifiers ? { modifiers: node.modifiers.map((m) => bindInvoke(m, b)) } : {}),
  };
}

/** `c` with `b`'s values in place; it keeps the place its test is written at. */
export function bindCond(c: Cond, b: Bindings): Cond {
  if (isEmpty(b)) return c;
  switch (c.op) {
    case 'not':
      return { ...c, arg: bindCond(c.arg, b) };
    case 'and':
    case 'or':
      return { ...c, args: c.args.map((a) => bindCond(a, b)) };
    case 'is':
    case 'is_not':
      return { ...c, value: bind(c.value, b) };
    case 'test':
      return { ...c, value: bind(c.value, b) };
    default:
      return { ...c, left: bind(c.left, b), right: bind(c.right, b) };
  }
}

/**
 * What a call's arguments bind in the callee: its parameters by name, and the widget fields its
 * constructor parameters set. Each value remembers `site` unless it already came from further out
 * (a lookahead passes none: it must not decide where facts are recorded).
 */
export function bindArgs(call: Invoke, callee: Declaration, site?: Site): Bindings {
  const fields = new Map<string, Ncm>();
  const params = new Map<string, Ncm>();
  for (const p of callee.params ?? []) {
    const passed = call.args[p.index === undefined ? p.name : String(p.index)];
    // Left out: its default, which was not passed from anywhere.
    const arg = passed ?? p.default;
    if (arg === undefined) continue;
    if (site && passed && !origins.has(passed)) origins.set(passed, site);
    params.set(p.name, arg);
    if (p.field) fields.set(p.field, arg);
  }
  return { fields, params };
}
