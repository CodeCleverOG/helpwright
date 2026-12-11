/**
 * Resource parsers: the facts an app declares in files that aren't code.
 *
 * Read here, by fixed location: gen-l10n `.arb` files (via `l10n.yaml`), `Info.plist` and
 * entitlements of the iOS and macOS Runner targets, and the Android app manifest. Tables whose
 * location is code are passed in: GetX `Translations` (read through the helper, `getx.ts`) and
 * easy_localization folders (from `EasyLocalization(path:)`, found by the engine).
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { FlutterApp } from '../dart/detect.ts';
import { readGenL10nConfig } from '../dart/l10n.ts';
import { readSlangConfig } from '../dart/slang.ts';
import type { WarningItem } from '../output.ts';
import { readAndroidManifest } from './android.ts';
import { readEntitlements, readInfoPlist } from './apple.ts';
import { deepLinkFacts, type LinkAt } from './links.ts';
import { readSlang } from './slang.ts';
import {
  mergeStrings,
  readArb,
  tableStrings,
  type Fact,
  type StringFact,
  type StringTable,
} from './strings.ts';

export interface AppResources {
  /** Translations and platform texts (permission prompts), one node per id, sorted. */
  strings: StringFact[];
  /** Locales of the translation tables, sorted. Empty when the app has none. */
  locales: string[];
  permissions: Fact<'permission'>[];
  deepLinks: Fact<'deep_link'>[];
  warnings: WarningItem[];
}

const APPLE_TARGETS = [
  ['ios', 'ios/Runner'],
  ['macos', 'macos/Runner'],
] as const;
const ANDROID_MANIFEST = 'android/app/src/main/AndroidManifest.xml';

/** Reads every resource of `app`. `tables` are the code-located tables (GetX, easy_localization). */
export function readAppResources(
  app: FlutterApp,
  defaultLocale: string,
  tables: readonly StringTable[] = [],
): AppResources {
  const warnings: WarningItem[] = [];
  const allTables = [...tables];
  const l10n = readGenL10nConfig(app);
  if (l10n !== null) {
    const arb = readArb(l10n, app.dir);
    allTables.push(arb.table);
    warnings.push(...arb.warnings);
  }
  const slang = readSlangConfig(app);
  if (slang !== null) {
    const files = readSlang(slang, app.dir);
    allTables.push(files.table);
    warnings.push(...files.warnings);
  }

  const strings: StringFact[] = allTables.flatMap(tableStrings);
  const permissions: Fact<'permission'>[] = [];
  const links: LinkAt[] = [];
  for (const [platform, dir] of APPLE_TARGETS) {
    const plist = `${dir}/Info.plist`;
    if (existsSync(join(app.dir, plist))) {
      const facts = readInfoPlist(join(app.dir, plist), plist, platform, defaultLocale);
      permissions.push(...facts.permissions);
      strings.push(...facts.strings);
      links.push(...facts.links);
    }
    const entitlements = existsSync(join(app.dir, dir))
      ? readdirSync(join(app.dir, dir))
          .filter((f) => f.endsWith('.entitlements'))
          .sort()
      : [];
    for (const name of entitlements) {
      links.push(...readEntitlements(join(app.dir, dir, name), `${dir}/${name}`));
    }
  }
  if (existsSync(join(app.dir, ANDROID_MANIFEST))) {
    const facts = readAndroidManifest(join(app.dir, ANDROID_MANIFEST), ANDROID_MANIFEST);
    permissions.push(...facts.permissions);
    links.push(...facts.links);
  }

  const merged = mergeStrings(strings);
  warnings.push(...merged.warnings);
  const locales = new Set(
    allTables.flatMap((t) => [...t.entries.values()].flatMap((byLocale) => [...byLocale.keys()])),
  );
  return {
    strings: merged.strings,
    locales: [...locales].sort(),
    permissions: permissions.sort((a, b) => (a.id < b.id ? -1 : 1)),
    deepLinks: deepLinkFacts(links),
    warnings,
  };
}
