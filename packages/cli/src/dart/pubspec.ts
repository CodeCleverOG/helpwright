/**
 * Reads a Dart package's manifest (`pubspec.yaml`) and lock file (`pubspec.lock`), the facts
 * detection is built on. Only the fields Helpwright uses are kept.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TOOL_NAME } from '@helpwright/core';
import { parse as parseYaml } from 'yaml';
import { HelpwrightError } from '../output.ts';

export interface Pubspec {
  name: string;
  /** `2.4.0+12`, or null when the app has none. */
  version: string | null;
  /** `environment.sdk` and `environment.flutter` constraints, as written. */
  sdkConstraint: string | null;
  flutterConstraint: string | null;
  /** Direct dependencies and dev dependencies, by name. */
  dependencies: string[];
  devDependencies: string[];
  /** Depends on the Flutter SDK (`flutter: { sdk: flutter }`). */
  usesFlutter: boolean;
  /** `flutter: plugin:` is set: a plugin package, not an app. */
  isPlugin: boolean;
  /** `flutter: generate: true` (gen-l10n runs on pub get). */
  flutterGenerate: boolean;
  /** `resolution: workspace`: resolved from a pub workspace root above it. */
  inWorkspace: boolean;
  /** `workspace:` member paths, when this is a pub workspace root. */
  workspace: string[];
  /** `flutter: assets:` entries (files or folders ending in `/`), as written. */
  assets: string[];
}

export interface LockedPackage {
  name: string;
  version: string;
  /** `hosted`, `git`, `path` or `sdk`. */
  source: string;
  /** `direct main`, `direct dev`, `direct overridden` or `transitive`. */
  dependency: string;
}

export interface PubspecLock {
  /** Sorted by name. */
  packages: LockedPackage[];
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function str(value: unknown): string | null {
  if (typeof value === 'string' && value.length > 0) return value;
  // YAML reads an unquoted `3.41` as a number.
  if (typeof value === 'number') return String(value);
  return null;
}

function readYaml(file: string): unknown {
  const text = readFileSync(file, 'utf8');
  try {
    return parseYaml(text, { prettyErrors: true });
  } catch (err) {
    const reason = err instanceof Error ? err.message.split('\n')[0] : String(err);
    throw new HelpwrightError(
      'invalid_yaml',
      `${file} is not valid YAML: ${reason}`,
      `Fix the YAML in ${file}.`,
    );
  }
}

/** Parses `<dir>/pubspec.yaml`. Throws `invalid_pubspec` with a fix when it can't be used. */
export function readPubspec(dir: string): Pubspec {
  const file = join(dir, 'pubspec.yaml');
  const doc = record(readYaml(file));
  const name = str(doc.name);
  if (name === null) {
    throw new HelpwrightError(
      'invalid_pubspec',
      `${file} has no "name".`,
      `Add the package name to ${file} (e.g. "name: my_app").`,
    );
  }
  const env = record(doc.environment);
  const deps = record(doc.dependencies);
  const flutter = record(doc.flutter);
  const workspace = Array.isArray(doc.workspace)
    ? doc.workspace.filter((m): m is string => typeof m === 'string')
    : [];
  return {
    name,
    version: str(doc.version),
    sdkConstraint: str(env.sdk),
    flutterConstraint: str(env.flutter),
    dependencies: Object.keys(deps).sort(),
    devDependencies: Object.keys(record(doc.dev_dependencies)).sort(),
    usesFlutter: record(deps.flutter).sdk === 'flutter',
    isPlugin: flutter.plugin !== undefined,
    flutterGenerate: flutter.generate === true,
    inWorkspace: doc.resolution === 'workspace',
    workspace,
    // An entry is a path, or `{ path, flavors }` (Flutter 3.16+).
    assets: (Array.isArray(flutter.assets) ? flutter.assets : []).flatMap(
      (a: unknown) => str(a) ?? str(record(a).path) ?? [],
    ),
  };
}

/** Parses `<dir>/pubspec.lock`, or returns null when there is none. */
export function readPubspecLock(dir: string): PubspecLock | null {
  const file = join(dir, 'pubspec.lock');
  if (!existsSync(file)) return null;
  const packages = Object.entries(record(record(readYaml(file)).packages))
    .map(([name, raw]) => {
      const p = record(raw);
      return {
        name,
        version: str(p.version) ?? '',
        source: str(p.source) ?? '',
        dependency: str(p.dependency) ?? '',
      };
    })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  if (packages.some((p) => p.version === '')) {
    throw new HelpwrightError(
      'invalid_lock',
      `${file} has packages without a version.`,
      `Regenerate it. Run: flutter pub get (or ${TOOL_NAME} prepare)`,
    );
  }
  return { packages };
}
