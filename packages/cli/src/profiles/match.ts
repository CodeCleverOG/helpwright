/**
 * Matchers: which rules apply to an NCM `invoke` node. Rules match
 * **resolved symbols**, never text, so import aliases and same-named app classes can't fool them.
 *
 * - `call: pkg#Class.method` matches a call of exactly that symbol. String accessors are calls
 *   too: `'key'.tr()` is `{ call: easy_localization#StringTranslateExtension.tr, key: receiver }`.
 * - `invoke: pkg#Class` matches a constructor of that class, and of a class that extends it
 *   (`class PillButton extends OutlinedButton` *is* an `OutlinedButton`). Named constructors
 *   are their own symbols (`flutter#ElevatedButton.icon`) and are listed explicitly, so a static
 *   method of the class (`ListTile.divideTiles`) never matches.
 * - `annotation: pkg#Class` matches a declaration annotated with it (`@RoutePage()`):
 *   `matchAnnotations`.
 * - A rule with `receiver` also needs the call's receiver to be one of those symbols.
 */
import type { Declaration, Invoke } from '@helpwright/core';
import type { Rule, Rulebook } from './rulebook.ts';

/** What matching needs to know about the app's classes. */
export interface Types {
  /** Every supertype of a class symbol (from `declarations`), or none when unknown. */
  supertypes(symbol: string): readonly string[];
}

export const noTypes: Types = { supertypes: () => [] };

interface Index {
  invoke: Map<string, Rule[]>;
  call: Map<string, Rule[]>;
  order: Map<Rule, number>;
}

const indexes = new WeakMap<Rulebook, Index>();

function indexOf(book: Rulebook): Index {
  let index = indexes.get(book);
  if (index === undefined) {
    index = { invoke: new Map(), call: new Map(), order: new Map() };
    for (const [i, rule] of book.rules.entries()) {
      index.order.set(rule, i);
      if (rule.match !== 'invoke' && rule.match !== 'call') continue;
      const map = index[rule.match];
      for (const s of rule.symbols) {
        const list = map.get(s);
        if (list) list.push(rule);
        else map.set(s, [rule]);
      }
    }
    indexes.set(book, index);
  }
  return index;
}

/**
 * The rules that match `node`, in the rulebook's precedence order (helpwright.yaml first). With
 * `kind`, only rules of that kind (`roles.text`) or under that prefix (`roles.`, `effects.`).
 */
export function matchRules(book: Rulebook, node: Invoke, types: Types, kind?: string): Rule[] {
  const index = indexOf(book);
  const found = new Set<Rule>(index.call.get(node.symbol));
  for (const symbol of [node.symbol, ...types.supertypes(node.symbol)]) {
    for (const rule of index.invoke.get(symbol) ?? []) found.add(rule);
  }
  const wanted = (r: Rule) =>
    (kind === undefined || (kind.endsWith('.') ? r.kind.startsWith(kind) : r.kind === kind)) &&
    onReceiver(r, node);
  return [...found]
    .filter(wanted)
    .sort((a, b) => (index.order.get(a) ?? 0) - (index.order.get(b) ?? 0));
}

/**
 * A rule with `receiver` matches only calls on one of those fields or getters
 * (`controller.onFeatureTapped.add(…)`, not any `List.add`).
 */
function onReceiver(rule: Rule, node: Invoke): boolean {
  const wanted = rule.attrs.receiver;
  if (wanted === undefined) return true;
  const receiver = node.receiver;
  const symbol =
    receiver?.t === 'expr' || receiver?.t === 'invoke' || receiver?.t === 'const'
      ? receiver.symbol
      : undefined;
  return (
    symbol !== undefined && (Array.isArray(wanted) ? wanted.includes(symbol) : wanted === symbol)
  );
}

/** The `annotation` rules that match a declaration's annotations, in precedence order. */
export function matchAnnotations(book: Rulebook, declaration: Declaration, kind?: string): Rule[] {
  const annotations = declaration.annotations ?? [];
  return book.rules.filter(
    (r) =>
      r.match === 'annotation' &&
      (kind === undefined || r.kind === kind) &&
      r.symbols.some((s) => annotations.includes(s)),
  );
}

/** Whether `symbol` is one of a list of class symbols, or extends one. */
export function isA(symbol: string, classes: readonly string[], types: Types): boolean {
  return classes.includes(symbol) || types.supertypes(symbol).some((s) => classes.includes(s));
}
