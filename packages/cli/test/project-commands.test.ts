import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HelpwrightConfig } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { COMMANDS, type Command } from '../src/commands.ts';
import type { Runner } from '../src/exec.ts';
import { run } from '../src/main.ts';
import type { Envelope } from '../src/output.ts';
import { HelpwrightError } from '../src/output.ts';
import {
  prepareCommand,
  scanCommand,
  toolchainWarnings,
  type Analyze,
} from '../src/project-commands.ts';
import { fakeApp, fakeSdk, tempDir, write } from './fake-project.ts';

const sdkRoot = fakeSdk(tempDir());

type Diagnostics = Awaited<ReturnType<Analyze>>['diagnostics'];

/** A stand-in for the Dart helper: records each analysis and returns canned diagnostics. */
function fakeAnalyzer(byApp: Record<string, Diagnostics | Error> = {}) {
  const calls: { app: string; sdk: string; exclude: string[]; locale: string }[] = [];
  const analyze: Analyze = (_ctx, app, sdk, exclude, locale) => {
    calls.push({ app: app.root, sdk: sdk.root, exclude, locale });
    const result = byApp[app.root] ?? [];
    return result instanceof Error
      ? Promise.reject(result)
      : Promise.resolve({ diagnostics: result, tables: [], warnings: [] });
  };
  return { calls, analyze };
}

function withScan(analyze: Analyze): Command[] {
  return COMMANDS.map((c) => (c.name === 'scan' ? scanCommand(analyze) : c));
}

const defaultCommands = withScan(fakeAnalyzer().analyze);

async function helpwright(
  cwd: string,
  argv: string[],
  commands: readonly Command[] = defaultCommands,
) {
  let stdout = '';
  let stderr = '';
  const code = await run(
    ['--json', ...argv],
    {
      stdout: { write: (s: string) => (stdout += s) },
      stderr: { write: (s: string) => (stderr += s) },
      env: { FLUTTER_ROOT: sdkRoot, PATH: '' },
      cwd,
    },
    commands,
  );
  return { code, envelope: JSON.parse(stdout) as Envelope, stderr };
}

describe('helpwright init', () => {
  it('writes a valid helpwright.yaml and ignores the cache folder', async () => {
    const dir = fakeApp(tempDir());
    const r = await helpwright(dir, ['init']);
    expect(r.code).toBe(0);
    expect(r.envelope.data).toEqual({
      config: '.helpwright/helpwright.yaml',
      created: true,
      gitignore_updated: true,
      apps: [{ root: '.', name: 'demo_app' }],
      nested: [],
    });
    const config = HelpwrightConfig.parse(
      parseYaml(readFileSync(join(dir, '.helpwright/helpwright.yaml'), 'utf8')),
    );
    expect(config).toMatchObject({
      extends: 'flutter',
      default_locale: 'en',
      exclude: { paths: [], screens: [] },
    });
    expect(config.apps).toBeUndefined();
    expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toBe('.helpwright/cache/\n');
  });

  it('lists the apps of a monorepo in helpwright.yaml and mentions nested ones', async () => {
    const dir = tempDir();
    fakeApp(join(dir, 'apps', 'mobile'), { name: 'mobile' });
    fakeApp(join(dir, 'apps', 'mobile', 'example'), { name: 'example' });
    fakeApp(join(dir, 'apps', 'kiosk'), { name: 'kiosk' });
    const r = await helpwright(dir, ['init']);
    expect(r.envelope.data).toMatchObject({ nested: ['apps/mobile/example'] });
    const config = HelpwrightConfig.parse(
      parseYaml(readFileSync(join(dir, '.helpwright/helpwright.yaml'), 'utf8')),
    );
    expect(config.apps).toEqual([{ root: 'apps/kiosk' }, { root: 'apps/mobile' }]);
  });

  it('never overwrites an existing helpwright.yaml, and is idempotent', async () => {
    const dir = fakeApp(tempDir());
    write(join(dir, '.helpwright/helpwright.yaml'), 'extends: flutter\ndefault_locale: de\n');
    write(join(dir, '.gitignore'), 'build/\n**/.helpwright/cache/');
    const r = await helpwright(dir, ['init']);
    expect(r.envelope.data).toMatchObject({ created: false, gitignore_updated: false });
    expect(readFileSync(join(dir, '.helpwright/helpwright.yaml'), 'utf8')).toContain(
      'default_locale: de',
    );
    expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toBe('build/\n**/.helpwright/cache/');
  });

  it('appends to a .gitignore without a final newline', async () => {
    const dir = fakeApp(tempDir());
    write(join(dir, '.gitignore'), 'build/');
    await helpwright(dir, ['init']);
    expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toBe('build/\n.helpwright/cache/\n');
  });

  it("keeps Helpwright's files in git when the app's rules ignore them", async () => {
    const dir = fakeApp(tempDir());
    execFileSync('git', ['init', '-q'], { cwd: dir });
    write(join(dir, '.gitignore'), '*.lock\n*.json\n');
    const ignored = (f: string) =>
      spawnSync('git', ['check-ignore', '-q', f], { cwd: dir }).status === 0;
    expect(ignored('.helpwright/content.lock')).toBe(true);
    const r = await helpwright(dir, ['init']);
    expect(r.envelope.data).toMatchObject({ gitignore_updated: true });
    expect(r.envelope.warnings).toEqual([]);
    for (const f of [
      '.helpwright/content.lock',
      '.helpwright/artifacts/manifest.json',
      '.helpwright/export/faq.json',
    ])
      expect(ignored(f), f).toBe(false);
    // The cache stays out, and the app's own rules still hold outside .helpwright/.
    expect(ignored('.helpwright/cache/x.json')).toBe(true);
    expect(ignored('pubspec.lock')).toBe(true);
    // A second init changes nothing.
    const again = readFileSync(join(dir, '.gitignore'), 'utf8');
    await helpwright(dir, ['init']);
    expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toBe(again);
  });

  it('warns when a folder rule ignores .helpwright/ itself', async () => {
    const dir = fakeApp(tempDir());
    execFileSync('git', ['init', '-q'], { cwd: dir });
    write(join(dir, '.gitignore'), '.helpwright/\n');
    const r = await helpwright(dir, ['init']);
    expect(r.envelope.warnings.map((w) => w.code)).toContain('helpwright_files_ignored');
  });

  it('fails without writing anything when there is no app', async () => {
    const dir = tempDir();
    const r = await helpwright(dir, ['init']);
    expect(r.code).toBe(1);
    expect(r.envelope.errors[0]?.code).toBe('no_app');
    expect(existsSync(join(dir, '.helpwright'))).toBe(false);
    expect(existsSync(join(dir, '.gitignore'))).toBe(false);
  });

  it('rejects arguments', async () => {
    expect((await helpwright(fakeApp(tempDir()), ['init', 'x'])).envelope.errors[0]?.code).toBe(
      'usage',
    );
  });
});

describe('helpwright scan', () => {
  it('passes preflight and analysis on a ready app; with no extraction nothing is written', async () => {
    const dir = fakeApp(tempDir(), { deps: { a: '1.0.0' } });
    const fake = fakeAnalyzer();
    const r = await helpwright(dir, ['scan'], withScan(fake.analyze));
    expect(fake.calls).toEqual([{ app: '.', sdk: sdkRoot, exclude: [], locale: 'en' }]);
    expect(r.code).toBe(0);
    expect(r.envelope.data).toEqual({
      apps: [
        {
          root: '.',
          name: 'demo_app',
          version: '1.0.0',
          toolchain: { dart: '3.11.5', flutter: '3.41.8' },
          packages: 2,
          profiles: ['flutter/core'],
          resources: { strings: 0, locales: [], permissions: 0, deep_links: 0 },
        },
      ],
      stopped_after: 'resources',
    });
    expect(r.envelope.warnings).toEqual([]);
    expect(existsSync(join(dir, '.helpwright/artifacts'))).toBe(false);
  });

  it('stops before analysis when two apps share a name (their artifact folders would clash)', async () => {
    const dir = tempDir();
    fakeApp(join(dir, 'a'), { name: 'same' });
    fakeApp(join(dir, 'b'), { name: 'same' });
    const fake = fakeAnalyzer();
    const r = await helpwright(dir, ['scan'], withScan(fake.analyze));
    expect(r.code).toBe(1);
    expect(r.envelope.errors[0]).toMatchObject({ code: 'duplicate_app_name' });
    expect(r.envelope.errors[0]?.message).toContain('a and b');
    expect(fake.calls).toEqual([]);
  });

  it('adds helpwright.yaml to the profiles when it has rules, and rejects an unknown framework', async () => {
    const dir = fakeApp(tempDir());
    write(join(dir, '.helpwright/helpwright.yaml'), 'roles:\n  button: { invoke: [+AppButton] }\n');
    const r = await helpwright(dir, ['scan'], withScan(fakeAnalyzer().analyze));
    const data = r.envelope.data as { apps: { profiles: string[] }[] };
    expect(data.apps[0]?.profiles).toEqual(['flutter/core', 'helpwright.yaml']);

    write(join(dir, '.helpwright/helpwright.yaml'), 'extends: swiftui\n');
    const fake = fakeAnalyzer();
    const bad = await helpwright(dir, ['scan'], withScan(fake.analyze));
    expect(bad.code).toBe(1);
    expect(bad.envelope.errors[0]?.code).toBe('unknown_framework');
    expect(bad.envelope.errors[0]?.fix).toContain('flutter');
    expect(fake.calls).toEqual([]);
  });

  it('does not start the analyzer when preflight fails', async () => {
    const dir = fakeApp(tempDir(), { resolved: false });
    const fake = fakeAnalyzer();
    expect((await helpwright(dir, ['scan'], withScan(fake.analyze))).code).toBe(4);
    expect(fake.calls).toEqual([]);
  });

  it('reads the resource files and reports what it found', async () => {
    const dir = fakeApp(tempDir(), {
      pubspec: { flutter: { generate: true } },
      files: {
        'lib/l10n/app_en.arb': '{"title": "Notes", "hi": "Hi {name}"}',
        'lib/l10n/app_ar.arb': '{"title": "ملاحظات"}',
        'lib/l10n/app_localizations.dart': '// generated\n',
        'ios/Runner/Info.plist':
          '<plist><dict><key>NSCameraUsageDescription</key><string>Scan</string><key>CFBundleURLTypes</key><array><dict><key>CFBundleURLSchemes</key><array><string>notes</string></array></dict></array></dict></plist>',
        'android/app/src/main/AndroidManifest.xml':
          '<manifest><uses-permission android:name="android.permission.CAMERA"/></manifest>',
      },
    });
    const r = await helpwright(dir, ['scan']);
    expect(r.code).toBe(0);
    const data = r.envelope.data as { apps: { resources: unknown }[]; stopped_after: string };
    expect(data.stopped_after).toBe('resources');
    expect(data.apps[0]?.resources).toEqual({
      strings: 3,
      locales: ['ar', 'en'],
      permissions: 2,
      deep_links: 1,
    });
  });

  it('stops with exit 4 on a broken resource file', async () => {
    const dir = fakeApp(tempDir(), {
      files: { 'android/app/src/main/AndroidManifest.xml': '<manifest>\n<application>\n' },
    });
    const r = await helpwright(dir, ['scan']);
    expect(r.code).toBe(4);
    expect(r.envelope.errors).toEqual([
      {
        code: 'invalid_resource',
        message:
          'android/app/src/main/AndroidManifest.xml:3: invalid XML: <application> (line 2) is not closed',
        fix: 'Fix android/app/src/main/AndroidManifest.xml at line 3.',
      },
    ]);
  });

  it("adds the tables the analysis read from code, and passes helpwright.yaml's default locale", async () => {
    const dir = fakeApp(tempDir());
    write(join(dir, '.helpwright/helpwright.yaml'), 'default_locale: fr\n');
    const calls: string[] = [];
    const analyze: Analyze = (_ctx, _app, _sdk, _exclude, locale) => {
      calls.push(locale);
      return Promise.resolve({
        diagnostics: [],
        tables: [
          {
            extractor: 'resources:getx',
            template: 'fr',
            entries: new Map([
              ['shop', new Map([['fr', { text: 'Boutique', file: 'lib/tr.dart', line: 3 }]])],
            ]),
          },
        ],
        warnings: [{ code: 'translations_not_constant', message: 'x' }],
      });
    };
    const r = await helpwright(dir, ['scan'], withScan(analyze));
    expect(r.code).toBe(0);
    expect(calls).toEqual(['fr']);
    expect((r.envelope.data as { apps: { resources: unknown }[] }).apps[0]?.resources).toEqual({
      strings: 1,
      locales: ['fr'],
      permissions: 0,
      deep_links: 0,
    });
    expect(r.envelope.warnings.map((w) => w.code)).toEqual(['translations_not_constant']);
  });

  it('fails with exit 4 on analyzer errors, grouped by folder; warnings pass', async () => {
    const dir = tempDir();
    fakeApp(join(dir, 'app'), { name: 'app' });
    const error = (file: string, line: number, code = 'undefined_identifier') => ({
      file,
      line,
      severity: 'error' as const,
      code,
      message: `Undefined name 'x'.`,
    });
    const fake = fakeAnalyzer({
      app: [
        error('lib/a/one.dart', 3),
        error('lib/a/one.dart', 9),
        error('lib/b.dart', 1),
        { ...error('lib/c.dart', 2), severity: 'warning', code: 'unused_import' },
        { ...error('lib/c.dart', 4), severity: 'info', code: 'prefer_const' },
      ],
    });
    const r = await helpwright(dir, ['scan'], withScan(fake.analyze));
    expect(r.code).toBe(4);
    expect(r.envelope.errors).toEqual([
      {
        code: 'analysis_errors',
        message:
          "1 analysis error in app/lib/: app/lib/b.dart:1 Undefined name 'x'. (undefined_identifier).",
        fix: 'Fix them, or add "lib/**" to exclude.paths in .helpwright/helpwright.yaml (relative to the app root).',
      },
      {
        code: 'analysis_errors',
        message:
          "2 analysis errors in app/lib/a/: app/lib/a/one.dart:3 Undefined name 'x'. (undefined_identifier); app/lib/a/one.dart:9 Undefined name 'x'. (undefined_identifier).",
        fix: 'Fix them, or add "lib/a/**" to exclude.paths in .helpwright/helpwright.yaml (relative to the app root).',
      },
    ]);
  });

  it('lists at most five errors per folder', async () => {
    const dir = fakeApp(tempDir());
    const errors = Array.from({ length: 7 }, (_, i) => ({
      file: 'lib/main.dart',
      line: i + 1,
      severity: 'error' as const,
      code: 'c',
      message: 'm',
    }));
    const r = await helpwright(dir, ['scan'], withScan(fakeAnalyzer({ '.': errors }).analyze));
    expect(r.envelope.errors).toHaveLength(1);
    expect(r.envelope.errors[0]?.message).toMatch(/^7 analysis errors in lib\/: .*; and 2 more\.$/);
    expect(r.envelope.errors[0]?.message.match(/lib\/main\.dart:/g)).toHaveLength(5);
  });

  it('gives generator fixes for code the analyzer says was not generated', async () => {
    const dir = fakeApp(tempDir(), {
      devDeps: { build_runner: '2.15.1' },
      // The file exists, so the generated-files check passes; the analyzer still reports it.
      files: {
        'lib/main.dart': "part 'main.g.dart';\n",
        'lib/main.g.dart': '',
      },
    });
    const notGenerated = {
      file: 'lib/main.dart',
      line: 1,
      severity: 'error' as const,
      code: 'uri_has_not_been_generated',
      message: "Target of URI hasn't been generated: 'main.g.dart'.",
    };
    const r = await helpwright(
      dir,
      ['scan'],
      withScan(fakeAnalyzer({ '.': [notGenerated] }).analyze),
    );
    expect(r.code).toBe(4);
    expect(r.envelope.errors).toEqual([
      {
        code: 'build_runner_not_run',
        message: 'Generated code is missing: lib/main.g.dart.',
        fix: 'Run: dart run build_runner build --delete-conflicting-outputs',
      },
    ]);
  });

  it("keeps nested apps out of the outer app's analysis", async () => {
    const dir = fakeApp(tempDir());
    fakeApp(join(dir, 'example'), { name: 'example' });
    fakeApp(join(dir, 'lib', 'demo'), { name: 'demo' });
    const fake = fakeAnalyzer();
    write(join(dir, '.helpwright/helpwright.yaml'), 'exclude:\n  paths: ["lib/debug/**"]\n');
    expect((await helpwright(dir, ['scan'], withScan(fake.analyze))).code).toBe(0);
    expect(fake.calls).toEqual([
      { app: '.', sdk: sdkRoot, exclude: ['lib/debug/**', 'example', 'lib/demo'], locale: 'en' },
    ]);
  });

  it('leaves orphan part files out of the analysis, with a warning', async () => {
    const dir = fakeApp(tempDir(), {
      files: {
        'lib/gone.g.dart': "part of 'gone.dart';\n",
        'lib/kept.g.dart': "part of 'kept.dart';\n",
        'lib/kept.dart': "part 'kept.g.dart';\n",
        'lib/named.dart': 'part of some.library;\n',
        'lib/sub/pkg.g.dart': "part of 'package:demo_app/sub/pkg.dart';\n",
      },
    });
    const fake = fakeAnalyzer();
    const r = await helpwright(dir, ['scan'], withScan(fake.analyze));
    expect(r.code).toBe(0);
    expect(fake.calls[0]?.exclude).toEqual(['lib/gone.g.dart', 'lib/sub/pkg.g.dart']);
    const orphans = r.envelope.warnings.filter((w) => w.code === 'orphan_part_file');
    expect(orphans[0]).toEqual({
      code: 'orphan_part_file',
      message:
        "lib/gone.g.dart is a part of a file that doesn't exist, so it isn't app code and wasn't analyzed.",
      fix: 'Delete it if it was left over by a code generator.',
    });
    expect(orphans.map((w) => w.message.split(' ')[0])).toEqual([
      'lib/gone.g.dart',
      'lib/sub/pkg.g.dart',
    ]);
  });

  it('reports a helper failure as an error (exit 1)', async () => {
    const dir = fakeApp(tempDir());
    const failure = new HelpwrightError(
      'helper_failed',
      'The Dart analyzer helper stopped.',
      'Rebuild it.',
    );
    const r = await helpwright(dir, ['scan'], withScan(fakeAnalyzer({ '.': failure }).analyze));
    expect(r.code).toBe(1);
    expect(r.envelope.errors[0]?.code).toBe('helper_failed');
  });

  it('fails with exit 4 and every problem of every app', async () => {
    const dir = tempDir();
    fakeApp(join(dir, 'a'), { name: 'a', resolved: false });
    fakeApp(join(dir, 'b'), {
      name: 'b',
      devDeps: { build_runner: '2.15.1' },
      files: { 'lib/main.dart': "part 'main.g.dart';\n" },
    });
    const r = await helpwright(dir, ['scan']);
    expect(r.code).toBe(4);
    expect(r.envelope.errors).toEqual([
      expect.objectContaining({
        code: 'dependencies_not_resolved',
        fix: 'Run: cd a && flutter pub get',
      }),
      expect.objectContaining({
        code: 'build_runner_not_run',
        fix: 'Run: cd b && dart run build_runner build --delete-conflicting-outputs',
      }),
    ]);
  });

  it('scans only the apps helpwright.yaml lists, and applies its excludes', async () => {
    const dir = tempDir();
    fakeApp(join(dir, 'good'), {
      name: 'good',
      files: { 'lib/gen/x.dart': "import 'gone.dart';\n" },
    });
    fakeApp(join(dir, 'broken'), { name: 'broken', resolved: false });
    write(
      join(dir, '.helpwright/helpwright.yaml'),
      'apps:\n  - root: good\nexclude:\n  paths: ["lib/gen/**"]\n',
    );
    const r = await helpwright(dir, ['scan']);
    expect(r.code).toBe(0);
    expect(r.envelope.data).toMatchObject({ apps: [{ root: 'good' }] });
  });

  it('fails when helpwright.yaml lists a folder without an app, or is invalid', async () => {
    const dir = fakeApp(tempDir());
    write(join(dir, '.helpwright/helpwright.yaml'), 'apps:\n  - root: nowhere\n');
    expect((await helpwright(dir, ['scan'])).envelope.errors[0]?.code).toBe('not_an_app');
    write(join(dir, '.helpwright/helpwright.yaml'), 'unknown_key: 1\n');
    const r = await helpwright(dir, ['scan']);
    expect(r.code).toBe(1);
    expect(r.envelope.errors[0]?.code).toBe('invalid_config');
    write(join(dir, '.helpwright/helpwright.yaml'), 'apps: [\n');
    expect((await helpwright(dir, ['scan'])).envelope.errors[0]?.code).toBe('invalid_config');
  });

  it('accepts an empty helpwright.yaml', async () => {
    const dir = fakeApp(tempDir());
    write(join(dir, '.helpwright/helpwright.yaml'), '');
    expect((await helpwright(dir, ['scan'])).code).toBe(0);
  });

  it('fails with exit 4 when Flutter is missing', async () => {
    const dir = fakeApp(tempDir());
    let stdout = '';
    const code = await run(['--json', 'scan'], {
      stdout: { write: (s: string) => (stdout += s) },
      stderr: { write: () => true },
      env: { PATH: '' },
      cwd: dir,
    });
    expect(code).toBe(4);
    expect((JSON.parse(stdout) as Envelope).errors[0]?.code).toBe('flutter_not_found');
  });

  it('warns when the toolchain differs from the committed artifacts', async () => {
    const dir = fakeApp(tempDir());
    write(
      join(dir, '.helpwright/artifacts/manifest.json'),
      JSON.stringify({ toolchain: { dart: '3.11.5', flutter: '3.41.7' } }),
    );
    const r = await helpwright(dir, ['scan']);
    expect(r.envelope.warnings.map((w) => w.message)).toContain(
      'The committed artifacts were built with flutter 3.41.7; this scan uses 3.41.8. Symbols can resolve differently.',
    );
  });
});

describe('toolchainWarnings', () => {
  it('is silent without a manifest, with a matching one, or an unreadable one', () => {
    const dir = tempDir();
    const tc = { dart: '3.11.5', flutter: '3.41.8' };
    expect(toolchainWarnings(dir, tc)).toEqual([]);
    write(join(dir, '.helpwright/artifacts/manifest.json'), JSON.stringify({ toolchain: tc }));
    expect(toolchainWarnings(dir, tc)).toEqual([]);
    write(join(dir, '.helpwright/artifacts/manifest.json'), '{');
    expect(toolchainWarnings(dir, tc)).toEqual([]);
  });

  it('reports tools added or removed', () => {
    const dir = tempDir();
    write(
      join(dir, '.helpwright/artifacts/manifest.json'),
      JSON.stringify({ toolchain: { dart: '3.11.5' } }),
    );
    const [w] = toolchainWarnings(dir, { dart: '3.11.5', flutter: '3.41.8' });
    expect(w?.message).toContain('flutter (none); this scan uses 3.41.8');
  });
});

describe('helpwright prepare', () => {
  function recording(exitCodes: Record<string, number> = {}) {
    const calls: string[] = [];
    const runner: Runner = (program, args, cwd) => {
      const line = `${program.replace(sdkRoot, '<sdk>')} ${args.join(' ')} @${cwd}`;
      calls.push(line);
      return Promise.resolve(exitCodes[args.join(' ')] ?? 0);
    };
    const commands = COMMANDS.map((c) => (c.name === 'prepare' ? prepareCommand(() => runner) : c));
    return { calls, commands };
  }

  it('runs pub get, gen-l10n and build_runner, only for tools the app uses', async () => {
    const dir = fakeApp(tempDir(), {
      devDeps: { build_runner: '2.15.1' },
      files: { 'l10n.yaml': '', 'lib/l10n/app_en.arb': '{}' },
    });
    const { calls, commands } = recording();
    const r = await helpwright(dir, ['prepare'], commands);
    expect(calls).toEqual([
      `<sdk>/bin/flutter pub get @${dir}`,
      `<sdk>/bin/flutter gen-l10n @${dir}`,
      `<sdk>/bin/dart run build_runner build --delete-conflicting-outputs @${dir}`,
    ]);
    expect(r.envelope.data).toEqual({
      steps: [
        'flutter pub get',
        'flutter gen-l10n',
        'dart run build_runner build --delete-conflicting-outputs',
      ],
    });
    // Each step is printed before it runs, on stderr.
    expect(r.stderr).toBe(
      '$ flutter pub get\n$ flutter gen-l10n\n$ dart run build_runner build --delete-conflicting-outputs\n',
    );
  });

  it('runs dart run slang only while slang’s code is missing', async () => {
    const dir = fakeApp(tempDir(), {
      deps: { slang: '4.19.0' },
      files: { 'slang.yaml': 'input_directory: lib/i18n\n', 'lib/i18n/en.i18n.json': '{}' },
    });
    const { calls, commands } = recording();
    await helpwright(dir, ['prepare'], commands);
    expect(calls).toEqual([
      `<sdk>/bin/flutter pub get @${dir}`,
      `<sdk>/bin/dart run slang @${dir}`,
    ]);
    write(join(dir, 'lib/i18n/strings.g.dart'), '// generated\n');
    const again = recording();
    await helpwright(dir, ['prepare'], again.commands);
    expect(again.calls).toEqual([`<sdk>/bin/flutter pub get @${dir}`]);
  });

  it('runs only pub get for an app without l10n or codegen', async () => {
    const { calls, commands } = recording();
    await helpwright(fakeApp(tempDir()), ['prepare'], commands);
    expect(calls).toHaveLength(1);
  });

  it('stops on the first failing step', async () => {
    const dir = fakeApp(tempDir(), { devDeps: { build_runner: '2.15.1' } });
    const { calls, commands } = recording({ 'pub get': 69 });
    const r = await helpwright(dir, ['prepare'], commands);
    expect(r.code).toBe(1);
    expect(calls).toHaveLength(1);
    expect(r.envelope.errors[0]).toEqual({
      code: 'prepare_failed',
      message: '"flutter pub get" failed (exit code 69).',
      fix: 'Fix the problem shown in its output, then run: helpwright prepare',
    });
  });

  it('reports a program that fails to start', async () => {
    const runner: Runner = () => Promise.reject(new Error('spawn ENOENT'));
    const commands = COMMANDS.map((c) => (c.name === 'prepare' ? prepareCommand(() => runner) : c));
    const r = await helpwright(fakeApp(tempDir()), ['prepare'], commands);
    expect(r.envelope.errors[0]?.message).toBe('"flutter pub get" failed to start.');
  });

  it('fetches a pub workspace once, from its root', async () => {
    const dir = tempDir();
    write(
      join(dir, 'pubspec.yaml'),
      'name: ws\nenvironment:\n  sdk: ^3.11.0\nworkspace:\n  - a\n  - b\n',
    );
    fakeApp(join(dir, 'a'), { name: 'a', pubspec: { resolution: 'workspace' }, resolved: false });
    fakeApp(join(dir, 'b'), { name: 'b', pubspec: { resolution: 'workspace' }, resolved: false });
    const { calls, commands } = recording();
    await helpwright(dir, ['prepare'], commands);
    expect(calls).toEqual([`<sdk>/bin/flutter pub get @${dir}`]);
  });

  it('refuses to run with the wrong SDK (exit 4)', async () => {
    const dir = fakeApp(tempDir(), {
      pubspec: { environment: { sdk: '^3.11.0', flutter: '3.41.7' } },
    });
    const { calls, commands } = recording();
    const r = await helpwright(dir, ['prepare'], commands);
    expect(r.code).toBe(4);
    expect(calls).toEqual([]);
  });

  it('warns about what is still missing after the steps', async () => {
    const dir = fakeApp(tempDir(), { files: { 'lib/a.dart': "import 'gone.dart';\n" } });
    const { commands } = recording();
    const r = await helpwright(dir, ['prepare'], commands);
    expect(r.code).toBe(0);
    expect(r.envelope.warnings.map((w) => w.code)).toEqual(['referenced_file_missing']);
  });
});
