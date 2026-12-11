/**
 * gen-l10n's configuration (`l10n.yaml`, or `generate: true` with the defaults). Preflight uses
 * it to find the generated file; the ARB reader uses it to find the translations.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { HelpwrightError } from '../output.ts';
import type { FlutterApp } from './detect.ts';

export interface GenL10nConfig {
  /** Absolute folder of the `.arb` files. */
  arbDir: string;
  /** File name of the template `.arb` in `arbDir` (`app_en.arb`). */
  templateFile: string;
  /** Absolute path of the Dart file gen-l10n writes. */
  outputFile: string;
}

/**
 * The app's gen-l10n setup, when it uses gen-l10n: it has an `l10n.yaml`, or `generate: true`
 * with gen-l10n's default template, `lib/l10n/app_en.arb`. A `flutter_localizations` dependency
 * alone doesn't count (easy_localization apps have it too), and neither do other `.arb` files
 * there: flutter_intl (`intl_en.arb`, its code committed in `lib/generated/`) writes them with
 * `generate: true` and no `l10n.yaml`, and `flutter gen-l10n` would fail on them. Returns null
 * otherwise.
 */
export function readGenL10nConfig(app: FlutterApp): GenL10nConfig | null {
  const configFile = join(app.dir, 'l10n.yaml');
  let config: Record<string, unknown> = {};
  if (existsSync(configFile)) {
    let parsed: unknown;
    try {
      parsed = parseYaml(readFileSync(configFile, 'utf8'));
    } catch {
      throw new HelpwrightError(
        'invalid_yaml',
        `${configFile} is not valid YAML.`,
        `Fix the YAML in ${configFile} (flutter gen-l10n reads it too).`,
      );
    }
    if (parsed !== null && typeof parsed === 'object') config = parsed as Record<string, unknown>;
  } else {
    if (!app.pubspec.flutterGenerate || !existsSync(join(app.dir, 'lib', 'l10n', 'app_en.arb')))
      return null;
  }
  const opt = (key: string, fallback: string) =>
    typeof config[key] === 'string' ? config[key] : fallback;
  const arbDir = opt('arb-dir', 'lib/l10n');
  const file = opt('output-localization-file', 'app_localizations.dart');
  const outputFile =
    config['synthetic-package'] === true
      ? join(app.dir, '.dart_tool', 'flutter_gen', 'gen_l10n', file)
      : resolve(app.dir, opt('output-dir', arbDir), file);
  return {
    arbDir: resolve(app.dir, arbDir),
    templateFile: opt('template-arb-file', 'app_en.arb'),
    outputFile,
  };
}
