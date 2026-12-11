import { mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectApps } from '../src/dart/detect.ts';
import { readPubspec, readPubspecLock } from '../src/dart/pubspec.ts';
import { HelpwrightError } from '../src/output.ts';
import { fakeApp, tempDir, write } from './fake-project.ts';

function roots(dir: string) {
  const { apps, nested } = detectApps(dir);
  return { apps: apps.map((a) => a.root), nested };
}

function thrown(fn: () => unknown): HelpwrightError {
  try {
    fn();
  } catch (err) {
    if (err instanceof HelpwrightError) return err;
    throw err;
  }
  throw new Error('expected a HelpwrightError');
}

describe('pubspec', () => {
  it('reads the fields detection uses', () => {
    const dir = fakeApp(tempDir(), {
      deps: { go_router: '14.2.0' },
      devDeps: { build_runner: '2.15.1' },
      pubspec: { environment: { sdk: '^3.11.0', flutter: 3.41 }, flutter: { generate: true } },
    });
    expect(readPubspec(dir)).toEqual({
      name: 'demo_app',
      version: '1.0.0',
      sdkConstraint: '^3.11.0',
      flutterConstraint: '3.41',
      dependencies: ['flutter', 'go_router'],
      devDependencies: ['build_runner'],
      usesFlutter: true,
      isPlugin: false,
      flutterGenerate: true,
      inWorkspace: false,
      workspace: [],
      assets: [],
    });
  });

  it('reads flutter assets, as paths or { path, flavors } entries', () => {
    const dir = fakeApp(tempDir(), {
      pubspec: {
        flutter: {
          assets: ['assets/images/', { path: 'assets/i18n/', flavors: ['prod'] }, 42, { x: 1 }],
        },
      },
    });
    expect(readPubspec(dir).assets).toEqual(['assets/images/', 'assets/i18n/', '42']);
  });

  it('reads the lock, sorted by name', () => {
    const dir = fakeApp(tempDir(), { deps: { zeta: '1.0.0', alpha: '2.0.0' } });
    expect(readPubspecLock(dir)?.packages.map((p) => `${p.name} ${p.version} ${p.source}`)).toEqual(
      ['alpha 2.0.0 hosted', 'flutter 0.0.0 sdk', 'zeta 1.0.0 hosted'],
    );
  });

  it('returns null without a lock', () => {
    expect(readPubspecLock(fakeApp(tempDir(), { resolved: false }))).toBeNull();
  });

  it('rejects a pubspec without a name, and broken YAML, with a fix', () => {
    const dir = tempDir();
    write(join(dir, 'pubspec.yaml'), 'version: 1.0.0\n');
    expect(thrown(() => readPubspec(dir)).code).toBe('invalid_pubspec');
    write(join(dir, 'pubspec.yaml'), 'name: [unclosed\n');
    const err = thrown(() => readPubspec(dir));
    expect(err.code).toBe('invalid_yaml');
    expect(err.fix).toContain('pubspec.yaml');
  });
});

describe('detectApps', () => {
  it('finds a single app at the root', () => {
    expect(roots(fakeApp(tempDir()))).toEqual({ apps: ['.'], nested: [] });
  });

  it('accepts flavor entry points (lib/main_development.dart)', () => {
    const dir = tempDir();
    fakeApp(dir, { files: { 'lib/main_development.dart': 'void main() {}\n' } });
    expect(roots(dir).apps).toEqual(['.']);
  });

  it('finds several apps in a monorepo, and skips libraries, plugins and pure Dart packages', () => {
    const dir = tempDir();
    write(join(dir, 'pubspec.yaml'), 'name: repo\nenvironment:\n  sdk: ^3.11.0\n');
    fakeApp(join(dir, 'apps', 'mobile'), { name: 'mobile' });
    fakeApp(join(dir, 'apps', 'admin'), { name: 'admin' });
    // A Flutter library: no entry point.
    write(
      join(dir, 'packages', 'ui', 'pubspec.yaml'),
      'name: ui\ndependencies:\n  flutter:\n    sdk: flutter\n',
    );
    // A plugin with a main.dart is still not an app.
    fakeApp(join(dir, 'packages', 'camera'), {
      name: 'camera',
      pubspec: { flutter: { plugin: {} } },
    });
    // Pure Dart.
    write(join(dir, 'packages', 'api', 'pubspec.yaml'), 'name: api\n');
    write(join(dir, 'packages', 'api', 'lib', 'main.dart'), 'void main() {}\n');
    expect(roots(dir)).toEqual({ apps: ['apps/admin', 'apps/mobile'], nested: [] });
  });

  it('leaves out apps nested inside another app (a showcase), but lists them', () => {
    const dir = fakeApp(tempDir());
    fakeApp(join(dir, 'packages', 'ui', 'showcase'), { name: 'showcase', resolved: false });
    fakeApp(join(dir, 'example'), { name: 'example' });
    expect(roots(dir)).toEqual({ apps: ['.'], nested: ['example', 'packages/ui/showcase'] });
  });

  it('skips build output, hidden folders, node_modules, Pods and symlinks', () => {
    const dir = tempDir();
    fakeApp(join(dir, 'app'));
    for (const skipped of ['build', '.dart_tool', 'node_modules', 'ios/Pods']) {
      fakeApp(join(dir, 'app', skipped, 'x'), { name: 'x' });
    }
    mkdirSync(join(dir, 'links'));
    symlinkSync(join(dir, 'app'), join(dir, 'links', 'app_link'));
    expect(roots(dir)).toEqual({ apps: ['app'], nested: [] });
  });

  it('resolves a pub workspace member from the workspace root', () => {
    const dir = tempDir();
    write(
      join(dir, 'pubspec.yaml'),
      'name: ws\nenvironment:\n  sdk: ^3.11.0\nworkspace:\n  - apps/mobile\n',
    );
    fakeApp(join(dir, 'apps', 'mobile'), { pubspec: { resolution: 'workspace' }, resolved: false });
    const [app] = detectApps(dir).apps;
    expect(app?.resolutionDir).toBe(dir);
  });

  it('fails when a workspace member has no workspace root', () => {
    const dir = tempDir();
    fakeApp(join(dir, 'm'), { pubspec: { resolution: 'workspace' } });
    expect(thrown(() => detectApps(dir)).code).toBe('workspace_root_not_found');
  });

  it('fails with a fix when there is no app', () => {
    const err = thrown(() => detectApps(tempDir()));
    expect(err.code).toBe('no_app');
    expect(err.fix).toMatch(/app's folder/);
  });

  it('is deterministic', () => {
    const dir = tempDir();
    for (const n of ['b', 'a', 'c']) fakeApp(join(dir, n), { name: n });
    expect(roots(dir)).toEqual(roots(dir));
    expect(roots(dir).apps).toEqual(['a', 'b', 'c']);
  });
});
