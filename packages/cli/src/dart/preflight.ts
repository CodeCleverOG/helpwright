/**
 * Preflight for Flutter apps: a project that doesn't resolve is not
 * scanned. Each check returns problems with the exact command that fixes them. Checks only run
 * for tools the app uses: an app without gen-l10n never fails on gen-l10n.
 *
 * Missing generated code is found generally, from the files the app's own code refers to
 * (`import`, `export`, `part`) that don't exist. Known generators get their exact command.
 * Analyzer errors are checked through the helper's `diagnostics`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, matchesGlob, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOOL_NAME } from '@helpwright/core';
import type { ErrorItem } from '../output.ts';
import { readDirOrEmpty, relPath, skipDir, type FlutterApp } from './detect.ts';
import { readGenL10nConfig } from './l10n.ts';
import { readSlangConfig } from './slang.ts';
import { readPubspec } from './pubspec.ts';
import type { FlutterSdk } from './toolchain.ts';
import { dartSdkConstraint, exactVersion, satisfies } from './version-constraint.ts';

export interface PreflightOptions {
  /** The folder Helpwright runs in; paths in messages and `cd` in fixes are relative to it. */
  projectDir: string;
  sdk: FlutterSdk;
  /** `exclude.paths` globs from helpwright.yaml, relative to the app root. */
  exclude: readonly string[];
}

/** `cd apps/mobile && ` when `dir` isn't the project folder. */
export function cdPrefix(projectDir: string, dir: string): string {
  const rel = relPath(projectDir, dir);
  if (rel === '.') return '';
  return `cd ${/[^\w./-]/.test(rel) ? JSON.stringify(rel) : rel} && `;
}

/** Lists up to five paths, then "and N more". */
function listFiles(files: readonly string[]): string {
  const shown = files.slice(0, 5).join(', ');
  return files.length > 5 ? `${shown} and ${files.length - 5} more` : shown;
}

// ── SDK ──────────────────────────────────────────────────────────────────────────────────────

export function checkSdk(app: FlutterApp, sdk: FlutterSdk): ErrorItem[] {
  const issues: ErrorItem[] = [];
  const pubspec = join(app.root, 'pubspec.yaml');
  const flutter = app.pubspec.flutterConstraint;
  if (flutter !== null && satisfies(sdk.flutter, flutter) === false) {
    const exact = exactVersion(flutter);
    issues.push({
      code: 'flutter_version_mismatch',
      message: `${pubspec} requires Flutter ${exact ?? `"${flutter}"`}, but Flutter ${sdk.flutter} is installed (${sdk.root}).`,
      fix: exact
        ? `Use Flutter ${exact} (e.g. fvm use ${exact}), then run: ${TOOL_NAME} prepare`
        : `Use a Flutter version that matches "${flutter}", then run: ${TOOL_NAME} prepare`,
    });
  }
  const dart = app.pubspec.sdkConstraint;
  if (dart !== null && satisfies(sdk.dart, dartSdkConstraint(dart)) === false) {
    issues.push({
      code: 'dart_version_mismatch',
      message: `${pubspec} requires Dart "${dart}", but Flutter ${sdk.flutter} comes with Dart ${sdk.dart}.`,
      fix: `Use a Flutter version whose Dart SDK matches "${dart}", then run: ${TOOL_NAME} prepare`,
    });
  }
  return issues;
}

// ── Dependencies ─────────────────────────────────────────────────────────────────────────────

interface PackageConfig {
  packages: { name: string; rootUri: string }[];
  generatorVersion?: string;
  flutterVersion?: string;
}

/** The names of the packages of the pub workspace the app resolves in (none outside one). */
function workspaceMembers(app: FlutterApp): Set<string> {
  if (app.resolutionDir === app.dir) return new Set();
  const names = new Set<string>();
  for (const m of readPubspec(app.resolutionDir).workspace) {
    const dir = resolve(app.resolutionDir, m);
    if (existsSync(join(dir, 'pubspec.yaml'))) names.add(readPubspec(dir).name);
  }
  return names;
}

/** Why the app's dependencies aren't usable as they are, or null when they are. */
function dependencyProblem(app: FlutterApp, sdk: FlutterSdk): string | null {
  if (app.lock === null) return 'pubspec.lock is missing';
  const locked = new Map(app.lock.packages.map((p) => [p.name, p]));
  const declared = [...app.pubspec.dependencies, ...app.pubspec.devDependencies];
  // A pub workspace's own packages are never in its lock (pub resolves them in place).
  const members = workspaceMembers(app);
  const unlocked = declared.filter((d) => !locked.has(d) && !members.has(d));
  if (unlocked.length > 0) return `pubspec.lock doesn't have ${listFiles(unlocked)} yet`;

  const configFile = join(app.resolutionDir, '.dart_tool', 'package_config.json');
  if (!existsSync(configFile))
    return 'they have not been fetched (.dart_tool/package_config.json is missing)';
  let config: PackageConfig;
  try {
    config = JSON.parse(readFileSync(configFile, 'utf8')) as PackageConfig;
    if (!Array.isArray(config.packages)) throw new Error('no packages');
  } catch {
    return '.dart_tool/package_config.json is unreadable';
  }
  if (config.generatorVersion !== undefined && config.generatorVersion !== sdk.dart) {
    return `they were fetched with Dart ${config.generatorVersion}, but Dart ${sdk.dart} is installed`;
  }
  if (config.flutterVersion !== undefined && config.flutterVersion !== sdk.flutter) {
    return `they were fetched with Flutter ${config.flutterVersion}, but Flutter ${sdk.flutter} is installed`;
  }
  const configured = new Map(config.packages.map((p) => [p.name, p.rootUri]));
  const configDir = join(app.resolutionDir, '.dart_tool');
  for (const p of locked.values()) {
    const rootUri = configured.get(p.name);
    if (rootUri === undefined)
      return `pubspec.lock changed since they were fetched (${p.name} is new)`;
    if (p.source === 'hosted' && !rootUri.endsWith(`/${p.name}-${p.version}`)) {
      return `pubspec.lock changed since they were fetched (${p.name} is now ${p.version})`;
    }
    const path = rootUri.startsWith('file:') ? fileURLToPath(rootUri) : resolve(configDir, rootUri);
    if (!existsSync(path)) return `${p.name} is missing from disk (${path})`;
  }
  return null;
}

function checkDependencies(app: FlutterApp, opts: PreflightOptions): ErrorItem[] {
  const problem = dependencyProblem(app, opts.sdk);
  if (problem === null) return [];
  return [
    {
      code: 'dependencies_not_resolved',
      message: `Dependencies of ${app.root === '.' ? 'the app' : app.root} are not resolved: ${problem}.`,
      fix: `Run: ${cdPrefix(opts.projectDir, app.resolutionDir)}flutter pub get`,
    },
  ];
}

// ── Generated code ───────────────────────────────────────────────────────────────────────────

/** The file gen-l10n writes (absolute), when the app uses gen-l10n; null otherwise. */
export function genL10nOutput(app: FlutterApp): string | null {
  return readGenL10nConfig(app)?.outputFile ?? null;
}

export interface MissingRef {
  /** The missing file, absolute. */
  target: string;
  directive: 'import' | 'export' | 'part';
}

const DIRECTIVE_RE = /^[ \t]*(import|export|part)\s+(['"])([^'"]+)\2/gm;

/** The app's own Dart files under `lib/`, minus excluded paths and nested packages. */
function libFiles(app: FlutterApp, exclude: readonly string[]): string[] {
  const files: string[] = [];
  const walk = (dir: string) => {
    const entries = readDirOrEmpty(dir);
    if (dir !== app.dir && entries.some((e) => e.isFile() && e.name === 'pubspec.yaml')) return;
    for (const e of entries) {
      const path = join(dir, e.name);
      const rel = relPath(app.dir, path);
      if (exclude.some((g) => matchesGlob(rel, g))) continue;
      if (e.isDirectory() && !skipDir(e.name)) walk(path);
      else if (e.isFile() && e.name.endsWith('.dart')) files.push(path);
    }
  };
  walk(join(app.dir, 'lib'));
  return files.sort();
}

/**
 * The absolute path a directive URI in `file` (a file under `lib/`) points to, when it is in the
 * app's own package; null for other packages and SDK libraries.
 */
export function ownTarget(app: FlutterApp, file: string, uri: string): string | null {
  const selfPrefix = `package:${app.pubspec.name}/`;
  const lib = join(app.dir, 'lib');
  let inLib: string;
  if (uri.startsWith(selfPrefix)) inLib = uri.slice(selfPrefix.length);
  else if (/^[a-z][a-z0-9+.-]*:/i.test(uri) || uri.startsWith('/')) return null;
  // Like Dart, resolve relative URIs as package URIs: `..` stops at the root of lib/.
  else inLib = posix.join('/', posix.dirname(relPath(lib, file)), uri);
  return join(lib, ...posix.normalize(`/${inLib}`).split('/'));
}

/** Files the app's code refers to that don't exist, sorted and without duplicates. */
function missingReferences(app: FlutterApp, exclude: readonly string[]): MissingRef[] {
  const missing = new Map<string, MissingRef>();
  for (const file of libFiles(app, exclude)) {
    for (const m of readFileSync(file, 'utf8').matchAll(DIRECTIVE_RE)) {
      const target = ownTarget(app, file, m[3] ?? '');
      if (target === null || existsSync(target) || missing.has(target)) continue;
      missing.set(target, { target, directive: m[1] as MissingRef['directive'] });
    }
  }
  return [...missing.values()].sort((a, b) => (a.target < b.target ? -1 : 1));
}

const PART_OF_RE = /^[ \t]*part\s+of\s+(['"])([^'"]+)\1/m;

/**
 * Part files whose library doesn't exist (`part of 'x.dart'` with no `x.dart`), relative to the
 * app root: usually generated code left over after its source was deleted. They belong to no
 * library, so they are not app code; analyzing them alone would only report errors.
 */
export function orphanParts(app: FlutterApp, exclude: readonly string[]): string[] {
  const orphans: string[] = [];
  for (const file of libFiles(app, exclude)) {
    const m = PART_OF_RE.exec(readFileSync(file, 'utf8'));
    const library = m ? ownTarget(app, file, m[2] ?? '') : null;
    if (library !== null && !existsSync(library)) orphans.push(relPath(app.dir, file));
  }
  return orphans;
}

/** The directive (`import`, `export`, `part`) a line of Dart source starts, if any. */
export function directiveOn(line: string): MissingRef['directive'] | null {
  const m = /^[ \t]*(import|export|part)\s/.exec(line);
  return m ? (m[1] as MissingRef['directive']) : null;
}

/** easy_localization:generate's default output names. */
const EASY_LOCALIZATION_FILES = new Set(['codegen_loader.g.dart', 'locale_keys.g.dart']);

function checkGeneratedCode(app: FlutterApp, opts: PreflightOptions): ErrorItem[] {
  const missing = missingReferences(app, opts.exclude);
  // gen-l10n output is checked even when no file imports it yet.
  const l10nOutput = genL10nOutput(app);
  if (l10nOutput !== null && !existsSync(l10nOutput)) {
    missing.unshift({ target: l10nOutput, directive: 'import' });
  }
  // So is slang's, which the app imports through its own files.
  const slangOutput = readSlangConfig(app)?.outputFile;
  if (slangOutput && !existsSync(slangOutput) && !missing.some((m) => m.target === slangOutput)) {
    missing.unshift({ target: slangOutput, directive: 'import' });
  }
  return missingCodeIssues(app, opts, missing);
}

/**
 * Problems for files the app refers to that don't exist, grouped by the generator that makes
 * them, each with its command. Also used for the analyzer's `uri_has_not_been_generated`.
 */
export function missingCodeIssues(
  app: FlutterApp,
  opts: Pick<PreflightOptions, 'projectDir'>,
  missing: readonly MissingRef[],
): ErrorItem[] {
  const cd = cdPrefix(opts.projectDir, app.dir);
  const rel = (p: string) => relPath(opts.projectDir, p);
  const issues: ErrorItem[] = [];
  const l10nOutput = genL10nOutput(app);

  const deps = new Set([...app.pubspec.dependencies, ...app.pubspec.devDependencies]);
  const groups = {
    build_runner: [] as string[],
    easy_localization: [] as string[],
    slang: [] as string[],
    other: [] as string[],
  };
  // slang writes `<name>.g.dart` and one `<name>_<locale>.g.dart` per locale.
  const slang = readSlangConfig(app);
  const slangStem = slang?.outputName.replace(/\.g\.dart$|\.dart$/, '');
  const slangDir = slang?.outputFile ? dirname(slang.outputFile) : null;
  // gen-l10n writes app_localizations.dart plus one app_localizations_<locale>.dart per locale.
  const l10nPrefix = l10nOutput?.replace(/\.dart$/, '');
  let l10nMissing = false;
  for (const ref of missing) {
    if (l10nPrefix !== undefined && ref.target.startsWith(l10nPrefix)) {
      l10nMissing = true;
      continue;
    }
    const name = basename(ref.target);
    if (
      slangStem !== undefined &&
      (slangDir === null || dirname(ref.target) === slangDir) &&
      (name === `${slangStem}.g.dart` ||
        (name.startsWith(`${slangStem}_`) && name.endsWith('.g.dart')))
    ) {
      groups.slang.push(rel(ref.target));
    } else if (deps.has('easy_localization') && EASY_LOCALIZATION_FILES.has(name)) {
      groups.easy_localization.push(rel(ref.target));
    } else if (ref.directive === 'part' && deps.has('build_runner')) {
      groups.build_runner.push(rel(ref.target));
    } else {
      groups.other.push(rel(ref.target));
    }
  }
  if (l10nMissing && l10nOutput !== null) {
    issues.push({
      code: 'l10n_not_generated',
      message: `Generated localizations are missing (${rel(l10nOutput)}).`,
      fix: `Run: ${cd}flutter gen-l10n`,
    });
  }
  if (groups.build_runner.length > 0) {
    issues.push({
      code: 'build_runner_not_run',
      message: `Generated code is missing: ${listFiles(groups.build_runner)}.`,
      fix: `Run: ${cd}dart run build_runner build --delete-conflicting-outputs`,
    });
  }
  if (groups.easy_localization.length > 0) {
    issues.push({
      code: 'easy_localization_not_generated',
      message: `Generated translations are missing: ${listFiles(groups.easy_localization)}.`,
      fix: `Run: ${cd}dart run easy_localization:generate, with your project's options (e.g. -S <translations folder>, and -f keys for locale_keys.g.dart)`,
    });
  }
  if (groups.slang.length > 0) {
    issues.push({
      code: 'slang_not_generated',
      message: `Generated translations are missing: ${listFiles(groups.slang)}.`,
      fix: `Run: ${cd}dart run slang`,
    });
  }
  if (groups.other.length > 0) {
    issues.push({
      code: 'referenced_file_missing',
      message: `Files the code refers to are missing: ${listFiles(groups.other)}.`,
      fix: `If they are generated, run the tool that generates them; otherwise fix the imports, or add the files that use them to exclude.paths in .${TOOL_NAME}/helpwright.yaml.`,
    });
  }
  return issues;
}

/** All preflight problems of one app; empty when it is ready to scan. */
export function preflight(app: FlutterApp, opts: PreflightOptions): ErrorItem[] {
  // With the wrong SDK, `pub get` and the generators would fail too, so say only that.
  const sdk = checkSdk(app, opts.sdk);
  if (sdk.length > 0) return sdk;
  return [...checkDependencies(app, opts), ...checkGeneratedCode(app, opts)];
}
