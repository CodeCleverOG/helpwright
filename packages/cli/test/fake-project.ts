/**
 * Builds small fake Flutter projects and a fake Flutter SDK in a temp folder, so detection,
 * preflight and the project commands can be tested without Flutter installed.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stringify } from 'yaml';

const created: string[] = [];

/** A new empty folder under the system temp folder, removed when the test file ends. */
export function tempDir(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'helpwright-test-')));
  created.push(dir);
  return dir;
}

/** Removes every folder `tempDir` made (`test/setup.ts` calls it after each test file). */
export function removeTempDirs(): void {
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true });
}

export function write(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

/** A fake SDK: `bin/flutter` and the version file Flutter 3.24+ writes. */
export function fakeSdk(root: string, flutter = '3.41.8', dart = '3.11.5'): string {
  write(join(root, 'bin', 'flutter'), '#!/bin/sh\n');
  write(join(root, 'bin', 'dart'), '#!/bin/sh\n');
  write(
    join(root, 'bin', 'cache', 'flutter.version.json'),
    JSON.stringify({ frameworkVersion: flutter, dartSdkVersion: dart }),
  );
  return root;
}

export interface AppSpec {
  name?: string;
  /** Extra top-level pubspec fields (environment, flutter, resolution…). */
  pubspec?: Record<string, unknown>;
  /** Hosted dependencies and their locked versions. */
  deps?: Record<string, string>;
  devDeps?: Record<string, string>;
  /** SDK packages besides flutter (flutter_localizations, flutter_test). */
  sdkDeps?: string[];
  /** Files relative to the app root. `lib/main.dart` is added unless given. */
  files?: Record<string, string>;
  /** false: no pubspec.lock and no package_config (a fresh clone). */
  resolved?: boolean;
  sdk?: { flutter: string; dart: string };
}

/** Writes a Flutter app into `dir`, resolved as `flutter pub get` would leave it. */
export function fakeApp(dir: string, spec: AppSpec = {}): string {
  const name = spec.name ?? 'demo_app';
  const deps = spec.deps ?? {};
  const devDeps = spec.devDeps ?? {};
  write(
    join(dir, 'pubspec.yaml'),
    stringify({
      name,
      version: '1.0.0',
      environment: { sdk: '^3.11.0' },
      dependencies: {
        flutter: { sdk: 'flutter' },
        ...Object.fromEntries((spec.sdkDeps ?? []).map((d) => [d, { sdk: 'flutter' }])),
        ...deps,
      },
      ...(Object.keys(devDeps).length ? { dev_dependencies: devDeps } : {}),
      ...spec.pubspec,
    }),
  );
  const files = { 'lib/main.dart': 'void main() {}\n', ...spec.files };
  for (const [path, text] of Object.entries(files)) write(join(dir, path), text);
  if (spec.resolved === false) return dir;

  const locked = { ...deps, ...devDeps };
  const cache = join(dir, '.fake-pub-cache');
  const packages: Record<string, unknown> = {
    flutter: { dependency: 'direct main', description: 'flutter', source: 'sdk', version: '0.0.0' },
  };
  const config: { name: string; rootUri: string }[] = [{ name: 'flutter', rootUri: '../' }];
  for (const dep of spec.sdkDeps ?? []) {
    packages[dep] = {
      dependency: 'direct main',
      description: dep,
      source: 'sdk',
      version: '0.0.0',
    };
    config.push({ name: dep, rootUri: '../' });
  }
  for (const [dep, version] of Object.entries(locked)) {
    packages[dep] = {
      dependency: dep in deps ? 'direct main' : 'direct dev',
      description: { name: dep, url: 'https://pub.dev' },
      source: 'hosted',
      version,
    };
    const root = join(cache, `${dep}-${version}`);
    mkdirSync(root, { recursive: true });
    config.push({ name: dep, rootUri: pathToFileURL(root).href });
  }
  write(join(dir, 'pubspec.lock'), stringify({ packages, sdks: { dart: '>=3.11.0 <4.0.0' } }));
  const sdk = spec.sdk ?? { flutter: '3.41.8', dart: '3.11.5' };
  write(
    join(dir, '.dart_tool', 'package_config.json'),
    JSON.stringify({
      configVersion: 2,
      packages: config,
      generatorVersion: sdk.dart,
      flutterVersion: sdk.flutter,
    }),
  );
  return dir;
}
