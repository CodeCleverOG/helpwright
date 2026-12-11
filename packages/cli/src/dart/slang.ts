/**
 * slang's configuration: `slang.yaml`, else the `slang_build_runner` builder's options in
 * `build.yaml` (read even when the builder is disabled: the app then runs `dart run slang`
 * itself), else slang's defaults. The translation reader (`resources/slang.ts`) uses it to find
 * and read the files, preflight and `helpwright prepare` to find the generated code.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseDocument } from 'yaml';
import type { FlutterApp } from './detect.ts';

export interface SlangConfig {
  /** Absolute folder the translation files are under. */
  inputDir: string;
  /** End of every translation file's name (`.i18n.json`, `.json`, `.i18n.yaml`). */
  pattern: string;
  baseLocale: string;
  keyCase: 'camel' | 'pascal' | 'snake' | null;
  interpolation: 'dart' | 'braces' | 'double_braces';
  namespaces: boolean;
  /**
   * Absolute path of the Dart file slang writes for the base locale: `output_directory`, else the
   * input folder when it is in `lib/`, else `lib/gen` (as slang does for Flutter). Null when no
   * folder is configured at all: slang then writes next to whichever file it reads first.
   */
  outputFile: string | null;
  /** The generated file's name (`output_file_name`, `strings.g.dart`); its locales add `_<locale>`. */
  outputName: string;
}

/** The app's slang setup, when it depends on slang; null otherwise. */
export function readSlangConfig(app: FlutterApp): SlangConfig | null {
  const deps = [...app.pubspec.dependencies, ...app.pubspec.devDependencies];
  if (!deps.includes('slang') && !deps.includes('slang_flutter')) return null;
  return slangConfig(app.dir, (name) => readYamlFile(join(app.dir, name)));
}

/** slang's options from `slang.yaml`, else `build.yaml`'s `slang_build_runner` builder, else defaults. */
export function slangConfig(dir: string, read: (name: string) => unknown): SlangConfig {
  const own = read('slang.yaml');
  const options = isRecord(own) ? own : buildRunnerOptions(read('build.yaml'));
  const str = (key: string, fallback: string) =>
    typeof options[key] === 'string' ? options[key] : fallback;
  const keyCase = str('key_case', '');
  const interpolation = str('string_interpolation', 'dart');
  const input = str('input_directory', '');
  const inLib = (p: string) => /^(\.\/)?lib(\/|$)/.test(p);
  const outputDir =
    str('output_directory', '') || (input === '' ? null : inLib(input) ? input : 'lib/gen');
  return {
    inputDir: resolve(dir, str('input_directory', 'lib')),
    pattern: str('input_file_pattern', '.i18n.json'),
    baseLocale: str('base_locale', 'en'),
    keyCase: keyCase === 'camel' || keyCase === 'pascal' || keyCase === 'snake' ? keyCase : null,
    interpolation:
      interpolation === 'braces' || interpolation === 'double_braces' ? interpolation : 'dart',
    namespaces: options['namespaces'] === true,
    outputFile:
      outputDir === null
        ? null
        : resolve(dir, outputDir, str('output_file_name', 'strings.g.dart')),
    outputName: str('output_file_name', 'strings.g.dart'),
  };
}

function buildRunnerOptions(build: unknown): Record<string, unknown> {
  const targets = isRecord(build) ? build['targets'] : undefined;
  for (const target of isRecord(targets) ? Object.values(targets) : []) {
    const builders = isRecord(target) ? target['builders'] : undefined;
    for (const [name, builder] of isRecord(builders) ? Object.entries(builders) : []) {
      if (!name.split(':').includes('slang_build_runner')) continue;
      const options = isRecord(builder) ? builder['options'] : undefined;
      if (isRecord(options)) return options;
    }
  }
  return {};
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function readYamlFile(file: string): unknown {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
  const doc = parseDocument(text);
  return doc.errors.length > 0 ? undefined : (doc.toJS() as unknown);
}
