/**
 * GetX translations: a class extending `Translations` whose `keys` getter returns
 * `{'en_US': {'key': 'text'}, …}`. The map is code, so it is read through the analyzer helper:
 * `declarations` finds the classes by their resolved supertype, `constValue` folds `keys`
 * (constants from other files included) and every map entry carries its line.
 */
import type { Ncm } from '@helpwright/core';
import type { Helper } from '../dart/helper.ts';
import type { WarningItem } from '../output.ts';
import { templateLocale, type StringTable, type Translation } from './strings.ts';

const TRANSLATIONS = 'get#Translations';

/** A constant's value, or the node itself. */
function unwrap(n: Ncm): Ncm {
  return n.t === 'const' ? unwrap(n.value) : n;
}

function text(n: Ncm): string | null {
  const v = unwrap(n);
  return v.t === 'literal' && typeof v.value === 'string' ? v.value : null;
}

/** Reads every `Translations` subclass of the app into one table. */
export async function readGetxTranslations(
  helper: Pick<Helper, 'request'>,
  defaultLocale: string,
): Promise<{ table: StringTable | null; warnings: WarningItem[] }> {
  const warnings: WarningItem[] = [];
  const entries = new Map<string, Map<string, Translation>>();
  const locales = new Set<string>();
  const { files } = await helper.request('files', {});
  for (const file of files) {
    const { declarations } = await helper.request('declarations', { file });
    for (const d of declarations) {
      if (d.kind !== 'class' || !d.supertypes.includes(TRANSLATIONS)) continue;
      const where = `${d.span.file}:${d.span.line}`;
      const { value } = await helper.request('constValue', { decl: `${d.decl}.keys` });
      const keys = unwrap(value);
      if (keys.t !== 'map') {
        warnings.push({
          code: 'translations_not_constant',
          message: `The GetX translations of ${d.symbol} (${where}) are built at runtime, so they couldn't be read.`,
          fix: 'Return a map literal from "keys" (constants from other files are fine).',
        });
        continue;
      }
      let skipped = 0;
      for (const byLocale of keys.entries) {
        const locale = text(byLocale.key);
        const messages = unwrap(byLocale.value);
        if (locale === null || messages.t !== 'map') {
          skipped++;
          continue;
        }
        locales.add(locale);
        for (const m of messages.entries) {
          const key = text(m.key);
          const value = text(m.value);
          if (key === null || value === null) {
            skipped++;
            continue;
          }
          let forKey = entries.get(key);
          if (forKey === undefined) entries.set(key, (forKey = new Map<string, Translation>()));
          // A key written twice: the last one wins, as in a Dart map literal.
          forKey.set(locale, { text: value, file: m.span.file, line: m.span.line });
        }
      }
      if (skipped > 0) {
        warnings.push({
          code: 'translations_not_constant',
          message: `${skipped} GetX translation entr${skipped === 1 ? 'y' : 'ies'} of ${d.symbol} (${where}) ${skipped === 1 ? 'is' : 'are'} built at runtime, so ${skipped === 1 ? 'it was' : 'they were'} left out.`,
          fix: 'Use constant keys and texts in "keys".',
        });
      }
    }
  }
  if (locales.size === 0) return { table: null, warnings };
  return {
    table: {
      extractor: 'resources:getx',
      template: templateLocale([...locales], defaultLocale),
      entries,
    },
    warnings,
  };
}
