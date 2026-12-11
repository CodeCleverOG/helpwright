/**
 * Detection for Dart: finds the Flutter apps under a project folder from
 * their manifests, without reading any code.
 *
 * - An **app** is a package that depends on the Flutter SDK, is not a plugin, and has an entry
 *   point `lib/main.dart` or `lib/main_<flavor>.dart`. Library packages in a monorepo
 *   (`packages/ui`) are not apps.
 * - Every app found is its own app, also one nested inside another (a showcase app under
 *   `packages/ui/showcase`).
 * - A pub workspace member (`resolution: workspace`) resolves from the workspace root above it.
 */
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { TOOL_NAME } from '@helpwright/core';
import { HelpwrightError } from '../output.ts';
import { readPubspec, readPubspecLock, type Pubspec, type PubspecLock } from './pubspec.ts';

export interface FlutterApp {
  /** App root relative to the project folder, with `/` separators (`.` for the folder itself). */
  root: string;
  /** Absolute path of the app root (runtime only, never persisted). */
  dir: string;
  pubspec: Pubspec;
  /** Absolute path of the folder pub resolves it from: the app, or its pub workspace root. */
  resolutionDir: string;
  /** The lock file in `resolutionDir`, or null when there is none yet. */
  lock: PubspecLock | null;
}

/** Folders that never hold an app's own manifest: tool output, caches and platform pods. */
const SKIPPED_DIRS = new Set(['build', 'node_modules', 'Pods']);

export function skipDir(name: string): boolean {
  return name.startsWith('.') || SKIPPED_DIRS.has(name);
}

/** `a/b` style path of `to` relative to `from`, `.` when equal. */
export function relPath(from: string, to: string): string {
  return relative(from, to).split(sep).join('/') || '.';
}

/** A folder's entries; a missing or unreadable folder counts as empty. */
export function readDirOrEmpty(dir: string) {
  try {
    return readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'EACCES' || code === 'EPERM') return [];
    throw err;
  }
}

/** Folders under `dir` (itself included) that hold a `pubspec.yaml`, sorted. Symlinks are not followed. */
function pubspecDirs(dir: string): string[] {
  const found: string[] = [];
  const walk = (d: string) => {
    const entries = readDirOrEmpty(d);
    if (entries.some((e) => e.isFile() && e.name === 'pubspec.yaml')) found.push(d);
    for (const e of entries) if (e.isDirectory() && !skipDir(e.name)) walk(join(d, e.name));
  };
  walk(dir);
  return found.sort();
}

function hasEntryPoint(dir: string): boolean {
  const lib = join(dir, 'lib');
  if (!existsSync(lib)) return false;
  return readdirSync(lib, { withFileTypes: true }).some(
    (e) => e.isFile() && /^main(?:_\w+)?\.dart$/.test(e.name),
  );
}

function isApp(dir: string, pubspec: Pubspec): boolean {
  return pubspec.usesFlutter && !pubspec.isPlugin && hasEntryPoint(dir);
}

/** The pub workspace root that lists `dir` as a member. */
function workspaceRoot(dir: string): string {
  for (let d = dirname(dir); ; d = dirname(d)) {
    if (existsSync(join(d, 'pubspec.yaml'))) {
      const members = readPubspec(d).workspace.map((m) => resolve(d, m));
      if (members.includes(dir)) return d;
    }
    if (dirname(d) === d) break;
  }
  throw new HelpwrightError(
    'workspace_root_not_found',
    `${join(dir, 'pubspec.yaml')} has "resolution: workspace", but no pubspec.yaml above it lists it under "workspace:".`,
    `Add the package to the workspace root's "workspace:" list, or remove "resolution: workspace".`,
  );
}

/** Loads the app at `dir`, or returns null when the folder holds no Flutter app. */
export function loadApp(projectDir: string, dir: string): FlutterApp | null {
  if (!existsSync(join(dir, 'pubspec.yaml'))) return null;
  const pubspec = readPubspec(dir);
  if (!isApp(dir, pubspec)) return null;
  const resolutionDir = pubspec.inWorkspace ? workspaceRoot(dir) : dir;
  return {
    root: relPath(projectDir, dir),
    dir,
    pubspec,
    resolutionDir,
    lock: readPubspecLock(resolutionDir),
  };
}

export interface Detected {
  /** The apps to scan, sorted by root. */
  apps: FlutterApp[];
  /**
   * Roots of apps inside another app's folder (a showcase or example app). They are left out,
   * so an unprepared example can't fail the real app; listing them in helpwright.yaml includes them.
   */
  nested: string[];
}

/** The Flutter apps under `projectDir`. Throws `no_app` when there is none. */
export function detectApps(projectDir: string): Detected {
  const found = pubspecDirs(projectDir)
    .map((d) => loadApp(projectDir, d))
    .filter((a): a is FlutterApp => a !== null);
  const isNested = (a: FlutterApp) => found.some((outer) => a.dir.startsWith(outer.dir + sep));
  const apps = found.filter((a) => !isNested(a));
  const nested = found.filter(isNested).map((a) => a.root);
  if (apps.length === 0) {
    throw new HelpwrightError(
      'no_app',
      `No Flutter app found in ${projectDir}. An app has a pubspec.yaml that depends on Flutter and a lib/main.dart.`,
      `Run ${TOOL_NAME} in your app's folder, or in a folder above it.`,
    );
  }
  return { apps, nested };
}
