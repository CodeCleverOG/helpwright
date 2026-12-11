import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import rootPkg from '../package.json' with { type: 'json' };
import cliPkg from '../packages/cli/package.json' with { type: 'json' };
import { tempDir, write } from '../packages/cli/test/fake-project.ts';
import { NODE_VERSION } from './pinned-node.ts';
import {
  bundledPackageDirs,
  checkSameDart,
  cliBundleInputs,
  dartPackageNotices,
  dartSdkNotice,
  licenseTexts,
  nodeNotice,
  nonDevClosure,
  npmNotice,
  npmNotices,
  packageRoots,
  parsePubDeps,
  renderNotices,
  type Notice,
  type PubDeps,
  type Section,
} from './third-party-notices.ts';

const ROOT = join(import.meta.dirname, '..');
const NODE_LICENSE = 'Node.js is licensed for use as follows:\n\nMIT, and the rest of it.\n';

/** A package folder with a package.json and the given files. */
function npmPackage(
  root: string,
  dir: string,
  manifest: Record<string, unknown>,
  files: Record<string, string> = {},
): void {
  write(join(root, dir, 'package.json'), JSON.stringify(manifest));
  for (const [name, text] of Object.entries(files)) write(join(root, dir, name), text);
}

describe('bundledPackageDirs', () => {
  it('cuts a pnpm store path at the last node_modules', () => {
    expect(
      bundledPackageDirs(['node_modules/.pnpm/zod@4.6.7/node_modules/zod/v4/core/util.js']),
    ).toEqual(['node_modules/.pnpm/zod@4.6.7/node_modules/zod']);
  });

  it('takes a plain node_modules path', () => {
    expect(bundledPackageDirs(['node_modules/left-pad/index.js'])).toEqual([
      'node_modules/left-pad',
    ]);
  });

  it('keeps both segments of a scoped package', () => {
    expect(bundledPackageDirs(['node_modules/@scope/pkg/lib/a.js'])).toEqual([
      'node_modules/@scope/pkg',
    ]);
  });

  it('gives the same folders for backslash paths', () => {
    expect(
      bundledPackageDirs([
        'node_modules\\.pnpm\\zod@4.6.7\\node_modules\\zod\\v4\\core\\util.js',
        'node_modules\\@scope\\pkg\\a.js',
      ]),
    ).toEqual(['node_modules/.pnpm/zod@4.6.7/node_modules/zod', 'node_modules/@scope/pkg']);
  });

  it('gives nothing for the workspace’s own code', () => {
    expect(bundledPackageDirs(['packages/core/src/index.ts', 'packages/cli/src/bin.ts'])).toEqual(
      [],
    );
    expect(bundledPackageDirs([])).toEqual([]);
  });

  it('gives one folder for the many files of a package', () => {
    expect(
      bundledPackageDirs([
        'node_modules/a/one.js',
        'node_modules/a/lib/two.js',
        'node_modules/a/x',
      ]),
    ).toEqual(['node_modules/a']);
  });

  it('gives two folders for two versions of one package', () => {
    expect(
      bundledPackageDirs([
        'node_modules/.pnpm/a@2.0.0/node_modules/a/i.js',
        'node_modules/.pnpm/a@1.0.0/node_modules/a/i.js',
      ]),
    ).toEqual([
      'node_modules/.pnpm/a@1.0.0/node_modules/a',
      'node_modules/.pnpm/a@2.0.0/node_modules/a',
    ]);
  });
});

describe('licenseTexts', () => {
  it.each(['LICENSE', 'LICENCE', 'LICENSE.md', 'LICENSE.txt', 'LICENSE-MIT', 'COPYING', 'NOTICE'])(
    'finds %s',
    (name) => {
      const dir = tempDir();
      write(join(dir, name), 'the text\n');
      expect(licenseTexts(dir, 'a@1.0.0')).toEqual(['the text']);
    },
  );

  it('finds the files whatever their case', () => {
    const dir = tempDir();
    write(join(dir, 'license.md'), 'lower');
    expect(licenseTexts(dir, 'a@1.0.0')).toEqual(['lower']);
  });

  it('returns two files sorted by name', () => {
    const dir = tempDir();
    write(join(dir, 'NOTICE'), 'notice text');
    write(join(dir, 'LICENSE'), 'license text');
    expect(licenseTexts(dir, 'a@1.0.0')).toEqual(['license text', 'notice text']);
  });

  it('turns CRLF into LF', () => {
    const dir = tempDir();
    write(join(dir, 'LICENSE'), 'one\r\ntwo\r\n');
    expect(licenseTexts(dir, 'a@1.0.0')).toEqual(['one\ntwo']);
  });

  it('keeps non-English text', () => {
    const dir = tempDir();
    write(join(dir, 'LICENSE'), 'Urheberrecht © Müller — 版权所有\n');
    expect(licenseTexts(dir, 'a@1.0.0')).toEqual(['Urheberrecht © Müller — 版权所有']);
  });

  it('throws naming the package when there is no license file', () => {
    const dir = tempDir();
    write(join(dir, 'README.md'), 'MIT licensed, says the readme');
    write(join(dir, 'package.json'), '{"license":"MIT"}');
    expect(() => licenseTexts(dir, 'left-pad@1.3.0')).toThrow(/left-pad@1\.3\.0/);
    expect(() => licenseTexts(dir, 'left-pad@1.3.0')).toThrow(/no license file/);
  });

  it('throws naming the package when its folder does not exist', () => {
    expect(() => licenseTexts(join(tempDir(), 'gone'), 'a@1.0.0')).toThrow(/a@1\.0\.0/);
  });

  it('does not take a folder or an empty file for a license', () => {
    const dir = tempDir();
    write(join(dir, 'LICENSE', 'inner.txt'), 'inside a folder named LICENSE');
    write(join(dir, 'COPYING'), '\n');
    expect(() => licenseTexts(dir, 'a@1.0.0')).toThrow(/a@1\.0\.0/);
  });
});

describe('npmNotice', () => {
  it('takes the identifier from a string license field', () => {
    const root = tempDir();
    npmPackage(
      root,
      'node_modules/a',
      { name: 'a', version: '1.2.3', license: 'ISC' },
      { LICENSE: 'isc' },
    );
    expect(npmNotice(root, 'node_modules/a')).toEqual({
      name: 'a',
      version: '1.2.3',
      license: 'ISC',
      texts: ['isc'],
    });
  });

  it('gives no identifier for an object or a missing field', () => {
    const root = tempDir();
    npmPackage(
      root,
      'node_modules/a',
      { name: 'a', version: '1.0.0', license: { type: 'MIT', url: 'https://example.com' } },
      { LICENSE: 'text' },
    );
    npmPackage(root, 'node_modules/b', { name: 'b', version: '1.0.0' }, { LICENSE: 'text' });
    expect(npmNotice(root, 'node_modules/a')).not.toHaveProperty('license');
    expect(npmNotice(root, 'node_modules/b')).not.toHaveProperty('license');
  });

  it('throws naming name@version when the package has no license file', () => {
    const root = tempDir();
    npmPackage(root, 'node_modules/a', { name: 'a', version: '1.2.3', license: 'MIT' });
    expect(() => npmNotice(root, 'node_modules/a')).toThrow(/a@1\.2\.3/);
  });

  it('throws when package.json has no name or version', () => {
    const root = tempDir();
    npmPackage(root, 'node_modules/a', { license: 'MIT' }, { LICENSE: 'text' });
    expect(() => npmNotice(root, 'node_modules/a')).toThrow(/node_modules\/a/);
  });

  it('lists a package once per name and version', () => {
    const root = tempDir();
    const manifest = { name: 'a', version: '1.0.0' };
    npmPackage(root, 'node_modules/.pnpm/a@1.0.0_x/node_modules/a', manifest, { LICENSE: 'text' });
    npmPackage(root, 'node_modules/.pnpm/a@1.0.0_y/node_modules/a', manifest, { LICENSE: 'text' });
    expect(
      npmNotices(root, [
        'node_modules/.pnpm/a@1.0.0_x/node_modules/a',
        'node_modules/.pnpm/a@1.0.0_y/node_modules/a',
      ]),
    ).toHaveLength(1);
  });
});

describe('nodeNotice', () => {
  it('reads the LICENSE of the Node folder', () => {
    const nodeDir = tempDir();
    write(join(nodeDir, 'LICENSE'), NODE_LICENSE.replaceAll('\n', '\r\n'));
    const notice = nodeNotice(nodeDir);
    expect(notice.name).toBe('Node.js');
    expect(notice.version).toBe(NODE_VERSION);
    expect(notice.texts).toEqual([NODE_LICENSE.trimEnd()]);
    expect(notice.note).toContain('built into helpwright');
  });

  it('throws naming Node.js and its version when LICENSE is missing', () => {
    expect(() => nodeNotice(tempDir())).toThrow(`Node.js ${NODE_VERSION}`);
  });
});

describe('renderNotices', () => {
  const alpha: Notice = { name: 'alpha', version: '1.0.0', license: 'MIT', texts: ['alpha text'] };
  const alpha2: Notice = { name: 'alpha', version: '2.0.0', texts: ['alpha 2 text'] };
  const beta: Notice = { name: 'beta', version: '0.1.0', texts: ['one', 'two'] };
  const runtime: Notice = { name: 'Runtime', version: '9', note: 'the runtime', texts: ['rt'] };
  const section = (packages: Notice[]): Section => ({
    program: 'prog',
    description: 'a program',
    packages,
    runtime,
  });

  it('is the same text twice, and for reversed input', () => {
    const forward = renderNotices('1.2.3', [section([alpha, alpha2, beta])]);
    expect(renderNotices('1.2.3', [section([alpha, alpha2, beta])])).toBe(forward);
    expect(renderNotices('1.2.3', [section([beta, alpha2, alpha])])).toBe(forward);
  });

  it('sorts by name then version and ends the section with the runtime', () => {
    const text = renderNotices('1.2.3', [section([beta, alpha2, alpha])]);
    const order = ['alpha 1.0.0', 'alpha 2.0.0', 'beta 0.1.0', 'Runtime 9'].map((h) =>
      text.indexOf(h),
    );
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('states the identifier only when there is one, and separates the texts', () => {
    const text = renderNotices('1.2.3', [section([alpha, beta])]);
    expect(text).toContain('alpha 1.0.0 (MIT)');
    expect(text).toContain('\nbeta 0.1.0\n');
    expect(text).toContain('one\n\ntwo');
    expect(text).toContain('the runtime');
  });

  it('names the version and the license of Helpwright itself', () => {
    const text = renderNotices('1.2.3', [section([])]);
    expect(text.startsWith('Third-party notices for Helpwright 1.2.3\n')).toBe(true);
    expect(text).toContain('Apache License 2.0');
    expect(text).toContain('prog (a program)');
  });

  it('uses LF only and ends with exactly one newline', () => {
    const text = renderNotices('1.2.3', [section([alpha, beta])]);
    expect(text).not.toContain('\r');
    expect(text.endsWith('rt\n')).toBe(true);
    expect(text.endsWith('\n\n')).toBe(false);
  });
});

describe('the helpwright section from the real bundle', () => {
  it('lists the bundled packages and the Node runtime, and nothing else', async () => {
    const dirs = bundledPackageDirs(await cliBundleInputs());
    const packages = npmNotices(ROOT, dirs);
    const names = packages.map((p) => p.name);
    expect(names).toContain('yaml');
    expect(names).toContain('zod');
    for (const dev of ['esbuild', 'vitest', 'typescript', 'eslint', 'prettier']) {
      expect(names).not.toContain(dev);
    }
    expect(names.filter((n) => n.startsWith('@helpwright/'))).toEqual([]);
    for (const p of packages) {
      expect(p.texts.length).toBeGreaterThan(0);
      if (p.name === 'yaml') expect(p.license).toBe('ISC');
      if (p.name === 'zod') expect(p.license).toBe('MIT');
    }

    const nodeDir = tempDir();
    write(join(nodeDir, 'LICENSE'), NODE_LICENSE);
    const text = renderNotices(cliPkg.version, [
      {
        program: 'helpwright',
        description: 'the command-line program',
        packages,
        runtime: nodeNotice(nodeDir),
      },
    ]);
    const order = ['\nyaml ', '\nzod ', `\nNode.js ${NODE_VERSION}\n`].map((h) => text.indexOf(h));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text).toContain('Node.js is licensed for use as follows:');
    expect(text).not.toContain(nodeDir);
    expect(text).not.toContain(ROOT);
    expect(text).not.toContain('\r');
    expect(text.endsWith('\n')).toBe(true);
  });
});

/** A package as `dart pub deps --json` prints it: hosted, and `transitive` unless it is the root. */
function pubPackage(name: string, deps: string[] = [], version = '1.0.0') {
  return {
    name,
    version,
    kind: 'transitive',
    source: 'hosted',
    dependencies: deps,
    directDependencies: deps,
  };
}

/** An answer shaped like the helper's own: dev dependencies in the root's `dependencies` only. */
function helperAnswer() {
  return {
    root: 'helpwright_dart_helper',
    packages: [
      {
        name: 'helpwright_dart_helper',
        version: '0.1.0',
        kind: 'root',
        source: 'root',
        dependencies: ['analyzer', 'crypto', 'path', 'lints', 'test'],
        directDependencies: ['analyzer', 'crypto', 'path'],
        devDependencies: ['lints', 'test'],
      },
      pubPackage('analyzer', ['crypto', 'meta', 'path'], '14.5.0'),
      pubPackage('crypto', ['typed_data'], '3.0.8'),
      pubPackage('typed_data', [], '1.4.0'),
      pubPackage('meta', [], '1.19.0'),
      pubPackage('path', [], '1.9.1'),
      pubPackage('lints', [], '6.1.0'),
      pubPackage('test', ['path', 'shelf'], '1.33.0'),
      pubPackage('shelf', ['path'], '1.4.2'),
    ],
  };
}

/** A pub cache folder with a LICENSE for every given package, and a `package_config.json` for it. */
function pubCache(
  root: string,
  packages: { name: string; version: string }[],
  rootUri: (folder: string) => string,
): string {
  const configPath = join(root, 'app', '.dart_tool', 'package_config.json');
  const entries = packages.map(({ name, version }) => {
    const folder = join(root, 'cache', `${name}-${version}`);
    write(join(folder, 'LICENSE'), `Copyright, the ${name} authors.\n`);
    return { name, rootUri: rootUri(folder), packageUri: 'lib/' };
  });
  write(configPath, JSON.stringify({ configVersion: 2, packages: entries }));
  return configPath;
}

describe('parsePubDeps', () => {
  it('reads the shape of the answer', () => {
    const deps = parsePubDeps(JSON.stringify(helperAnswer()));
    expect(deps.root).toBe('helpwright_dart_helper');
    expect(deps.packages.map((p) => p.name)).toContain('analyzer');
  });

  it('stops on output that is not JSON', () => {
    expect(() => parsePubDeps('Resolving dependencies...')).toThrow(/did not print JSON/);
    expect(() => parsePubDeps('')).toThrow(/did not print JSON/);
  });

  it('stops on JSON of another shape', () => {
    expect(() => parsePubDeps('null')).toThrow(/root/);
    expect(() => parsePubDeps('{"root":"a"}')).toThrow(/packages/);
  });

  it('stops on a package without directDependencies, naming it', () => {
    const answer = { root: 'a', packages: [{ name: 'a', version: '1.0.0' }] };
    expect(() => parsePubDeps(JSON.stringify(answer))).toThrow(/gives a no directDependencies/);
  });

  it('stops on a package without a version', () => {
    const answer = { root: 'a', packages: [{ name: 'a', directDependencies: [] }] };
    expect(() => parsePubDeps(JSON.stringify(answer))).toThrow(/name or version/);
  });
});

describe('nonDevClosure', () => {
  const deps = (root: string, packages: ReturnType<typeof pubPackage>[]): PubDeps => ({
    root,
    packages: [
      pubPackage(
        root,
        packages.map((p) => p.name),
      ),
      ...packages,
    ],
  });

  it('follows the root’s directDependencies and leaves out what only dev dependencies pull in', () => {
    const closure = nonDevClosure(parsePubDeps(JSON.stringify(helperAnswer())));
    expect(closure.map((p) => p.name)).toEqual([
      'analyzer',
      'crypto',
      'meta',
      'path',
      'typed_data',
    ]);
  });

  it('gives a package reached twice once', () => {
    const closure = nonDevClosure({
      root: 'r',
      packages: [
        pubPackage('r', ['a', 'b']),
        pubPackage('a', ['shared']),
        pubPackage('b', ['shared']),
        pubPackage('shared'),
      ],
    });
    expect(closure.map((p) => p.name)).toEqual(['a', 'b', 'shared']);
  });

  it('ends on a cycle', () => {
    const closure = nonDevClosure({
      root: 'r',
      packages: [pubPackage('r', ['a']), pubPackage('a', ['b']), pubPackage('b', ['a'])],
    });
    expect(closure.map((p) => p.name)).toEqual(['a', 'b']);
  });

  it('gives an empty list for a root with no dependencies', () => {
    expect(nonDevClosure(deps('r', []))).toEqual([]);
  });

  it('throws naming the root when its entry is missing', () => {
    expect(() => nonDevClosure({ root: 'my_root', packages: [pubPackage('a')] })).toThrow(
      /my_root/,
    );
    expect(() => nonDevClosure({ root: 'my_root', packages: [] })).toThrow(/my_root/);
  });

  it('throws naming a dependency that is not among the packages', () => {
    expect(() => nonDevClosure({ root: 'r', packages: [pubPackage('r', ['ghost'])] })).toThrow(
      /ghost/,
    );
  });
});

describe('packageRoots', () => {
  it('resolves an absolute file URI and a relative one against the config file', () => {
    const root = tempDir();
    const configPath = join(root, 'app', '.dart_tool', 'package_config.json');
    const absolute = join(root, 'cache', 'path-1.9.1');
    write(
      configPath,
      JSON.stringify({
        configVersion: 2,
        packages: [
          { name: 'path', rootUri: pathToFileURL(absolute).href, packageUri: 'lib/' },
          { name: 'helper', rootUri: '../', packageUri: 'lib/' },
          { name: 'vendored', rootUri: '../../vendor/v/', packageUri: 'lib/' },
        ],
      }),
    );
    const roots = packageRoots(configPath);
    expect(roots.get('path')).toBe(absolute);
    expect(roots.get('helper')).toBe(join(root, 'app') + '/');
    expect(roots.get('vendored')).toBe(join(root, 'vendor', 'v') + '/');
  });

  it('throws when the config is not JSON or missing', () => {
    const root = tempDir();
    write(join(root, 'package_config.json'), 'not json');
    expect(() => packageRoots(join(root, 'package_config.json'))).toThrow(/not JSON/);
    expect(() => packageRoots(join(root, 'absent.json'))).toThrow(/not JSON/);
  });

  it('throws when the config has no package list', () => {
    const root = tempDir();
    write(join(root, 'package_config.json'), '{"configVersion":2}');
    expect(() => packageRoots(join(root, 'package_config.json'))).toThrow(/packages/);
  });
});

describe('dartPackageNotices', () => {
  const deps = parsePubDeps(JSON.stringify(helperAnswer()));

  it('gives the closure with its license texts and no identifier', () => {
    const root = tempDir();
    const configPath = pubCache(
      root,
      deps.packages.map(({ name, version }) => ({ name, version })),
      (folder) => pathToFileURL(folder).href,
    );
    const notices = dartPackageNotices(deps, configPath);
    expect(notices.map((n) => `${n.name} ${n.version}`)).toEqual([
      'analyzer 14.5.0',
      'crypto 3.0.8',
      'meta 1.19.0',
      'path 1.9.1',
      'typed_data 1.4.0',
    ]);
    expect(notices[0]?.texts).toEqual(['Copyright, the analyzer authors.']);
    for (const notice of notices) expect(notice).not.toHaveProperty('license');
  });

  it('throws naming a closure package that is not in package_config.json', () => {
    const root = tempDir();
    const configPath = pubCache(
      root,
      [{ name: 'analyzer', version: '14.5.0' }],
      (f) => pathToFileURL(f).href,
    );
    expect(() => dartPackageNotices(deps, configPath)).toThrow(/crypto@3\.0\.8/);
  });

  it('throws naming a package whose folder has no license file', () => {
    const root = tempDir();
    const everyone = deps.packages.map(({ name, version }) => ({ name, version }));
    const configPath = pubCache(root, everyone, (f) => pathToFileURL(f).href);
    write(join(root, 'cache', 'path-1.9.1', 'LICENSE'), '');
    expect(() => dartPackageNotices(deps, configPath)).toThrow(/path@1\.9\.1/);
  });

  it('throws naming a package whose folder is gone', () => {
    const root = tempDir();
    const configPath = pubCache(
      root,
      [{ name: 'analyzer', version: '14.5.0' }],
      () => pathToFileURL(join(root, 'nowhere')).href,
    );
    const one = { root: 'r', packages: [pubPackage('r', ['analyzer']), pubPackage('analyzer')] };
    expect(() => dartPackageNotices(one, configPath)).toThrow(/analyzer@1\.0\.0/);
  });
});

describe('dartSdkNotice', () => {
  it.each([undefined, ''])('says to set DART_HOME when it is %j', (value) => {
    expect(() => dartSdkNotice(value)).toThrow(/set DART_HOME/);
  });

  it('throws when the folder has no LICENSE or no version', () => {
    const noLicense = tempDir();
    write(join(noLicense, 'version'), '3.11.5\n');
    expect(() => dartSdkNotice(noLicense)).toThrow(/DART_HOME/);
    const noVersion = tempDir();
    write(join(noVersion, 'LICENSE'), 'Copyright 2012, the Dart project authors.\n');
    expect(() => dartSdkNotice(noVersion)).toThrow(/DART_HOME/);
  });

  it('gives the SDK’s version and license, and the note with the link', () => {
    const home = tempDir();
    write(join(home, 'version'), '3.11.5\n');
    write(join(home, 'LICENSE'), 'Copyright 2012, the Dart project authors.\r\n');
    const notice = dartSdkNotice(home);
    expect(notice.name).toBe('Dart SDK');
    expect(notice.version).toBe('3.11.5');
    expect(notice.texts).toEqual(['Copyright 2012, the Dart project authors.']);
    expect(notice.note).toContain('https://github.com/dart-lang/sdk/tree/3.11.5');
    expect(notice.note).toContain('does not list one by one');
  });
});

describe('checkSameDart', () => {
  const output = (version: string) =>
    `Dart SDK version: ${version} (stable) (Tue Apr 21 00:00:00 2026 +0000) on "macos_arm64"\n`;
  const check = (versionOutput: string, dartHomeVersion: string) => () => {
    checkSameDart(versionOutput, dartHomeVersion);
  };

  it('passes when the dart on PATH is the version in DART_HOME', () => {
    expect(check(output('3.11.5'), '3.11.5')).not.toThrow();
    expect(check(output('3.12.0-12.0.dev'), '3.12.0-12.0.dev')).not.toThrow();
  });

  it('stops, naming both versions, when DART_HOME holds another SDK', () => {
    const home = tempDir();
    write(join(home, 'version'), '3.9.0\n');
    write(join(home, 'LICENSE'), 'Copyright 2012, the Dart project authors.\n');
    const { version } = dartSdkNotice(home);
    expect(check(output('3.11.5'), version)).toThrow(
      'the dart on PATH (3.11.5) is not the Dart SDK in DART_HOME (3.9.0)',
    );
  });

  it('takes no version that only starts the same', () => {
    expect(check(output('3.11.50'), '3.11.5')).toThrow(/DART_HOME \(3\.11\.5\)/);
  });

  it('stops, quoting the output, when dart --version prints no SDK version', () => {
    expect(check('flutter: command not found\n', '3.11.5')).toThrow(
      /printed "flutter: command not found"/,
    );
  });
});

describe('the helper section end to end', () => {
  it('lists the closure and the SDK, and the whole file is the same bytes twice', () => {
    const root = tempDir();
    const deps = parsePubDeps(JSON.stringify(helperAnswer()));
    const configPath = pubCache(
      root,
      deps.packages.map(({ name, version }) => ({ name, version })),
      (folder) => pathToFileURL(folder).href,
    );
    const home = tempDir();
    write(join(home, 'version'), '3.11.5\n');
    write(join(home, 'LICENSE'), 'Copyright 2012, the Dart project authors.\n');
    const nodeDir = tempDir();
    write(join(nodeDir, 'LICENSE'), NODE_LICENSE);
    const zod: Notice = { name: 'zod', version: '4.0.0', license: 'MIT', texts: ['zod text'] };

    const render = (): string =>
      renderNotices(cliPkg.version, [
        {
          program: 'helpwright',
          description: 'the command-line program',
          packages: [zod],
          runtime: nodeNotice(nodeDir),
        },
        {
          program: 'helpwright_dart_helper',
          description: 'the Dart analyzer helper',
          packages: dartPackageNotices(deps, configPath),
          runtime: dartSdkNotice(home),
        },
      ]);
    const text = render();
    expect(render()).toBe(text);

    const helper = text.slice(text.indexOf('helpwright_dart_helper (the Dart analyzer helper)'));
    for (const heading of ['\nanalyzer 14.5.0\n', '\ncrypto 3.0.8\n', '\npath 1.9.1\n']) {
      expect(helper).toContain(heading);
    }
    for (const dev of ['\ntest ', '\nlints ', '\nshelf ']) expect(text).not.toContain(dev);
    expect(helper.indexOf('\ntyped_data 1.4.0\n')).toBeLessThan(
      helper.indexOf('\nDart SDK 3.11.5\n'),
    );
    expect(text.indexOf('\nzod 4.0.0 (MIT)\n')).toBeLessThan(
      text.indexOf('helpwright_dart_helper ('),
    );
    expect(text).not.toContain(root);
    expect(text).not.toContain(home);
    expect(text).not.toContain('\r');
    expect(text.endsWith('\n')).toBe(true);
    expect(text.endsWith('\n\n')).toBe(false);
  });
});

describe('the scripts', () => {
  it('registers pnpm notices', () => {
    expect(rootPkg.scripts.notices).toBe('node scripts/third-party-notices.ts');
  });
});
