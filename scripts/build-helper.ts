/**
 * Compiles the Dart analyzer helper to a native executable (`dart compile exe`). AOT was chosen
 * over a kernel snapshot: it starts faster and runs on
 * its own runtime, whatever Dart SDK the analyzed app uses.
 *
 * `pnpm build:helper` writes `analyzers/dart/build/helpwright_dart_helper`, where the CLI finds it when
 * run from source; `pnpm build` puts one next to the `helpwright` binary.
 */
import { execFileSync, type ExecFileSyncOptions } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { helperFile } from '../packages/cli/src/dart/helper.ts';

export const HELPER_DIR = join(import.meta.dirname, '..', 'analyzers', 'dart');
export const DEV_HELPER = join(HELPER_DIR, 'build', helperFile());

/**
 * Runs `dart`. On Windows it is often Flutter's `dart.bat`, which only cmd.exe starts: there the
 * arguments go through the shell, paths quoted. The third-party notices script uses it too.
 */
export function dart(args: string[], options: ExecFileSyncOptions = {}): string {
  const windows = process.platform === 'win32';
  const argv = windows ? args.map((a) => (/\s/.test(a) ? `"${a}"` : a)) : args;
  return execFileSync('dart', argv, { encoding: 'utf8', ...options, shell: windows }) as string;
}

/** Every file under a folder, sorted. */
function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name))
    .sort();
}

/** What the compiled helper depends on: its code, its locked dependencies and the Dart SDK. */
function sourceKey(): string {
  const hash = createHash('sha256');
  hash.update(dart(['--version']));
  const inputs = [
    ...filesUnder(join(HELPER_DIR, 'bin')),
    ...filesUnder(join(HELPER_DIR, 'lib')),
    join(HELPER_DIR, 'pubspec.yaml'),
    join(HELPER_DIR, 'pubspec.lock'),
  ];
  for (const file of inputs)
    hash.update(`${relative(HELPER_DIR, file)}\0`).update(readFileSync(file));
  return hash.digest('hex');
}

/**
 * Writes the helper to `output`. The dev helper is compiled only when its sources or the Dart SDK
 * changed since it was last compiled (a stamp next to it); `output` elsewhere is a copy of it.
 */
export function buildHelper(output: string): void {
  const key = sourceKey();
  const stamp = `${DEV_HELPER}.stamp`;
  const fresh = existsSync(DEV_HELPER) && existsSync(stamp) && readFileSync(stamp, 'utf8') === key;
  if (!fresh) {
    mkdirSync(dirname(DEV_HELPER), { recursive: true });
    dart(['pub', 'get', '--enforce-lockfile'], { cwd: HELPER_DIR, stdio: 'ignore' });
    dart(['compile', 'exe', 'bin/helpwright_dart_helper.dart', '-o', DEV_HELPER], {
      cwd: HELPER_DIR,
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    writeFileSync(stamp, key);
  }
  if (output !== DEV_HELPER) {
    mkdirSync(dirname(output), { recursive: true });
    copyFileSync(DEV_HELPER, output);
  }
}

if (import.meta.main) {
  buildHelper(DEV_HELPER);
  process.stderr.write(`build-helper: ok: ${DEV_HELPER}\n`);
}
