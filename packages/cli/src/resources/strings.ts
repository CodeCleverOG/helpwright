/**
 * Translation tables → artifact `string` nodes. A table maps key → locale → text, as
 * gen-l10n `.arb` files, easy_localization JSON or GetX `Translations` hold it. Texts are kept as
 * written (ICU included) and their placeholders are listed in `params`.
 *
 * Nodes come without `hash` (decided in), so the parsers' output is `Omit<StringNode, 'hash'>`.
 */
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { Locale, type ArtifactNode } from '@helpwright/core';
import { readDirOrEmpty, relPath } from '../dart/detect.ts';
import type { GenL10nConfig } from '../dart/l10n.ts';
import type { WarningItem } from '../output.ts';
import { literalStringId, stringKeyId } from '../artifacts/ids.ts';
import { invalidResource } from './errors.ts';
import { parseJson, type JsonNode } from './json.ts';
import { messageParams } from './messages.ts';

/** A artifact node as a parser produces it: everything but `hash`. */
/** A artifact node before hashing; for several kinds, a union with one member per kind. */
export type Fact<K extends ArtifactNode['kind']> = K extends ArtifactNode['kind']
  ? Omit<Extract<ArtifactNode, { kind: K }>, 'hash'>
  : never;
export type StringFact = Fact<'string'>;

/** Where one translation is written. `file` is relative to the app root. */
export interface Translation {
  text: string;
  file: string;
  line: number;
}

export interface StringTable {
  /** `resources:arb`, `resources:easy_localization`, `resources:getx`. */
  extractor: string;
  /** The locale whose file is a key's source: the template or fallback language. */
  template: string;
  /** key → locale → translation. */
  entries: Map<string, Map<string, Translation>>;
}

function bySource(a: { file: string; line: number }, b: { file: string; line: number }): number {
  return a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line;
}

/** Template locale first, then the others sorted: `{ en, ar, de }`. */
function orderedValues(values: Map<string, string>, first: string): Record<string, string> {
  const locales = [...values.keys()].sort();
  const out: Record<string, string> = {};
  if (values.has(first)) out[first] = values.get(first) ?? '';
  for (const l of locales) if (l !== first) out[l] = values.get(l) ?? '';
  return out;
}

/** One node per key. Its source is the template's line, else the first place it's written. */
export function tableStrings(table: StringTable): StringFact[] {
  const nodes: StringFact[] = [];
  for (const [key, byLocale] of [...table.entries].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const at = byLocale.get(table.template) ?? [...byLocale.values()].sort(bySource)[0];
    if (at === undefined) continue;
    const params = messageParams(at.text);
    const values = new Map([...byLocale].map(([l, t]) => [l, t.text]));
    nodes.push({
      id: stringKeyId(key),
      kind: 'string',
      source: { file: at.file, line: at.line, extractor: table.extractor, confidence: 'exact' },
      key,
      values: orderedValues(values, table.template),
      ...(params.length > 0 ? { params } : {}),
    });
  }
  return nodes;
}

/** A text written in code or a platform file (`Info.plist`), in the app's default locale. */
export function literalString(
  text: string,
  locale: string,
  at: { file: string; line: number; extractor: string },
): StringFact {
  const params = messageParams(text);
  return {
    id: literalStringId(text),
    kind: 'string',
    source: { ...at, confidence: 'exact' },
    key: null,
    values: { [locale]: text },
    ...(params.length > 0 ? { params } : {}),
  };
}

/**
 * Merges strings from every source into one node per id. The same key (or the same literal
 * text) from two places is one node: its first source (by file, then line), every locale's text
 * (the first source's text wins) and every param. Two different keys that end up with the same
 * id (`a b` and `a_b`) can't both be kept: the first is, and a warning names the other.
 */
export function mergeStrings(all: StringFact[]): {
  strings: StringFact[];
  warnings: WarningItem[];
} {
  const warnings: WarningItem[] = [];
  const byId = new Map<string, StringFact>();
  for (const s of [...all].sort((a, b) => bySource(a.source, b.source))) {
    const seen = byId.get(s.id);
    if (seen === undefined) {
      byId.set(s.id, { ...s, values: { ...s.values } });
      continue;
    }
    if (seen.key !== s.key) {
      warnings.push({
        code: 'string_id_clash',
        message: `The translation keys "${seen.key ?? '(text)'}" (${seen.source.file}:${seen.source.line}) and "${s.key ?? '(text)'}" (${s.source.file}:${s.source.line}) both become ${s.id}, so the second is left out.`,
        fix: 'Rename one of the keys.',
      });
      continue;
    }
    for (const [locale, text] of Object.entries(s.values)) seen.values[locale] ??= text;
    const params = [...new Set([...(seen.params ?? []), ...(s.params ?? [])])].sort();
    if (params.length > 0) seen.params = params;
  }
  const strings = [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  return { strings, warnings };
}

/**
 * The locale a table's sources come from when the files don't say (easy_localization, GetX):
 * the app's default locale, else the first of the same language (`en` → `en_US`), else the
 * first locale.
 */
export function templateLocale(locales: readonly string[], defaultLocale: string): string {
  const sorted = [...locales].sort();
  const lang = (l: string) => l.split(/[_-]/)[0];
  return (
    sorted.find((l) => l === defaultLocale) ??
    sorted.find((l) => lang(l) === lang(defaultLocale)) ??
    sorted[0] ??
    defaultLocale
  );
}

function readJsonFile(file: string, root: string): JsonNode {
  return parseJson(readFileSync(file, 'utf8'), relPath(root, file));
}

// ── gen-l10n (.arb) ──────────────────────────────────────────────────────────────────────────

/**
 * The locale of an `.arb` file: its `@@locale`, else the end of its name, as gen-l10n reads it
 * (`app_en_US.arb` → `en_US`, `my_app_fr.arb` → `fr`): the first `_` followed by a two-letter
 * language code and a valid locale. (gen-l10n checks the code against its ISO 639 list; the
 * rare three-letter codes need `@@locale`.)
 */
function arbLocale(name: string, doc: JsonNode): string | null {
  if (doc.type === 'object') {
    const tag = doc.entries.findLast((e) => e.key === '@@locale')?.value;
    if (tag?.type === 'value' && typeof tag.value === 'string') return tag.value;
  }
  const parts = basename(name, '.arb').split('_');
  for (let i = 1; i < parts.length; i++) {
    const candidate = parts.slice(i).join('_');
    if (/^[a-z]{2}$/.test(parts[i] ?? '') && Locale.safeParse(candidate).success) return candidate;
  }
  return null;
}

/**
 * Reads gen-l10n's `.arb` files. Messages are the template's keys (gen-l10n generates nothing
 * for keys only in a translation); a translation missing a key leaves that locale out.
 * `root` is the folder sources are relative to (the app root).
 */
export function readArb(
  config: GenL10nConfig,
  root: string,
): { table: StringTable; warnings: WarningItem[] } {
  const warnings: WarningItem[] = [];
  const templatePath = join(config.arbDir, config.templateFile);
  const files = readDirOrEmpty(config.arbDir)
    .filter((e) => e.isFile() && e.name.endsWith('.arb'))
    .map((e) => e.name)
    .sort();
  if (!files.includes(config.templateFile)) {
    throw invalidResource(relPath(root, templatePath), 1, 'the template .arb file is missing');
  }
  const entries = new Map<string, Map<string, Translation>>();
  const fileOf = new Map<string, string>();
  let template = '';
  // The template first, so its keys decide which messages exist.
  for (const name of [config.templateFile, ...files.filter((f) => f !== config.templateFile)]) {
    const path = join(config.arbDir, name);
    const file = relPath(root, path);
    const doc = readJsonFile(path, root);
    if (doc.type !== 'object')
      throw invalidResource(file, doc.line, 'an .arb file is a JSON object');
    const locale = arbLocale(name, doc);
    if (locale === null) {
      warnings.push({
        code: 'arb_without_locale',
        message: `${file} has no locale (no "@@locale" and none at the end of its name), so it was skipped.`,
        fix: 'Add "@@locale" to it, or name it like app_<locale>.arb.',
      });
      continue;
    }
    if (fileOf.has(locale)) {
      warnings.push({
        code: 'arb_duplicate_locale',
        message: `${file} and ${fileOf.get(locale) ?? ''} are both for "${locale}"; ${file} was skipped.`,
        fix: 'Keep one .arb file per locale.',
      });
      continue;
    }
    fileOf.set(locale, file);
    const isTemplate = name === config.templateFile;
    if (isTemplate) template = locale;
    for (const e of doc.entries) {
      if (e.key.startsWith('@')) continue;
      if (e.value.type !== 'value' || typeof e.value.value !== 'string') {
        throw invalidResource(file, e.line, `the message "${e.key}" is not a string`);
      }
      if (!isTemplate && !entries.has(e.key)) continue;
      let byLocale = entries.get(e.key);
      if (byLocale === undefined) entries.set(e.key, (byLocale = new Map<string, Translation>()));
      byLocale.set(locale, { text: e.value.value, file, line: e.line });
    }
  }
  return { table: { extractor: 'resources:arb', template, entries }, warnings };
}

// ── easy_localization (JSON) ─────────────────────────────────────────────────────────────────

/**
 * Reads easy_localization's JSON files in `dir` (`en.json`, `en-US.json`): nested keys become
 * dotted keys (`{"home": {"title": …}}` → `home.title`), the way `tr('home.title')` finds them.
 * Plural and gender forms are nested keys too (`items.one`, `items.other`). Values that aren't
 * strings are left out with a warning. The folder comes from code (`EasyLocalization(path:)`),
 * which the engine reads.
 */
export function readEasyLocalization(
  dir: string,
  root: string,
  defaultLocale: string,
): { table: StringTable; warnings: WarningItem[] } {
  const warnings: WarningItem[] = [];
  const entries = new Map<string, Map<string, Translation>>();
  const locales: string[] = [];
  const files = readDirOrEmpty(dir)
    .filter((e) => e.isFile() && e.name.endsWith('.json'))
    .map((e) => e.name)
    .sort();
  for (const name of files) {
    const locale = basename(name, '.json');
    if (!Locale.safeParse(locale).success) continue; // not a translation file
    locales.push(locale);
    const path = join(dir, name);
    const file = relPath(root, path);
    const doc = readJsonFile(path, root);
    if (doc.type !== 'object') throw invalidResource(file, doc.line, 'expected a JSON object');
    const skipped: string[] = [];
    const walk = (node: JsonNode & { type: 'object' }, prefix: string) => {
      for (const e of node.entries) {
        const key = prefix + e.key;
        if (e.value.type === 'object') walk(e.value, `${key}.`);
        else if (e.value.type === 'value' && typeof e.value.value === 'string') {
          let byLocale = entries.get(key);
          if (byLocale === undefined) entries.set(key, (byLocale = new Map<string, Translation>()));
          byLocale.set(locale, { text: e.value.value, file, line: e.line });
        } else skipped.push(key);
      }
    };
    walk(doc, '');
    if (skipped.length > 0) {
      warnings.push({
        code: 'translation_not_text',
        message: `${file}: ${skipped.length} value${skipped.length === 1 ? ' is' : 's are'} not text and ${skipped.length === 1 ? 'was' : 'were'} left out (${skipped.slice(0, 3).join(', ')}${skipped.length > 3 ? ', …' : ''}).`,
      });
    }
  }
  const template = templateLocale(locales, defaultLocale);
  return { table: { extractor: 'resources:easy_localization', template, entries }, warnings };
}
