/**
 * Finds the Flutter SDK a project uses and reads its versions. The versions go into the
 * artifacts manifest, and a scan warns when they differ from the committed artifacts'.
 *
 * The SDK is, in order: the project's FVM link (`.fvm/flutter_sdk` in the app root or a folder
 * above it), `FLUTTER_ROOT`, then `flutter` on `PATH`. Versions are read from files in the SDK,
 * which is fast and never runs Flutter.
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { HelpwrightError, ExitCode } from '../output.ts';

export interface FlutterSdk {
  /** Absolute path of the SDK root (runtime only, never persisted). */
  root: string;
  flutter: string;
  dart: string;
}

const FIX_INSTALL =
  'Install Flutter (https://docs.flutter.dev/get-started/install) and put it on PATH, or set FLUTTER_ROOT.';

function readTrimmed(file: string): string | null {
  return existsSync(file) ? readFileSync(file, 'utf8').trim() : null;
}

function fromPath(pathEnv: string | undefined): string | null {
  for (const dir of (pathEnv ?? '').split(delimiter)) {
    if (dir === '') continue;
    const bin = join(dir, 'flutter');
    if (existsSync(bin)) return dirname(dirname(realpathSync(bin)));
  }
  return null;
}

function fromFvm(appDir: string): string | null {
  for (let dir = appDir; ; dir = dirname(dir)) {
    const link = join(dir, '.fvm', 'flutter_sdk');
    if (existsSync(link)) return realpathSync(link);
    if (dirname(dir) === dir) return null;
  }
}

/** Reads the SDK's versions, or throws a preflight error saying how to repair it. */
export function readSdk(root: string): FlutterSdk {
  if (!existsSync(join(root, 'bin', 'flutter'))) {
    throw new HelpwrightError(
      'flutter_not_found',
      `No Flutter SDK at ${root}.`,
      FIX_INSTALL,
      ExitCode.preflightFailed,
    );
  }
  // flutter.version.json (Flutter 3.24+) has both; older SDKs have plain version files.
  const json = readTrimmed(join(root, 'bin', 'cache', 'flutter.version.json'));
  const info = json === null ? {} : (JSON.parse(json) as Record<string, unknown>);
  const flutter =
    (typeof info.frameworkVersion === 'string' ? info.frameworkVersion : null) ??
    readTrimmed(join(root, 'version'));
  const dart =
    (typeof info.dartSdkVersion === 'string' ? info.dartSdkVersion : null) ??
    readTrimmed(join(root, 'bin', 'cache', 'dart-sdk', 'version'));
  if (!flutter || !dart) {
    throw new HelpwrightError(
      'flutter_not_set_up',
      `The Flutter SDK at ${root} has not finished setting up (its version files are missing).`,
      'Run: flutter --version (it downloads the rest of the SDK)',
      ExitCode.preflightFailed,
    );
  }
  // Pre-release Dart versions read like "3.12.0-1.0.dev (dev)"; keep the version only.
  return { root, flutter, dart: dart.split(' ')[0] ?? dart };
}

/** The Flutter SDK for the app in `appDir`. Throws a preflight error when there is none. */
export function findFlutterSdk(
  appDir: string,
  env: Record<string, string | undefined>,
): FlutterSdk {
  const root = fromFvm(appDir) ?? (env.FLUTTER_ROOT || null) ?? fromPath(env.PATH);
  if (root === null) {
    throw new HelpwrightError(
      'flutter_not_found',
      'Flutter is not installed or not on PATH.',
      FIX_INSTALL,
      ExitCode.preflightFailed,
    );
  }
  return readSdk(root);
}

/** The toolchain as the artifacts manifest records it. */
export function toolchainOf(sdk: FlutterSdk): Record<string, string> {
  return { dart: sdk.dart, flutter: sdk.flutter };
}

/** The Dart SDK inside a Flutter SDK, which the analyzer helper analyzes with. */
export function dartSdkPath(sdk: FlutterSdk): string {
  return join(sdk.root, 'bin', 'cache', 'dart-sdk');
}
