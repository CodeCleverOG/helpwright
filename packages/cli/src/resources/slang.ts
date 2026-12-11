/**
 * slang's translation files (set A/B) → a `StringTable`.
 *
 * Where the files are and how they read is slang's own configuration (`dart/slang.ts`). Files are JSON or YAML
 * (CSV and ARB inputs are left out with a warning). Keys are the path of member names the code
 * reads (`t.home.addItem` → `home.addItem`): nested keys joined by `.`, each renamed by `key_case`
 * as slang names the getter, with modifiers (`greeting(param=name)`) dropped. Texts are kept with
 * `{name}` placeholders whatever `string_interpolation` they are written in; plural and context
 * maps are one ICU text (`{n, plural, one{…} other{…}}`); a linked text (`@:home.title`) is the
 * text it links to.
 */
import { readFileSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { isMap, isScalar, isSeq, LineCounter, parseDocument, type Node as YamlNode } from 'yaml';
import { Locale } from '@helpwright/core';
import { readDirOrEmpty, relPath } from '../dart/detect.ts';
import type { SlangConfig } from '../dart/slang.ts';
import type { WarningItem } from '../output.ts';
import { invalidResource } from './errors.ts';
import { parseJson, type JsonNode } from './json.ts';
import type { StringTable, Translation } from './strings.ts';

const PLURAL_FORMS = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);
const DART_KEYWORDS = new Set(
  (
    'abstract as assert async await base break case catch class const continue covariant default ' +
    'deferred do dynamic else enum export extends extension external factory false final finally ' +
    'for function get hide if implements import in interface is late library mixin new null of on ' +
    'operator part required rethrow return sealed set show static super switch sync this throw ' +
    'true try type typedef var void when while with yield'
  ).split(' '),
);

/** Reads every translation file under the config's folder. `root` is the app root (for sources). */
export function readSlang(
  config: SlangConfig,
  root: string,
): { table: StringTable; warnings: WarningItem[] } {
  const warnings: WarningItem[] = [];
  /** Raw path (file keys, modifiers dropped) → locale → text, for linked texts. */
  const raw = new Map<string, Map<string, string>>();
  /** Key the code reads → locale → translation, with links still in it. */
  const entries = new Map<string, Map<string, Translation>>();
  const skipped: string[] = [];
  const unread: string[] = [];

  for (const path of filesUnder(config.inputDir)) {
    const name = basename(path);
    if (name.startsWith('_')) continue; // slang's own reports (`_missing_translations.json`)
    if (!name.endsWith(config.pattern)) continue;
    const file = relPath(root, path);
    if (/\.(csv|arb)$/.test(config.pattern)) {
      unread.push(file);
      continue;
    }
    const placed = fileLocale(name.slice(0, -config.pattern.length), path, config);
    if (placed === null) continue;
    const text = readFileSync(path, 'utf8');
    const doc = /\.ya?ml$/.test(config.pattern) ? parseYaml(text, file) : parseJson(text, file);
    if (doc.type !== 'object') throw invalidResource(file, doc.line, 'expected a map of texts');
    const prefix = placed.namespace === null ? [] : [placed.namespace];
    walk(doc, prefix, prefix, placed.locale, file);
  }

  function put(rawPath: string, key: string, locale: string, t: Translation) {
    let r = raw.get(rawPath);
    if (r === undefined) raw.set(rawPath, (r = new Map<string, string>()));
    r.set(locale, t.text);
    let byLocale = entries.get(key);
    if (byLocale === undefined) entries.set(key, (byLocale = new Map<string, Translation>()));
    byLocale.set(locale, t);
  }

  function walk(
    node: JsonNode & { type: 'object' },
    rawPath: string[],
    keyPath: string[],
    locale: string,
    file: string,
  ) {
    for (const e of node.entries) {
      if (e.key.startsWith('@')) continue; // comments and `@@locale`
      const { name, modifiers } = splitModifiers(e.key);
      const r = [...rawPath, name];
      const k = [...keyPath, memberName(name, config.keyCase)];
      if (e.value.type === 'object') {
        const forms = textForms(e.value, modifiers);
        if (forms === null) walk(e.value, r, k, locale, file);
        else put(r.join('.'), k.join('.'), locale, { text: forms, file, line: e.line });
      } else if (e.value.type === 'value' && typeof e.value.value === 'string') {
        const text = placeholders(e.value.value, config.interpolation);
        put(r.join('.'), k.join('.'), locale, { text, file, line: e.line });
      } else skipped.push(`${file}: ${r.join('.')}`);
    }
  }

  /** A plural or context map as one ICU text; null for a map of other texts. */
  function textForms(node: JsonNode & { type: 'object' }, modifiers: Map<string, string>) {
    if (modifiers.has('map')) return null;
    const kind = modifiers.has('context')
      ? 'select'
      : modifiers.has('ordinal')
        ? 'selectordinal'
        : modifiers.has('plural') || modifiers.has('cardinal')
          ? 'plural'
          : null;
    const forms = node.entries.filter((e) => !e.key.startsWith('@'));
    const all = forms.every((e) => e.value.type === 'value' && typeof e.value.value === 'string');
    const plural = forms.length > 0 && forms.every((e) => PLURAL_FORMS.has(e.key));
    if (!all || (kind === null && !plural)) return null;
    const param = modifiers.get('param') || (kind === 'select' ? 'context' : 'n');
    const body = forms
      .map((e) => {
        const value = e.value.type === 'value' ? String(e.value.value) : '';
        return `${e.key}{${placeholders(value, config.interpolation)}}`;
      })
      .join(' ');
    return `{${param}, ${kind ?? 'plural'}, ${body}}`;
  }

  // Linked texts (`@:home.title`) take the linked text in the same locale, else the base one.
  const linked = (text: string, locale: string, depth: number): string =>
    depth > 8
      ? text
      : text.replace(
          /@:(?:\{([\w.]+)\}|([A-Za-z_][\w]*(?:\.[A-Za-z_][\w]*)*))/g,
          (m: string, a?: string, b?: string) => {
            const target = raw.get(a ?? b ?? '');
            const t = target?.get(locale) ?? target?.get(config.baseLocale);
            return t === undefined ? m : linked(t, locale, depth + 1);
          },
        );
  for (const byLocale of entries.values()) {
    for (const [locale, t] of byLocale) {
      if (t.text.includes('@:')) byLocale.set(locale, { ...t, text: linked(t.text, locale, 0) });
    }
  }

  if (skipped.length > 0) {
    warnings.push({
      code: 'translation_not_text',
      message: `${skipped.length} slang value${skipped.length === 1 ? ' is' : 's are'} not text and ${skipped.length === 1 ? 'was' : 'were'} left out (${skipped.slice(0, 3).join(', ')}${skipped.length > 3 ? ', …' : ''}).`,
    });
  }
  if (unread.length > 0) {
    warnings.push({
      code: 'translation_format_not_read',
      message: `slang's ${unread.length} ${config.pattern} file${unread.length === 1 ? '' : 's'} (${unread[0] ?? ''}…) are not read: Helpwright reads slang's JSON and YAML files. Texts the code reads are still taken from the generated code, in the base locale only.`,
    });
  }
  return {
    table: { extractor: 'resources:slang', template: config.baseLocale, entries },
    warnings,
  };
}

/** Every file under `dir`, sorted, skipping hidden and build folders. */
function filesUnder(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of readDirOrEmpty(d)) {
      if (e.name.startsWith('.') || e.name === 'build') continue;
      if (e.isDirectory()) walk(join(d, e.name));
      else if (e.isFile()) out.push(join(d, e.name));
    }
  };
  walk(dir);
  return out.sort();
}

/**
 * A file's locale and namespace from its name (without the pattern): `de`, `zh-Hant-TW`,
 * `strings_de`, a namespace in a locale's folder (`de/settings`), or no locale at all (the base
 * locale: `strings`). Null for a name in no locale that isn't a translation file of the base.
 */
export function fileLocale(
  stem: string,
  path: string,
  config: Pick<SlangConfig, 'baseLocale' | 'namespaces' | 'inputDir'>,
): { locale: string; namespace: string | null } | null {
  const isLocale = (s: string) => Locale.safeParse(s).success;
  if (isLocale(stem)) return { locale: stem, namespace: null };
  const cut = stem.indexOf('_');
  const namespace = cut < 0 ? stem : stem.slice(0, cut);
  const rest = cut < 0 ? '' : stem.slice(cut + 1);
  const folder = basename(dirname(path));
  const inFolder =
    relative(config.inputDir, dirname(path)).split(sep)[0] !== '' && isLocale(folder)
      ? folder
      : null;
  const locale = rest !== '' && isLocale(rest) ? rest : (inFolder ?? config.baseLocale);
  if (rest !== '' && !isLocale(rest)) return null;
  return { locale, namespace: config.namespaces ? namespace : null };
}

/** `greeting(param=name, rich)` → `greeting` and its modifiers (`param` → `name`, `rich` → ``). */
export function splitModifiers(key: string): { name: string; modifiers: Map<string, string> } {
  const m = /^(.*?)\((.*)\)$/.exec(key);
  if (m === null) return { name: key, modifiers: new Map() };
  const modifiers = new Map<string, string>();
  for (const part of (m[2] ?? '').split(',')) {
    const [k, v] = part.split('=').map((s) => s.trim());
    if (k) modifiers.set(k, v ?? '');
  }
  return { name: m[1] ?? key, modifiers };
}

/** The getter name slang gives a key: renamed by `key_case`, a Dart keyword prefixed with `k`. */
export function memberName(key: string, keyCase: SlangConfig['keyCase']): string {
  let name = key;
  if (keyCase !== null) {
    const words = key
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .split(/[\s_-]+/)
      .filter((w) => w !== '')
      .map((w) => w.toLowerCase());
    const cap = (w: string) => (w[0] ?? '').toUpperCase() + w.slice(1);
    name =
      keyCase === 'snake'
        ? words.join('_')
        : keyCase === 'pascal'
          ? words.map(cap).join('')
          : words.map((w, i) => (i === 0 ? w : cap(w))).join('');
  }
  return DART_KEYWORDS.has(name) ? `k${name[0]?.toUpperCase() ?? ''}${name.slice(1)}` : name;
}

/** A text with its placeholders as `{name}`, from slang's `dart`, `braces` or `double_braces`. */
export function placeholders(text: string, style: SlangConfig['interpolation']): string {
  if (style === 'braces') return text;
  if (style === 'double_braces') return text.replace(/\{\{\s*([A-Za-z_]\w*)\s*\}\}/g, '{$1}');
  return text.replace(/\$\{([A-Za-z_]\w*)\}|\$([A-Za-z_]\w*)/g, (_, a, b) => `{${a ?? b}}`);
}

/** A YAML translation file as the line-keeping tree the JSON reader gives. */
function parseYaml(text: string, file: string): JsonNode {
  const lc = new LineCounter();
  const doc = parseDocument(text, { lineCounter: lc });
  const first = doc.errors[0];
  if (first)
    throw invalidResource(file, lc.linePos(first.pos[0]).line, `invalid YAML: ${first.message}`);
  const lineOf = (n: YamlNode | null | undefined) => (n?.range ? lc.linePos(n.range[0]).line : 1);
  const convert = (n: unknown): JsonNode => {
    if (isMap(n)) {
      return {
        type: 'object',
        line: lineOf(n),
        entries: n.items.map((p) => ({
          key: String(isScalar(p.key) ? p.key.value : p.key),
          line: lineOf(p.key as YamlNode),
          value: convert(p.value),
        })),
      };
    }
    if (isSeq(n)) return { type: 'array', line: lineOf(n), items: n.items.map(convert) };
    if (isScalar(n)) {
      const v = n.value;
      const value =
        typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? v : null;
      return { type: 'value', line: lineOf(n), value };
    }
    return { type: 'value', line: 1, value: null };
  };
  return convert(doc.contents);
}
