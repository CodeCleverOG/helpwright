/**
 * Writes `dist/THIRD-PARTY-NOTICES`: the licenses of what the two release programs bundle.
 *
 * - `helpwright`: every npm package esbuild puts into the bundle (read from esbuild's metafile, so
 *   devDependencies and the workspace's own packages never appear), each with the license files
 *   from its folder in `node_modules`, then the pinned Node.js runtime the binary embeds.
 * - `helpwright_dart_helper`: every package in the helper's non-dev dependency closure (from
 *   `dart pub deps --json`), each with the license files from the pub cache, then the Dart SDK the
 *   helper is compiled with (`DART_HOME`).
 *
 * The file is generated, never edited by hand, and is the same bytes for the same inputs: no date,
 * path or host name. A missing license file stops the script with the package's name and writes
 * nothing: a gap, never a guess. CI and the release build run it (`pnpm notices`).
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { TOOL_NAME } from '../packages/core/src/index.ts';
import { HELPER_NAME } from '../packages/cli/src/dart/helper.ts';
import cliPkg from '../packages/cli/package.json' with { type: 'json' };
import { HELPER_DIR, dart } from './build-helper.ts';
import { cliBundleOptions } from './bundle.ts';
import { NODE_VERSION, pinnedNodeDir } from './pinned-node.ts';

const ROOT = join(import.meta.dirname, '..');
const OUT_FILE = join(ROOT, 'dist', 'THIRD-PARTY-NOTICES');

/** One third-party component: what it is called and the license texts it ships. */
export interface Notice {
  name: string;
  version: string;
  /** Only what the package's own `package.json` states as a string; never worked out from a text. */
  license?: string;
  note?: string;
  texts: string[];
}

/** The notices of one program: its packages, then the runtime built into it. */
export interface Section {
  /** The program's file name. */
  program: string;
  /** What the program is, in a few words. */
  description: string;
  packages: Notice[];
  runtime: Notice;
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The package folders behind esbuild's metafile input keys: the path up to and including the
 * package name after the last `node_modules/`. Keys with no `node_modules/` are the workspace's own
 * code and give nothing. Unique and sorted.
 */
export function bundledPackageDirs(inputs: string[]): string[] {
  const marker = 'node_modules/';
  const dirs = new Set<string>();
  for (const input of inputs) {
    const path = input.replaceAll('\\', '/');
    const at = path.lastIndexOf(marker);
    if (at < 0) continue;
    const [first, second] = path.slice(at + marker.length).split('/');
    if (!first) continue;
    const name = first.startsWith('@') ? `${first}/${second ?? ''}` : first;
    dirs.add(path.slice(0, at + marker.length) + name);
  }
  return [...dirs].sort(compare);
}

/** A license file's name: LICENSE, LICENCE, COPYING or NOTICE, bare or with an extension or suffix. */
const LICENSE_FILE = /^(licen[cs]e|copying|notice)([.-].*)?$/i;

/**
 * The text of every license file in a folder, sorted by file name, with LF line endings. `label`
 * names the package in the error when there is none: no license is ever derived from another file.
 */
export function licenseTexts(dir: string, label: string): string[] {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    throw new Error(`the folder of ${label} cannot be read`);
  }
  const names = entries
    .filter((e) => e.isFile() && LICENSE_FILE.test(e.name))
    .map((e) => e.name)
    .sort(compare);
  const texts = names
    .map((name) => readFileSync(join(dir, name), 'utf8').replaceAll('\r\n', '\n').trimEnd())
    .filter((text) => text !== '');
  if (texts.length === 0) throw new Error(`no license file found for ${label}`);
  return texts;
}

/** The notice of an npm package folder (`dir` is relative to `root`, or absolute). */
export function npmNotice(root: string, dir: string): Notice {
  const folder = join(root, dir);
  const pkg = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as {
    name?: unknown;
    version?: unknown;
    license?: unknown;
  };
  if (typeof pkg.name !== 'string' || typeof pkg.version !== 'string') {
    throw new Error(`package.json in ${dir} has no name or version`);
  }
  return {
    name: pkg.name,
    version: pkg.version,
    ...(typeof pkg.license === 'string' ? { license: pkg.license } : {}),
    texts: licenseTexts(folder, `${pkg.name}@${pkg.version}`),
  };
}

/** The notices of the package folders, once per name and version. */
export function npmNotices(root: string, dirs: string[]): Notice[] {
  const notices = new Map<string, Notice>();
  for (const dir of dirs) {
    const notice = npmNotice(root, dir);
    const key = `${notice.name}@${notice.version}`;
    if (!notices.has(key)) notices.set(key, notice);
  }
  return [...notices.values()];
}

/** The input files esbuild reads for the CLI bundle, keyed by path relative to the repository. */
export async function cliBundleInputs(): Promise<string[]> {
  const result = await build({
    ...cliBundleOptions(join(ROOT, 'dist', 'build', `${TOOL_NAME}.cjs`)),
    write: false,
    metafile: true,
    logLevel: 'silent',
  });
  return Object.keys(result.metafile.inputs);
}

/** The Node.js runtime built into `helpwright`: the `LICENSE` at the root of the pinned build. */
export function nodeNotice(nodeDir: string): Notice {
  const label = `Node.js ${NODE_VERSION}`;
  let text: string;
  try {
    text = readFileSync(join(nodeDir, 'LICENSE'), 'utf8').replaceAll('\r\n', '\n').trimEnd();
  } catch {
    throw new Error(`no license file found for ${label}`);
  }
  return {
    name: 'Node.js',
    version: NODE_VERSION,
    note:
      `The runtime built into ${TOOL_NAME}. Its license text below also lists the code ` +
      'that Node.js itself bundles.',
    texts: [text],
  };
}

/** One package of `dart pub deps --json`. */
export interface PubPackage {
  name: string;
  version: string;
  /** The package's non-dev dependencies, by name. */
  directDependencies: string[];
}

/** The part of `dart pub deps --json` this script reads. */
export interface PubDeps {
  /** The name of the package `dart pub deps` ran in. */
  root: string;
  packages: PubPackage[];
}

/** Reads the output of `dart pub deps --json`, stopping on anything that is not its shape. */
export function parsePubDeps(output: string): PubDeps {
  let json: unknown;
  try {
    json = JSON.parse(output);
  } catch {
    throw new Error('`dart pub deps --json` did not print JSON');
  }
  const { root, packages } = (json ?? {}) as { root?: unknown; packages?: unknown };
  if (typeof root !== 'string' || !Array.isArray(packages)) {
    throw new Error('`dart pub deps --json` printed JSON without `root` and `packages`');
  }
  return {
    root,
    packages: packages.map((p: unknown) => {
      const { name, version, directDependencies } = (p ?? {}) as Record<string, unknown>;
      if (typeof name !== 'string' || typeof version !== 'string') {
        throw new Error('`dart pub deps --json` lists a package without a name or version');
      }
      if (
        !Array.isArray(directDependencies) ||
        directDependencies.some((d) => typeof d !== 'string')
      ) {
        throw new Error(`\`dart pub deps --json\` gives ${name} no directDependencies`);
      }
      return { name, version, directDependencies: directDependencies as string[] };
    }),
  };
}

/**
 * The packages the helper depends on outside dev dependencies, sorted by name: start at the root's
 * `directDependencies` and follow each reached package's. `kind` is no use here: a package only
 * `test` pulls in is `transitive` as well. A root or a dependency missing from the answer stops the
 * script: broken output must not read as "no dependencies".
 */
export function nonDevClosure(deps: PubDeps): PubPackage[] {
  const byName = new Map(deps.packages.map((p) => [p.name, p]));
  const root = byName.get(deps.root);
  if (!root) throw new Error(`\`dart pub deps --json\` has no entry for its root ${deps.root}`);
  const seen = new Map<string, PubPackage>();
  const todo = [...root.directDependencies];
  for (let name = todo.pop(); name !== undefined; name = todo.pop()) {
    if (seen.has(name)) continue;
    const pkg = byName.get(name);
    if (!pkg) {
      throw new Error(`\`dart pub deps --json\` lists ${name} as a dependency, not as a package`);
    }
    seen.set(name, pkg);
    todo.push(...pkg.directDependencies);
  }
  return [...seen.values()].sort((a, b) => compare(a.name, b.name));
}

/**
 * Each package's folder, from the `package_config.json` `dart pub get` writes. A `rootUri` is
 * absolute or relative to the config file's own location, so the pub cache is never guessed.
 */
export function packageRoots(configPath: string): Map<string, string> {
  let config: unknown;
  try {
    config = JSON.parse(readFileSync(configPath, 'utf8'));
  } catch {
    throw new Error('package_config.json is missing or not JSON; run `dart pub get`');
  }
  const { packages } = (config ?? {}) as { packages?: unknown };
  if (!Array.isArray(packages)) throw new Error('package_config.json has no `packages` list');
  const base = pathToFileURL(configPath);
  const roots = new Map<string, string>();
  for (const entry of packages as { name?: unknown; rootUri?: unknown }[]) {
    if (typeof entry.name === 'string' && typeof entry.rootUri === 'string') {
      roots.set(entry.name, fileURLToPath(new URL(entry.rootUri, base)));
    }
  }
  return roots;
}

/** The notices of the helper's non-dev closure. Pub packages declare no license: none is stated. */
export function dartPackageNotices(deps: PubDeps, configPath: string): Notice[] {
  const roots = packageRoots(configPath);
  return nonDevClosure(deps).map(({ name, version }) => {
    const dir = roots.get(name);
    if (!dir) throw new Error(`${name}@${version} is not in package_config.json`);
    return { name, version, texts: licenseTexts(dir, `${name}@${version}`) };
  });
}

/**
 * The Dart SDK the helper is compiled with, from the folder `dart-lang/setup-dart` sets as
 * `DART_HOME`. Its folder is not looked for elsewhere: Flutter's `bin/dart` is a wrapper, and a
 * wrong folder would print the wrong notice. `checkSameDart` makes sure the `dart` that builds the
 * helper is this SDK.
 */
export function dartSdkNotice(dartHome: string | undefined): Notice {
  if (!dartHome) {
    throw new Error(
      'DART_HOME is empty: set DART_HOME to the Dart SDK folder (the one with LICENSE and ' +
        'version), as dart-lang/setup-dart does',
    );
  }
  let version: string;
  let text: string;
  try {
    version = readFileSync(join(dartHome, 'version'), 'utf8').trim();
    text = readFileSync(join(dartHome, 'LICENSE'), 'utf8').replaceAll('\r\n', '\n').trimEnd();
  } catch {
    throw new Error('DART_HOME is not a Dart SDK folder: it has no LICENSE and version file');
  }
  if (version === '' || text === '') {
    throw new Error('DART_HOME is not a Dart SDK folder: its LICENSE or version file is empty');
  }
  return {
    name: 'Dart SDK',
    version,
    note:
      `The runtime that \`dart compile exe\` builds into ${HELPER_NAME}. It also contains ` +
      'third-party code from other projects, which this file does not list one by one. The Dart ' +
      'SDK source names that code, with its licenses, under third_party/ and in its DEPS file: ' +
      `https://github.com/dart-lang/sdk/tree/${version}`,
    texts: [text],
  };
}

/**
 * Stops unless the `dart` on `PATH`, which resolves the helper's packages and compiles it, is the
 * version of the SDK in `DART_HOME` that the notice names. `versionOutput` is what `dart --version`
 * printed.
 */
export function checkSameDart(versionOutput: string, dartHomeVersion: string): void {
  const running = /Dart SDK version: (\S+)/.exec(versionOutput)?.[1];
  if (running === dartHomeVersion) return;
  const found = running ?? `\`dart --version\` printed ${JSON.stringify(versionOutput.trim())}`;
  throw new Error(
    `the dart on PATH (${found}) is not the Dart SDK in DART_HOME (${dartHomeVersion}): put ` +
      'DART_HOME/bin first on PATH, or set DART_HOME to the SDK of that dart',
  );
}

const SEPARATOR = '-'.repeat(72);
const DOUBLE_SEPARATOR = '='.repeat(72);

function renderNotice(notice: Notice): string {
  const heading = `${notice.name} ${notice.version}${notice.license ? ` (${notice.license})` : ''}`;
  return [
    SEPARATOR,
    heading,
    ...(notice.note ? [notice.note] : []),
    SEPARATOR,
    '',
    notice.texts.join('\n\n'),
  ].join('\n');
}

/**
 * The text of THIRD-PARTY-NOTICES. Pure and deterministic: packages are sorted by name, then
 * version, whatever order they arrive in; the runtime entry closes each section.
 */
export function renderNotices(version: string, sections: Section[]): string {
  const parts = [
    `Third-party notices for Helpwright ${version}`,
    `Helpwright itself is licensed under the Apache License 2.0 (see LICENSE and NOTICE).\n` +
      'Below are the licenses of the third-party components bundled in each of its programs.',
  ];
  for (const section of sections) {
    const packages = [...section.packages].sort(
      (a, b) => compare(a.name, b.name) || compare(a.version, b.version),
    );
    parts.push(
      `${DOUBLE_SEPARATOR}\n${section.program} (${section.description})\n${DOUBLE_SEPARATOR}`,
    );
    for (const notice of [...packages, section.runtime]) parts.push(renderNotice(notice));
  }
  return `${parts.join('\n\n')}\n`;
}

/** `name version` for every entry of a section, as the log lists them. */
function entryList(section: Section): string {
  return [...section.packages, section.runtime].map((n) => `${n.name} ${n.version}`).join(', ');
}

async function helpwrightSection(): Promise<Section> {
  const dirs = bundledPackageDirs(await cliBundleInputs());
  return {
    program: TOOL_NAME,
    description: 'the command-line program',
    packages: npmNotices(ROOT, dirs),
    runtime: nodeNotice(await pinnedNodeDir()),
  };
}

function helperSection(): Section {
  const runtime = dartSdkNotice(process.env.DART_HOME);
  checkSameDart(dart(['--version'], { stdio: ['ignore', 'pipe', 'inherit'] }), runtime.version);
  dart(['pub', 'get', '--enforce-lockfile'], {
    cwd: HELPER_DIR,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const deps = parsePubDeps(
    dart(['pub', 'deps', '--json'], { cwd: HELPER_DIR, stdio: ['ignore', 'pipe', 'inherit'] }),
  );
  return {
    program: HELPER_NAME,
    description: 'the Dart analyzer helper',
    packages: dartPackageNotices(deps, join(HELPER_DIR, '.dart_tool', 'package_config.json')),
    runtime,
  };
}

async function main(): Promise<void> {
  // Both sections are gathered before anything is written, so an error leaves no file behind.
  const sections = [await helpwrightSection(), helperSection()];
  mkdirSync(join(ROOT, 'dist'), { recursive: true });
  writeFileSync(OUT_FILE, renderNotices(cliPkg.version, sections));
  process.stderr.write('notices: wrote dist/THIRD-PARTY-NOTICES\n');
  for (const section of sections) {
    process.stderr.write(`notices: ${section.program}: ${entryList(section)}\n`);
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    process.stderr.write(`notices: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  });
}
