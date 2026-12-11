/**
 * Visible text → `string` nodes. A text value is one of:
 * - a string literal: `string.lit.<slug>`, in the default locale, sourced where it is written;
 * - a constant (`Labels.save`): its value, sourced where the constant is declared;
 * - a template (`'Hello, $name'`): `Hello, {name}` with `params`;
 * - the app's getter whose value is constant text (`strings.login` → `'Login'`): that text;
 * - an l10n key, recognized by a profile `strings` rule (`'cart'.tr`, `tr('k')`) or as an
 *   accessor of the generated localizations class (`l10n.signIn`): `string.<key>`, whose
 *   translations come from the resource parsers;
 * - anything else is a runtime value: no static text (`null`).
 */
import type { Ncm } from '@helpwright/core';
import { literalStringId, stringKeyId } from '../artifacts/ids.ts';
import { hash8 } from '../artifacts/hash.ts';
import { matchRules, type Types } from '../profiles/match.ts';
import { readFirst } from '../profiles/path.ts';
import { pathsOf, type Rulebook } from '../profiles/rulebook.ts';
import { literalString, type StringFact } from '../resources/strings.ts';

export interface TextEnv {
  book: Rulebook;
  types: Types;
  defaultLocale: string;
  /** Strings from the resource files (translations), by id. */
  table: ReadonlyMap<string, StringFact>;
  /** The declaration around a line (`HomeScreen.build`), for a fact's source. */
  symbolAt(file: string, line: number): string | undefined;
  /** Collects the string nodes the artifacts uses. */
  use(fact: StringFact): void;
  /** Reports an l10n key the code shows that no translation file has. */
  missing?(key: string, at: { file: string; line: number }): void;
  /**
   * The l10n key a member read stands for, when it is one: a member of the class gen-l10n
   * generates (`AppLocalizations.signIn` → `signIn`), or a member below a translations class
   * (`t.home.addItem` → `home.addItem`), when the translation files have that key.
   */
  accessorKey(symbol: string): string | undefined;
  /** Constant text values of the app's getters, by declaration handle (read by the engine). */
  getters?: ReadonlyMap<string, Ncm>;
  /**
   * The app's methods that return a text built from their parameters (`greet(name) => 'Hi $name'`,
   * a plural), by declaration handle: the returned value and the parameters (read by the engine).
   */
  methods?: ReadonlyMap<string, TextMethod>;
  /** The app's own translation calls: function symbol → the path of its key. */
  wrappers?: ReadonlyMap<string, string>;
}

export interface TextMethod {
  body: Ncm;
  params: readonly { name: string; index?: number | undefined }[];
}

/**
 * A value with the app's text getters and methods read through: `strings.login` → `'Login'`,
 * `Labels.welcome(user)` → `'Welcome back, ${name}'` (an argument known before the app runs is
 * put in its place: `saved(item: 'Milk')` → `'Saved Milk'`).
 */
export function resolveText(env: TextEnv, node: Ncm): Ncm {
  if (node.t === 'expr') return (node.decl && env.getters?.get(node.decl)) || node;
  const method = node.t === 'invoke' && node.decl ? env.methods?.get(node.decl) : undefined;
  if (node.t !== 'invoke' || method === undefined) return node;
  const argOf = (name: string) => {
    const p = method.params.find((q) => q.name === name);
    return node.args[name] ?? (p?.index === undefined ? undefined : node.args[String(p.index)]);
  };
  const put = (n: Ncm): Ncm => {
    if (n.t === 'expr' && n.param) {
      const arg = argOf(n.param);
      const known = arg && knownText(env, resolveText(env, arg));
      return known === undefined ? n : { t: 'literal', value: known };
    }
    if (n.t === 'template') return { ...n, parts: n.parts.map(put) };
    if (n.t === 'invoke')
      return {
        ...n,
        args: Object.fromEntries(Object.entries(n.args).map(([k, v]) => [k, put(v)])),
      };
    return n;
  };
  return put(method.body);
}

/** CLDR's plural forms: a call choosing among them by a count shows one text (`Intl.plural`). */
const PLURAL_FORMS = ['zero', 'one', 'two', 'few', 'many', 'other'];

/**
 * A call that picks a text by a count among CLDR plural forms passed by name (`Intl.plural(n,
 * one: …, other: …)`, slang's plural resolver): the forms as one ICU text,
 * `{n, plural, one{{n} item} other{{n} items}}`. Undefined when it isn't one, or a form isn't text.
 */
export function pluralText(env: TextEnv, node: Ncm): string | undefined {
  if (node.t !== 'invoke' || node.args['other'] === undefined) return undefined;
  const forms = PLURAL_FORMS.filter((f) => node.args[f] !== undefined);
  if (forms.length < 2) return undefined;
  const count = node.args['0'];
  const name = count?.t === 'expr' ? (count.param ?? paramName(count.source)) : 'count';
  const texts = forms.map((f) => {
    const form = node.args[f];
    return form && shownText(env, form);
  });
  if (texts.some((t) => t === undefined)) return undefined;
  return `{${name}, plural, ${forms.map((f, i) => `${f}{${texts[i] ?? ''}}`).join(' ')}}`;
}

/** The last identifier in an expression's source: `user.name` → `name`. */
function paramName(source: string): string {
  const names = source.match(/[A-Za-z_$][\w$]*/g);
  return names?.at(-1) ?? 'value';
}

function at(env: TextEnv, span: { file: string; line: number }, extractor: string) {
  const symbol = env.symbolAt(span.file, span.line);
  return { file: span.file, line: span.line, extractor, ...(symbol ? { symbol } : {}) };
}

/**
 * While the engine runs, a literal's id carries its text after a NUL (`string.lit.save\0Save`),
 * so texts that slug alike (`Save`, `SAVE`, `Save!`) stay apart until `finalStringIds` names them.
 */
const TEXT_MARK = '\u0000';

/** A literal text written at `span`: its string node. */
function literal(env: TextEnv, text: string, span: { file: string; line: number }): string {
  const fact = literalString(text, env.defaultLocale, at(env, span, 'dart/text:literal'));
  if (fact.source.symbol === undefined) delete fact.source.symbol;
  fact.id = `${fact.id}${TEXT_MARK}${text}`;
  env.use(fact);
  return fact.id;
}

/**
 * The final ids of the literal texts: `string.lit.<slug>`, unless different texts share
 * that slug (`DESTINATION`, `Destination`); then each of them gets its text's hash
 * (`string.lit.destination-1f2e3d4c`), so the id depends only on content and no text is lost.
 * The same text from several places (code, `Info.plist`) is one node: the first source, every
 * locale (the first source's text wins; same text, same params). Returns the nodes, the old
 * id → final id map and any id two different texts still share (must stay empty).
 */
export function finalStringIds(
  strings: readonly StringFact[],
  defaultLocale: string,
): { strings: StringFact[]; ids: Map<string, string>; collisions: string[] } {
  const textOf = (s: StringFact) => s.values[defaultLocale] ?? Object.values(s.values)[0] ?? '';
  const base = (id: string) => id.split(TEXT_MARK)[0] as string;
  const texts = new Map<string, Set<string>>();
  for (const s of strings) {
    if (s.key !== null) continue;
    const set = texts.get(base(s.id)) ?? new Set();
    set.add(textOf(s));
    texts.set(base(s.id), set);
  }
  const ids = new Map<string, string>();
  const byId = new Map<string, StringFact>();
  const collisions: string[] = [];
  for (const s of strings) {
    const b = base(s.id);
    const id = s.key === null && (texts.get(b)?.size ?? 0) > 1 ? `${b}-${hash8(textOf(s))}` : b;
    ids.set(s.id, id);
    const seen = byId.get(id);
    if (seen === undefined) {
      byId.set(id, { ...s, id });
      continue;
    }
    // Only a hash clash could get here with another text; the check says so rather than lose one.
    if (seen.key !== s.key || textOf(seen) !== textOf(s)) collisions.push(id);
    const [first, second] = beforeSource(s.source, seen.source) ? [s, seen] : [seen, s];
    byId.set(id, {
      ...first,
      id,
      values: { ...second.values, ...first.values },
    });
  }
  return {
    strings: [...byId.values()].map((s) => ({
      ...s,
      values: orderValues(s.values, defaultLocale),
    })),
    ids,
    collisions,
  };
}

/** The default locale first, then the others sorted, so a rescan doesn't reorder translations. */
export function orderValues(values: Record<string, string>, first: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (Object.hasOwn(values, first)) out[first] = values[first] ?? '';
  for (const locale of Object.keys(values).sort()) {
    if (locale !== first) out[locale] = values[locale] ?? '';
  }
  return out;
}

function beforeSource(a: { file: string; line: number }, b: { file: string; line: number }) {
  return a.file < b.file || (a.file === b.file && a.line < b.line);
}

/** The l10n key a value stands for, when a strings rule or the accessors say so. */
export function keyOf(env: TextEnv, node: Ncm): string | undefined {
  if (node.t === 'invoke') {
    const wrapper = env.wrappers?.get(node.symbol);
    const own = wrapper && readFirst(node, [wrapper], env)[0]?.node;
    const ownKey = own && constText(own);
    if (ownKey !== undefined) return ownKey;
    for (const rule of matchRules(env.book, node, env.types, 'strings')) {
      const key = readFirst(node, pathsOf(rule, 'key'), env)[0]?.node;
      const text = key && constText(key);
      if (text !== undefined) return text;
    }
  }
  if ((node.t === 'invoke' || node.t === 'expr') && node.symbol)
    return env.accessorKey(node.symbol);
  return undefined;
}

/**
 * A known value changed into the text shown (`title.toUpperCase()`, `percent.toInt()` on a known
 * number), by the profile's `text_changes`. Undefined when the value isn't known.
 */
function changedText(env: TextEnv, node: Ncm): string | undefined {
  const change = node.t === 'invoke' ? env.book.textChanges.get(node.symbol) : undefined;
  if (!change || node.t !== 'invoke' || !node.receiver) return undefined;
  const inner = resolveText(env, node.receiver);
  if (change === 'int') {
    const n = inner.t === 'const' ? inner.value : inner;
    return n.t === 'literal' && typeof n.value === 'number' && Number.isFinite(n.value)
      ? String(Math.trunc(n.value))
      : undefined;
  }
  const text = constText(inner);
  if (text === undefined) return undefined;
  return change === 'upper'
    ? text.toUpperCase()
    : change === 'lower'
      ? text.toLowerCase()
      : text.trim();
}

/**
 * The whole text a value shows, when every part of it is known before the app runs: a literal or
 * constant, a known value changed (`'${25.0.toInt()}%'` → `25%`), or a template of those.
 */
export function knownText(env: TextEnv, node: Ncm): string | undefined {
  const known = (n: Ncm) => constText(n) ?? changedText(env, n);
  if (node.t !== 'template') return known(node);
  const parts = node.parts.map(known);
  return parts.every((p) => p !== undefined) ? parts.join('') : undefined;
}

/** A string known before the app runs: a literal, or a constant holding one. */
export function constText(node: Ncm): string | undefined {
  if (node.t === 'literal') return typeof node.value === 'string' ? node.value : undefined;
  if (node.t === 'const') return constText(node.value);
  return undefined;
}

/**
 * The string node id of a text value, or null when it is only known at runtime. `fallback` is
 * where the value was read, for a literal that carries no position of its own.
 */
export function textId(
  env: TextEnv,
  node: Ncm | undefined,
  fallback: { file: string; line: number },
): string | null {
  if (node === undefined) return null;
  // A translation key first: the text a getter or method returns is only its base locale's.
  const key = keyOf(env, node) ?? keyOf(env, (node = resolveText(env, node)));
  if (key !== undefined) {
    const id = stringKeyId(key);
    const fact = env.table.get(id);
    if (fact) env.use(fact);
    // A key with no translation anywhere: no known text, a gap.
    else env.missing?.(key, ('span' in node && node.span) || fallback);
    return fact ? id : null;
  }
  const text = shownText(env, node);
  if (text === undefined) return null;
  // A changed text and a template have no position of their own: the value's, else the read's.
  const inner = node.t === 'invoke' && node.receiver ? resolveText(env, node.receiver) : node;
  const span = ('span' in inner && inner.span) || ('span' in node && node.span) || fallback;
  return literal(env, text, span);
}

/**
 * The text a value shows, when it isn't an l10n key: a literal or constant, a known text changed
 * (`title.toUpperCase()`), or a template with its runtime parts as `{name}` (`Hello, {name}`).
 * Undefined for a runtime value or an empty text. Reads nothing into the artifacts.
 */
export function shownText(env: TextEnv, node: Ncm): string | undefined {
  node = resolveText(env, node);
  if (node.t === 'invoke' && env.book.textChanges.has(node.symbol) && node.receiver)
    return changedText(env, node) || undefined;
  switch (node.t) {
    case 'literal':
      return typeof node.value === 'string' && node.value !== '' ? node.value : undefined;
    case 'const':
      return constText(node.value) || undefined;
    case 'template': {
      let text = '';
      for (const raw of node.parts) {
        const part = resolveText(env, raw);
        const fixed = constText(part) ?? changedText(env, part) ?? innerText(env, part);
        text += fixed ?? `{${paramName(part.t === 'expr' ? part.source : 'value')}}`;
      }
      return text;
    }
    case 'invoke':
      return pluralText(env, node);
    default:
      return undefined;
  }
}

/** A part of a template that is itself a whole known text (a getter's template, a plural). */
function innerText(env: TextEnv, part: Ncm): string | undefined {
  return part.t === 'template' || part.t === 'invoke' ? shownText(env, part) : undefined;
}

export { literalStringId };
