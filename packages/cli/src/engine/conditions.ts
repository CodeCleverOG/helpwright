/**
 * Conditions (step 7): the tests around an element (`if (!kIsWeb) …`) or an
 * effect (`if (state is LoginSuccess) …`), mapped through the profiles' `conditions` to typed
 * condition nodes. A test no rule knows is kept as written: an `opaque` condition.
 *
 * `a && b` holds when each part holds, so it gives one condition per part. The other side of a
 * test (`else`) is its negation: `not_<value>`, with the complementary platforms.
 */
import { Platform, type Cond, type Ncm } from '@helpwright/core';
import type { Rulebook } from '../profiles/rulebook.ts';
import { slug } from '../artifacts/ids.ts';

/** One condition, before it becomes a node: its id is final except for opaque numbering. */
export interface CondFact {
  type: 'auth' | 'plan' | 'role' | 'flag' | 'permission' | 'state' | 'platform' | 'opaque';
  /** `premium`, `not_premium`; empty for opaque ones (numbered per screen later). */
  value: string;
  /** Where the test is written, when known. */
  at?: { file: string; line: number };
  expression: string;
  platforms?: Platform[];
}

const symbolOf = (n: Ncm): string | undefined =>
  n.t === 'expr' || n.t === 'invoke' || n.t === 'const' ? n.symbol : undefined;

function known(book: Rulebook, n: Ncm, holds: boolean): CondFact | undefined {
  const symbol = symbolOf(n);
  const rule = symbol === undefined ? undefined : book.conditions.get(symbol);
  if (rule === undefined) return undefined;
  if (rule.type === 'platform') {
    const on = rule.value as Platform[];
    const platforms = holds ? [...on] : Platform.options.filter((p) => !on.includes(p));
    const name = on.join('_');
    return {
      type: 'platform',
      value: holds ? name : `not_${name}`,
      expression:
        on.length === 1
          ? `platform ${holds ? '==' : '!='} ${name}`
          : `platform ${holds ? 'in' : 'not in'} [${on.join(', ')}]`,
      platforms: [...platforms].sort(),
    };
  }
  const value = rule.value as string;
  return {
    type: rule.type,
    value: holds ? slug(value) : `not_${slug(value)}`,
    expression: `${rule.type} ${holds ? '==' : '!='} ${value}`,
  };
}

/**
 * The conditions that hold when `cond` is `holds`. `source` is the test as written, kept for an
 * opaque one.
 */
export function conditionsOf(
  book: Rulebook,
  test: Cond,
  holds: boolean,
  source: string,
): CondFact[] {
  const cond = withoutGuards(book, test);
  if (cond === null) return [];
  switch (cond.op) {
    case 'not':
      return conditionsOf(book, cond.arg, !holds, source.replace(/^!\s*/, ''));
    case 'and':
      // Both hold: each part holds. Not both: unknown which, so it's one opaque test.
      if (holds) return cond.args.flatMap((a) => conditionsOf(book, a, true, sourceOf(a)));
      break;
    case 'or':
      if (!holds) return cond.args.flatMap((a) => conditionsOf(book, a, false, sourceOf(a)));
      break;
    case 'test': {
      const fact = known(book, cond.value, holds);
      if (fact) return [fact];
      break;
    }
    case 'eq':
    case 'ne': {
      // `defaultTargetPlatform == TargetPlatform.android`: the value side names the condition.
      const eq = cond.op === 'eq' ? holds : !holds;
      for (const side of [cond.right, cond.left]) {
        const fact = known(book, side, eq);
        if (fact?.type === 'platform') return [fact];
      }
      break;
    }
    default:
  }
  const simple = /^[\w$.]+(?:\([^()]*\))?$/.test(source);
  return [
    {
      type: 'opaque',
      value: '',
      expression: holds ? source : simple ? `!${source}` : `!(${source})`,
    },
  ];
}

const mentions = (n: Ncm, symbols: ReadonlySet<string>): boolean => {
  const s = symbolOf(n);
  return (
    (s !== undefined && symbols.has(s)) ||
    (n.t === 'invoke' && n.receiver !== undefined && mentions(n.receiver, symbols))
  );
};

/** Whether a test reads one of `symbols` (`value.isEmpty`, `(value ?? '').length`). */
export function condMentions(c: Cond, symbols: ReadonlySet<string>): boolean {
  switch (c.op) {
    case 'not':
      return condMentions(c.arg, symbols);
    case 'and':
    case 'or':
      return c.args.some((a) => condMentions(a, symbols));
    case 'test':
    case 'is':
    case 'is_not':
      return mentions(c.value, symbols);
    default:
      return mentions(c.left, symbols) || mentions(c.right, symbols);
  }
}

/** `cond` without the profile's guards (`mounted`, form validation); null when nothing is left. */
function withoutGuards(book: Rulebook, c: Cond): Cond | null {
  if (book.guards.size === 0) return c;
  switch (c.op) {
    case 'not': {
      const arg = withoutGuards(book, c.arg);
      return arg && { op: 'not', arg };
    }
    case 'and':
    case 'or': {
      const args = c.args.map((a) => withoutGuards(book, a)).filter((a): a is Cond => a !== null);
      return args.length === 0 ? null : args.length === 1 ? (args[0] ?? null) : { op: c.op, args };
    }
    default:
      return condMentions(c, book.guards) ? null : c;
  }
}

const snake = (name: string) => slug(name.replace(/([a-z\d])([A-Z])/g, '$1_$2'));
const memberName = (symbol: string | undefined) =>
  symbol?.slice(symbol.lastIndexOf('.') + 1).replace(/^_+/, '');

/**
 * A store listener's checks are `state` conditions: `state is LoginSuccess` →
 * `login_success`, `next == AuthState.signedIn` → `signed_in`, `!session.signedIn` →
 * `not_signed_in`, written as in the code. A check that names nothing stays opaque.
 */
export function stateConditionsOf(book: Rulebook, test: Cond, holds: boolean): CondFact[] {
  const known = conditionsOf(book, test, holds, sourceOf(test));
  if (known.every((f) => f.type !== 'opaque')) return known;
  const cond = withoutGuards(book, test);
  if (cond === null) return [];
  const fact = (name: string | undefined, positive: boolean): CondFact[] =>
    name
      ? [
          {
            type: 'state',
            value: positive ? snake(name) : `not_${snake(name)}`,
            expression: holds ? sourceOf(cond) : sourceOf({ op: 'not', arg: cond }),
          },
        ]
      : known;
  switch (cond.op) {
    case 'not':
      return stateConditionsOf(book, cond.arg, !holds).map((f) => ({
        ...f,
        expression: holds ? sourceOf(cond) : f.expression,
      }));
    case 'and':
      return holds ? cond.args.flatMap((a) => stateConditionsOf(book, a, true)) : known;
    case 'is':
    case 'is_not':
      return fact(memberName(cond.type.replace('#', '.')), (cond.op === 'is') === holds);
    case 'test':
      return fact(memberName(symbolOf(cond.value)), holds);
    case 'eq':
    case 'ne': {
      const named = [cond.right, cond.left].find(
        (n) => n.t === 'const' || (n.t === 'expr' && n.symbol),
      );
      return fact(memberName(named && symbolOf(named)), (cond.op === 'eq') === holds);
    }
    default:
      return known;
  }
}

/**
 * The id value of each distinct state check, given as `[value, expression]`. A value
 * one expression has is kept (`failed`). Different expressions with one value are different
 * conditions, so each is qualified by the part of its path the others don't share
 * (`_payment.failed` → `payment_failed`, `vm.login.error` → `login_error`), or numbered in
 * expression order when the paths can't tell them apart. Keyed like the input
 * (`JSON.stringify([value, expression])`).
 */
export function stateValues(checks: readonly (readonly [string, string])[]): Map<string, string> {
  const byValue = new Map<string, string[]>();
  for (const [value, expression] of checks)
    byValue.set(value, [...new Set([...(byValue.get(value) ?? []), expression])].sort());
  const out = new Map<string, string>();
  for (const [value, expressions] of byValue) {
    const key = (e: string) => JSON.stringify([value, e]);
    const [only, ...more] = expressions;
    if (only !== undefined && more.length === 0) {
      out.set(key(only), value);
      continue;
    }
    const negated = value.startsWith('not_');
    const name = negated ? value.slice('not_'.length) : value;
    // The receiver path of each check, without a leading `!` and the checked name.
    const paths = expressions.map((e) =>
      e
        .replace(/^!\(?|\)$/g, '')
        .split('.')
        .slice(0, -1),
    );
    let common = 0;
    while (paths.every((p) => p[common] !== undefined && p[common] === paths[0]?.[common]))
      common++;
    const parts = paths.map((p) => snake(p.slice(common).join('_')));
    const distinct = parts.every((p) => p !== '_') && new Set(parts).size === parts.length;
    expressions.forEach((e, i) => {
      const qualified = distinct ? `${parts[i]}_${name}` : `${name}_${i + 1}`;
      out.set(key(e), negated ? `not_${qualified}` : qualified);
    });
  }
  return out;
}

/**
 * Drops the `else` side of earlier type checks in an `else if` chain: under `state is Failure`,
 * `!(state is Success)` says nothing more (each branch records its own test).
 */
export function chainConditions(conds: readonly Cond[]): Cond[] {
  const subject = (c: Cond) =>
    (c.op === 'is' || c.op === 'is_not') && c.value.t === 'expr' ? c.value.source : undefined;
  const positive = new Set(conds.filter((c) => c.op === 'is').map(subject));
  return conds.filter((c) => {
    const negated = c.op === 'is_not' ? c : c.op === 'not' && c.arg.op === 'is' ? c.arg : undefined;
    return negated === undefined || !positive.has(subject(negated));
  });
}

/** A short source for a part of a condition, for opaque parts of `&&` / `||`. */
export function sourceOf(c: Cond): string {
  const v = (n: Ncm): string => {
    if (n.t === 'expr') return n.source;
    if (n.t === 'literal') return typeof n.value === 'string' ? `'${n.value}'` : String(n.value);
    if (n.t === 'invoke') {
      // `pkg#fn`, `pkg#Class.method`: the name alone.
      const name = n.symbol.slice(n.symbol.indexOf('#') + 1);
      const member = name.slice(name.lastIndexOf('.') + 1);
      const args = Object.entries(n.args).map(([k, a]) =>
        /^\d+$/.test(k) ? v(a) : `${k}: ${v(a)}`,
      );
      return `${n.receiver ? `${v(n.receiver)}.` : ''}${member}(${args.join(', ')})`;
    }
    return symbolOf(n)?.replace(/^[^#]*#/, '') ?? '?';
  };
  switch (c.op) {
    case 'not':
      return `!${sourceOf(c.arg)}`;
    case 'and':
      return c.args.map(sourceOf).join(' && ');
    case 'or':
      return c.args.map(sourceOf).join(' || ');
    case 'test':
      return v(c.value);
    case 'is':
    case 'is_not':
      return `${v(c.value)} ${c.op === 'is' ? 'is' : 'is!'} ${c.type.slice(c.type.indexOf('#') + 1)}`;
    default: {
      const ops = { eq: '==', ne: '!=', lt: '<', le: '<=', gt: '>', ge: '>=' } as const;
      return `${v(c.left)} ${ops[c.op]} ${v(c.right)}`;
    }
  }
}
