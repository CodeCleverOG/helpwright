import { rmSync, symlinkSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectApps, type FlutterApp } from '../src/dart/detect.ts';
import { cdPrefix, genL10nOutput, preflight } from '../src/dart/preflight.ts';
import { findFlutterSdk, readSdk, type FlutterSdk } from '../src/dart/toolchain.ts';
import { fakeApp, fakeSdk, tempDir, write, type AppSpec } from './fake-project.ts';

const SDK: FlutterSdk = { root: '/sdk', flutter: '3.41.8', dart: '3.11.5' };

function appIn(dir: string): FlutterApp {
  const [app] = detectApps(dir).apps;
  if (!app) throw new Error('no app');
  return app;
}

function check(spec: AppSpec = {}, opts: { exclude?: string[]; sdk?: FlutterSdk } = {}) {
  const dir = fakeApp(tempDir(), spec);
  return issues(dir, opts);
}

function issues(dir: string, opts: { exclude?: string[]; sdk?: FlutterSdk } = {}) {
  return preflight(appIn(dir), {
    projectDir: dir,
    sdk: opts.sdk ?? SDK,
    exclude: opts.exclude ?? [],
  });
}

const codes = (items: { code: string }[]) => items.map((i) => i.code);

describe('preflight: a ready app', () => {
  it('passes', () => {
    expect(check({ deps: { go_router: '14.2.0' } })).toEqual([]);
  });
});

describe('preflight: SDK', () => {
  it('fails an exact Flutter pin that differs, and says which version to use', () => {
    const [issue, ...rest] = check({
      pubspec: { environment: { sdk: '^3.11.0', flutter: '3.41.7' } },
    });
    expect(rest).toEqual([]);
    expect(issue?.code).toBe('flutter_version_mismatch');
    expect(issue?.message).toContain('requires Flutter 3.41.7, but Flutter 3.41.8 is installed');
    expect(issue?.fix).toMatch(/^Use Flutter 3\.41\.7/);
  });

  it('fails a Flutter range the SDK is outside of', () => {
    const [issue] = check({ pubspec: { environment: { sdk: '^3.11.0', flutter: '>=3.44.0' } } });
    expect(issue?.fix).toContain('matches ">=3.44.0"');
  });

  it('fails a Dart constraint the SDK is outside of', () => {
    expect(codes(check({ pubspec: { environment: { sdk: '^3.12.0' } } }))).toEqual([
      'dart_version_mismatch',
    ]);
  });

  it('reads a pre-Dart-3 upper bound as Dart 3 does (2.12 or later: <4.0.0)', () => {
    for (const sdk of ['>=2.18.2 <3.0.0', '^2.12.0'])
      expect(check({ pubspec: { environment: { sdk } } }), sdk).toEqual([]);
    for (const sdk of ['>=2.10.0 <3.0.0', '^2.11.0', '>=2.18.2 <2.19.0'])
      expect(codes(check({ pubspec: { environment: { sdk } } })), sdk).toEqual([
        'dart_version_mismatch',
      ]);
  });

  it('passes a matching pin and skips unparseable constraints', () => {
    expect(check({ pubspec: { environment: { sdk: '^3.11.0', flutter: '3.41.8' } } })).toEqual([]);
    expect(check({ pubspec: { environment: { sdk: '^3.11.0', flutter: 'stable' } } })).toEqual([]);
  });

  it('reports only the SDK problem when the SDK is wrong (pub get would fail too)', () => {
    expect(codes(check({ resolved: false, pubspec: { environment: { sdk: '^3.12.0' } } }))).toEqual(
      ['dart_version_mismatch'],
    );
  });
});

describe('preflight: dependencies', () => {
  it('fails a fresh clone with "flutter pub get"', () => {
    const [issue, ...rest] = check({ resolved: false });
    expect(rest).toEqual([]);
    expect(issue).toEqual({
      code: 'dependencies_not_resolved',
      message: 'Dependencies of the app are not resolved: pubspec.lock is missing.',
      fix: 'Run: flutter pub get',
    });
  });

  it('fails when package_config.json is missing or broken', () => {
    const dir = fakeApp(tempDir());
    const config = join(dir, '.dart_tool', 'package_config.json');
    writeFileSync(config, '{ not json');
    expect(issues(dir)[0]?.message).toContain('unreadable');
    rmSync(config);
    expect(issues(dir)[0]?.message).toContain('have not been fetched');
  });

  it('fails when a dependency was added to pubspec.yaml but not fetched', () => {
    const dir = fakeApp(tempDir(), { deps: { a: '1.0.0' } });
    write(
      join(dir, 'pubspec.yaml'),
      'name: demo_app\nenvironment:\n  sdk: ^3.11.0\ndependencies:\n  flutter:\n    sdk: flutter\n  a: any\n  b: any\n',
    );
    expect(issues(dir)[0]?.message).toContain("pubspec.lock doesn't have b yet");
  });

  it('fails when pubspec.lock changed since the last fetch (git pull)', () => {
    const dir = fakeApp(tempDir(), { deps: { a: '1.0.0' } });
    const lock = join(dir, 'pubspec.lock');
    write(
      lock,
      'packages:\n  a:\n    dependency: direct main\n    source: hosted\n    version: "1.1.0"\n  flutter:\n    dependency: direct main\n    source: sdk\n    version: "0.0.0"\n',
    );
    expect(issues(dir)[0]?.message).toContain('a is now 1.1.0');
  });

  it('fails when the packages were fetched with another SDK', () => {
    expect(check({ sdk: { flutter: '3.41.7', dart: '3.11.5' } })[0]?.message).toContain(
      'fetched with Flutter 3.41.7',
    );
    expect(check({ sdk: { flutter: '3.41.8', dart: '3.11.4' } })[0]?.message).toContain(
      'fetched with Dart 3.11.4',
    );
  });

  it('fails when the pub cache was cleared', () => {
    const dir = fakeApp(tempDir(), { deps: { a: '1.0.0' } });
    rmSync(join(dir, '.fake-pub-cache'), { recursive: true });
    expect(issues(dir)[0]?.message).toContain('a is missing from disk');
  });

  it('runs pub get in the workspace root for a workspace member', () => {
    const dir = tempDir();
    write(
      join(dir, 'pubspec.yaml'),
      'name: ws\nenvironment:\n  sdk: ^3.11.0\nworkspace:\n  - apps/mobile\n',
    );
    fakeApp(join(dir, 'apps', 'mobile'), { pubspec: { resolution: 'workspace' }, resolved: false });
    expect(issues(dir)[0]?.fix).toBe('Run: flutter pub get');
  });

  it("passes a workspace member that depends on another member (members aren't in the lock)", () => {
    const dir = tempDir();
    write(
      join(dir, 'pubspec.yaml'),
      'name: ws\nenvironment:\n  sdk: ^3.11.0\nworkspace:\n  - app\n  - packages/shared\n',
    );
    write(
      join(dir, 'packages', 'shared', 'pubspec.yaml'),
      'name: shared\nenvironment:\n  sdk: ^3.11.0\nresolution: workspace\n',
    );
    fakeApp(join(dir, 'app'), {
      pubspec: { resolution: 'workspace' },
      deps: { shared: { path: '../packages/shared' } } as unknown as Record<string, string>,
      resolved: false,
    });
    write(
      join(dir, 'pubspec.lock'),
      'packages:\n  flutter:\n    dependency: "direct main"\n    description: flutter\n    source: sdk\n    version: "0.0.0"\nsdks:\n  dart: ">=3.11.0 <4.0.0"\n',
    );
    write(
      join(dir, '.dart_tool', 'package_config.json'),
      JSON.stringify({
        configVersion: 2,
        packages: [
          { name: 'flutter', rootUri: '../' },
          { name: 'shared', rootUri: '../packages/shared' },
          { name: 'demo_app', rootUri: '../app' },
        ],
        generatorVersion: SDK.dart,
        flutterVersion: SDK.flutter,
      }),
    );
    expect(issues(join(dir, 'app'))).toEqual([]);
    // A dependency that is not a member and not locked still fails.
    write(
      join(dir, 'app', 'pubspec.yaml'),
      'name: demo_app\nenvironment:\n  sdk: ^3.11.0\nresolution: workspace\ndependencies:\n  flutter:\n    sdk: flutter\n  shared:\n    path: ../packages/shared\n  http: ^1.0.0\n',
    );
    expect(issues(join(dir, 'app'))[0]?.message).toContain("pubspec.lock doesn't have http yet");
  });
});

describe('preflight: generated code', () => {
  it('fails missing gen-l10n output when l10n.yaml exists, with "flutter gen-l10n"', () => {
    const [issue] = check({
      files: {
        'l10n.yaml': 'arb-dir: lib/l10n\n',
        'lib/l10n/app_en.arb': '{}',
        'lib/home.dart': "import 'l10n/app_localizations.dart';\n",
      },
    });
    expect(issue).toEqual({
      code: 'l10n_not_generated',
      message: 'Generated localizations are missing (lib/l10n/app_localizations.dart).',
      fix: 'Run: flutter gen-l10n',
    });
  });

  it('reads l10n.yaml options and the synthetic package', () => {
    const dir = fakeApp(tempDir(), {
      files: {
        'l10n.yaml':
          'arb-dir: res/arb\noutput-dir: lib/gen\noutput-localization-file: strings.dart\n',
      },
    });
    expect(genL10nOutput(appIn(dir))).toBe(join(dir, 'lib', 'gen', 'strings.dart'));
    write(join(dir, 'l10n.yaml'), 'synthetic-package: true\n');
    expect(genL10nOutput(appIn(dir))).toBe(
      join(dir, '.dart_tool', 'flutter_gen', 'gen_l10n', 'app_localizations.dart'),
    );
    write(join(dir, 'l10n.yaml'), '');
    expect(genL10nOutput(appIn(dir))).toBe(join(dir, 'lib', 'l10n', 'app_localizations.dart'));
  });

  it('detects gen-l10n from generate: true with .arb files, and not from flutter_localizations alone', () => {
    const withArb = fakeApp(tempDir(), {
      pubspec: { flutter: { generate: true } },
      files: { 'lib/l10n/app_en.arb': '{}' },
    });
    expect(codes(issues(withArb))).toEqual(['l10n_not_generated']);
    // generate: true without .arb files, and flutter_localizations (as easy_localization apps use).
    expect(check({ pubspec: { flutter: { generate: true } } })).toEqual([]);
    // flutter_intl: generate: true, intl_*.arb, no l10n.yaml and no app_en.arb. Not gen-l10n.
    expect(
      check({
        pubspec: { flutter: { generate: true } },
        files: { 'lib/l10n/intl_en.arb': '{}', 'lib/l10n/intl_de.arb': '{}' },
      }),
    ).toEqual([]);
    expect(check({ sdkDeps: ['flutter_localizations'] })).toEqual([]);
  });

  it('fails missing build_runner parts, with the build_runner command', () => {
    const [issue, ...rest] = check({
      devDeps: { build_runner: '2.15.1' },
      files: {
        'lib/router.dart': "part 'router.gr.dart';\n",
        'lib/models/user.dart':
          "import 'package:flutter/widgets.dart';\npart 'user.g.dart';\npart \"user.freezed.dart\";\n",
      },
    });
    expect(rest).toEqual([]);
    expect(issue).toEqual({
      code: 'build_runner_not_run',
      message:
        'Generated code is missing: lib/models/user.freezed.dart, lib/models/user.g.dart, lib/router.gr.dart.',
      fix: 'Run: dart run build_runner build --delete-conflicting-outputs',
    });
  });

  it('names easy_localization:generate for its output files', () => {
    const [issue] = check({
      deps: { easy_localization: '3.0.8' },
      devDeps: { build_runner: '2.15.1' },
      files: {
        'lib/main.dart':
          "import 'package:demo_app/generated/codegen_loader.g.dart';\nvoid main() {}\n",
      },
    });
    expect(issue?.code).toBe('easy_localization_not_generated');
    expect(issue?.message).toContain('lib/generated/codegen_loader.g.dart');
    expect(issue?.fix).toContain('dart run easy_localization:generate');
  });

  it('names dart run slang for slang’s missing code, imported or not yet', () => {
    const [issue, ...rest] = check({
      deps: { slang: '4.19.0' },
      files: {
        'build.yaml':
          'targets:\n  $default:\n    builders:\n      slang_build_runner:\n        options:\n          input_directory: lib/i18n/json\n          output_directory: lib/i18n/generated\n          output_file_name: translations.g.dart\n',
        'lib/main.dart':
          "import 'i18n/generated/translations.g.dart';\nimport 'i18n/generated/translations_de.g.dart';\nvoid main() {}\n",
      },
    });
    expect(rest).toEqual([]);
    expect(issue).toEqual({
      code: 'slang_not_generated',
      message:
        'Generated translations are missing: lib/i18n/generated/translations.g.dart, lib/i18n/generated/translations_de.g.dart.',
      fix: 'Run: dart run slang',
    });
    // Imported by nothing yet: still named, where the configuration says it goes.
    expect(
      codes(
        check({
          deps: { slang: '4.19.0' },
          files: { 'slang.yaml': 'input_directory: lib/i18n\n' },
        }),
      ),
    ).toEqual(['slang_not_generated']);
    // No folder configured: slang writes next to the first file it reads, so only what the app
    // imports is known to be missing.
    expect(check({ deps: { slang: '4.19.0' } })).toEqual([]);
    expect(
      codes(
        check({
          deps: { slang: '4.19.0' },
          files: { 'lib/main.dart': "import 'i18n/strings.g.dart';\n" },
        }),
      ),
    ).toEqual(['slang_not_generated']);
  });

  it('reports other missing files without guessing a generator', () => {
    const [issue] = check({
      files: {
        'lib/a.dart': "import 'b.dart';\nexport 'package:demo_app/c.dart';\npart 'a.g.dart';\n",
      },
    });
    expect(issue?.code).toBe('referenced_file_missing');
    expect(issue?.message).toContain('lib/a.g.dart, lib/b.dart, lib/c.dart');
  });

  it('resolves relative imports like Dart: ".." stops at the root of lib/', () => {
    expect(
      check({
        files: {
          'lib/core/model.dart': '',
          'lib/features/a/b/screen.dart': "import '../../../../../core/model.dart';\n",
        },
      }),
    ).toEqual([]);
  });

  it('ignores other packages, dart: URIs, "part of", comments and conditional variants', () => {
    expect(
      check({
        files: {
          'lib/a.dart': [
            "import 'dart:io';",
            "import 'package:other/missing.dart';",
            "part of 'main.dart';",
            "// import 'commented_out.dart';",
            "import 'b.dart' if (dart.library.html) 'b_web.dart';",
            '',
          ].join('\n'),
          'lib/b.dart': '',
        },
      }),
    ).toEqual([]);
  });

  it('skips excluded paths and nested packages', () => {
    const files = {
      'lib/generated/x.dart': "import 'missing.dart';\n",
      'lib/tools/pubspec.yaml': 'name: tools\n',
      'lib/tools/lib/y.dart': "import 'missing.dart';\n",
    };
    expect(check({ files }, { exclude: ['lib/generated/**'] })).toEqual([]);
    expect(codes(check({ files }))).toEqual(['referenced_file_missing']);
  });

  it('lists at most five files, then the count', () => {
    const files = Object.fromEntries(
      Array.from({ length: 7 }, (_, i) => [`lib/f${i}.dart`, `import 'missing_${i}.dart';\n`]),
    );
    expect(check({ files })[0]?.message).toContain('lib/missing_4.dart and 2 more.');
  });

  it('handles non-English text, very large files and unreadable folders', () => {
    const big = `${"// 你好\nconst s = 'مرحبا';\n".repeat(50_000)}import 'missing.dart';\n`;
    const dir = fakeApp(tempDir(), {
      files: { 'lib/big.dart': big, 'lib/locked/x.dart': "import 'gone.dart';\n" },
    });
    chmodSync(join(dir, 'lib', 'locked'), 0o000);
    try {
      expect(issues(dir)[0]?.message).toBe(
        'Files the code refers to are missing: lib/missing.dart.',
      );
    } finally {
      chmodSync(join(dir, 'lib', 'locked'), 0o755);
    }
  });

  it('puts "cd <app>" in fixes for an app below the project folder', () => {
    const dir = tempDir();
    fakeApp(join(dir, 'apps', 'my app'), { resolved: false });
    expect(issues(dir)[0]?.fix).toBe('Run: cd "apps/my app" && flutter pub get');
    expect(cdPrefix(dir, join(dir, 'apps', 'mobile'))).toBe('cd apps/mobile && ');
  });
});

describe('toolchain', () => {
  it('reads the SDK versions from flutter.version.json', () => {
    const root = fakeSdk(tempDir(), '3.41.8', '3.12.0-1.0.dev (dev)');
    expect(readSdk(root)).toEqual({ root, flutter: '3.41.8', dart: '3.12.0-1.0.dev' });
  });

  it('falls back to the plain version files of older SDKs', () => {
    const root = tempDir();
    write(join(root, 'bin', 'flutter'), '');
    write(join(root, 'version'), '3.19.6\n');
    write(join(root, 'bin', 'cache', 'dart-sdk', 'version'), '3.3.4\n');
    expect(readSdk(root)).toMatchObject({ flutter: '3.19.6', dart: '3.3.4' });
  });

  it('fails with exit 4 when the SDK has not been set up', () => {
    const root = tempDir();
    write(join(root, 'bin', 'flutter'), '');
    expect(() => readSdk(root)).toThrow(
      expect.objectContaining({ code: 'flutter_not_set_up', exitCode: 4 }),
    );
  });

  it('prefers the FVM link, then FLUTTER_ROOT, then PATH', () => {
    const fvmSdk = fakeSdk(tempDir(), '3.38.0');
    const envSdk = fakeSdk(tempDir(), '3.40.0');
    const pathSdk = fakeSdk(tempDir(), '3.41.0');
    const app = fakeApp(tempDir());
    const env = { FLUTTER_ROOT: envSdk, PATH: join(pathSdk, 'bin') };
    expect(findFlutterSdk(app, { PATH: env.PATH }).flutter).toBe('3.41.0');
    expect(findFlutterSdk(app, env).flutter).toBe('3.40.0');
    mkdirSync(join(app, '.fvm'));
    symlinkSync(fvmSdk, join(app, '.fvm', 'flutter_sdk'));
    expect(findFlutterSdk(join(app, 'lib'), env).flutter).toBe('3.38.0');
  });

  it('fails with exit 4 and an install hint when there is no Flutter', () => {
    expect(() => findFlutterSdk(tempDir(), { PATH: tempDir() })).toThrow(
      expect.objectContaining({
        code: 'flutter_not_found',
        exitCode: 4,
        fix: expect.stringContaining('FLUTTER_ROOT') as string,
      }),
    );
  });
});
