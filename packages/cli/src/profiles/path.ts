/**
 * Path expressions over NCM (grammar in `@helpwright/core` profile.ts): how a rule reads a
 * value from the node it matched, e.g. `arg.child.text` or `arg.appBar > flutter#AppBar.arg.title`.
 *
 * A path can read more than one value: a closure can return in several places, and a value
 * shown only sometimes (`isEdit ? Text('Edit') : Text('New')`) gives both branches. Each value
 * carries the conditions it was read under (`when`), so nothing is guessed or dropped.
 *
 * Steps:
 * - `arg.<name|index>`: an argument of a call or constructor.
 * - `returns`: what a closure returns (builders).
 * - `receiver`: what a method is called on (`'key'.tr()` → `'key'`).
 * - `text`: the text a node shows, through the rulebook's `text` role (`Text('Hi')` → `'Hi'`).
 *   A value that already is text (a string literal, template, constant or String expression)
 *   is its own text, and so is a translation call (`'key'.tr()`, `Text('key').tr()`).
 * - `inner_text`: the first text anywhere inside a node, through its arguments in order
 *   (`InkWell(child: Padding(child: Text('Open')))` → `'Open'`). Callbacks are not looked in.
 * - `type_arg.<n>`: a type argument (`on<LoginSubmitted>`), as an `expr` whose symbol is the class.
 * - `> pkg#Class`: the value must be that class (or extend it); other values are dropped.
 *
 * A `const` holding a structure (the app's own constant widgets) is read through.
 */
import { type Cond, type Ncm, type PathStep, type Span, parsePath } from '@helpwright/core';
import { isA, matchRules, type Types } from './match.ts';
import { pathsOf, type Rulebook } from './rulebook.ts';

export interface When {
  cond: Cond;
  source: string;
  /** True on the `then` side, false on the `else` side. */
  holds: boolean;
  /** Where the test is written. */
  span: Span;
}

export interface PathValue {
  node: Ncm;
  /** The conditions the value was read under, outermost first. Empty when it's always there. */
  when: When[];
}

export interface PathEnv {
  book: Rulebook;
  types: Types;
}

const parsed = new Map<string, PathStep[]>();

function stepsOf(path: string): PathStep[] {
  let steps = parsed.get(path);
  if (steps === undefined) {
    const result = parsePath(path);
    // Profiles are validated when loaded, so this is a bug in the caller.
    if (typeof result === 'string') throw new Error(`invalid path "${path}": ${result}`);
    steps = result;
    parsed.set(path, steps);
  }
  return steps;
}

/** Splits conditionals into their branches and reads through structured constants. */
function expand(value: PathValue): PathValue[] {
  const { node, when } = value;
  if (node.t === 'conditional') {
    const side = (n: Ncm | null, holds: boolean) =>
      n === null
        ? []
        : expand({
            node: n,
            when: [...when, { cond: node.cond, source: node.source, holds, span: node.span }],
          });
    return [...side(node.then, true), ...side(node.else, false)];
  }
  if (node.t === 'const' && node.value.t !== 'literal' && node.value.t !== 'expr') {
    return expand({ node: node.value, when });
  }
  return [value];
}

function isText(node: Ncm): boolean {
  switch (node.t) {
    case 'literal':
      return typeof node.value === 'string';
    case 'template':
    case 'const':
      return true;
    case 'expr':
      return node.type === 'dart:core#String';
    default:
      return false;
  }
}

function step(value: PathValue, s: PathStep, env: PathEnv): PathValue[] {
  const { node, when } = value;
  const at = (n: Ncm | undefined): PathValue[] => (n === undefined ? [] : [{ node: n, when }]);
  switch (s.step) {
    case 'arg':
      return node.t === 'invoke' ? at(node.args[s.name]) : [];
    case 'receiver':
      return node.t === 'invoke' ? at(node.receiver) : [];
    case 'returns':
      return node.t === 'closure' ? node.returns.flatMap((r) => at(r)) : [];
    case 'type_arg': {
      // A type is not a value in NCM: it is read as an expression naming the class.
      const type = node.t === 'invoke' ? node.type_args?.[s.index] : undefined;
      return type ? at({ t: 'expr', source: type, symbol: type }) : [];
    }
    case 'is':
      return node.t === 'invoke' && isA(node.symbol, [s.type], env.types) ? [value] : [];
    case 'text':
      if (node.t === 'invoke') {
        const rule = matchRules(env.book, node, env.types, 'roles.text')[0];
        if (rule) return readFirst(node, pathsOf(rule, 'text'), env, when);
        // A translation call is its own text, also one on a widget (`Text('key').tr()`).
        const strings = matchRules(env.book, node, env.types, 'strings');
        return strings.some((r) => r.attrs.key !== undefined) ? [value] : [];
      }
      return isText(node) ? [value] : [];
    case 'inner_text':
      return innerText(value, env);
    case 'last':
      return node.t === 'list' ? at(node.items.at(-1)) : [];
  }
}

/**
 * The first text inside a value, depth-first through arguments and list items. Inside, only
 * what the `text` role reads counts (`Text('Open')`), not any string argument (`viewType: 'x'`).
 */
function innerText(value: PathValue, env: PathEnv, top = true): PathValue[] {
  const { node, when } = value;
  if (top || node.t === 'invoke') {
    const own = step(value, { step: 'text' }, env);
    if (own.length > 0) return own;
  }
  const children =
    node.t === 'invoke' ? Object.values(node.args) : node.t === 'list' ? node.items : [];
  for (const child of children) {
    for (const v of expand({ node: child, when })) {
      const found = innerText(v, env, false);
      if (found.length > 0) return found;
    }
  }
  return [];
}

/** Every value `path` reads from `node`. */
export function readPath(node: Ncm, path: string, env: PathEnv, when: When[] = []): PathValue[] {
  let values = expand({ node, when });
  for (const s of stepsOf(path)) {
    values = values.flatMap((v) => step(v, s, env)).flatMap(expand);
  }
  return values;
}

/** The values of the first path that reads any ("first one found wins"). */
export function readFirst(
  node: Ncm,
  paths: string | readonly string[],
  env: PathEnv,
  when: When[] = [],
): PathValue[] {
  for (const path of typeof paths === 'string' ? [paths] : paths) {
    const values = readPath(node, path, env, when);
    if (values.length > 0) return values;
  }
  return [];
}
