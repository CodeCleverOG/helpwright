/** Runs the extraction engine on a fixture app with the live helper (needs Flutter and the built helper). */
import { join } from 'node:path';
import type { HelpwrightConfig } from '@helpwright/core';
import { loadApp } from '../src/dart/detect.ts';
import { findHelper, openAnalysis } from '../src/dart/helper.ts';
import { dartSdkPath, findFlutterSdk } from '../src/dart/toolchain.ts';
import { extract, type Extraction } from '../src/engine/extract.ts';
import { helperQuery } from '../src/engine/query.ts';
import { appFacts } from '../src/project-commands.ts';
import { builtinProfiles } from '../src/profiles/builtin.ts';
import { loadRulebook } from '../src/profiles/rulebook.ts';
import { readGetxTranslations } from '../src/resources/getx.ts';
import { readAppResources } from '../src/resources/index.ts';
import { readEasyLocalization, tableStrings } from '../src/resources/strings.ts';
import { readConfig } from '../src/config.ts';
import { fixturesDir } from './profile-fixture.ts';

export async function runEngineOn(
  fixture: string,
  override?: HelpwrightConfig,
  budget?: number,
): Promise<Extraction> {
  const dir = join(fixturesDir, fixture);
  const app = loadApp(fixturesDir, dir);
  if (!app) throw new Error(`${fixture} is not an app`);
  const config = override ?? readConfig(dir);
  const book = loadRulebook(builtinProfiles(), 'flutter', appFacts(app), config);
  const helper = await openAnalysis(findHelper(process.env, false), {
    env: process.env,
    log: { debug: () => undefined },
    root: dir,
    sdkPath: dartSdkPath(findFlutterSdk(dir, process.env)),
    exclude: config?.exclude?.paths ?? [],
  });
  try {
    const locale = config?.default_locale ?? 'en';
    const tables = [];
    if (app.pubspec.dependencies.includes('get')) {
      const getx = await readGetxTranslations(helper, locale);
      if (getx.table) tables.push(getx.table);
    }
    const resources = readAppResources(app, locale, tables);
    return await extract({
      query: helperQuery(helper),
      book,
      appPackage: app.pubspec.name,
      config,
      strings: resources.strings,
      defaultLocale: locale,
      ...(budget === undefined ? {} : { budget }),
      permissions: resources.permissions,
      deepLinks: resources.deepLinks,
      readFolder: (folder) =>
        tableStrings(readEasyLocalization(join(dir, folder), dir, locale).table),
    });
  } finally {
    await helper.close();
  }
}
