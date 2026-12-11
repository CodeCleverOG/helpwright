/**
 * The standard steps that make a Flutter app ready to scan, run only by
 * the explicit `helpwright prepare`: fetch dependencies, then gen-l10n, slang (when its code is missing)
 * and build_runner when the app uses them.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { toolFile } from '../exec.ts';
import type { FlutterApp } from './detect.ts';
import { cdPrefix, genL10nOutput } from './preflight.ts';
import { readSlangConfig } from './slang.ts';
import type { FlutterSdk } from './toolchain.ts';

export interface Step {
  /** The command as shown to the user, e.g. `cd apps/mobile && flutter pub get`. */
  display: string;
  program: string;
  args: string[];
  cwd: string;
}

/**
 * The steps for all apps, in order, each run with its app's SDK. Apps that share a pub workspace
 * fetch it once.
 */
export function prepareSteps(
  apps: readonly { app: FlutterApp; sdk: FlutterSdk }[],
  projectDir: string,
): Step[] {
  const steps: Step[] = [];
  const fetched = new Set<string>();
  for (const { app, sdk } of apps) {
    const step = (cwd: string, tool: 'flutter' | 'dart', args: string[]): Step => ({
      display: `${cdPrefix(projectDir, cwd)}${tool} ${args.join(' ')}`,
      program: join(sdk.root, 'bin', toolFile(tool)),
      args,
      cwd,
    });
    if (!fetched.has(app.resolutionDir)) {
      fetched.add(app.resolutionDir);
      steps.push(step(app.resolutionDir, 'flutter', ['pub', 'get']));
    }
    if (genL10nOutput(app) !== null) steps.push(step(app.dir, 'flutter', ['gen-l10n']));
    // slang's code, when it isn't there yet (apps that commit it keep theirs).
    const slang = readSlangConfig(app)?.outputFile;
    if (slang && !existsSync(slang)) steps.push(step(app.dir, 'dart', ['run', 'slang']));
    const deps = [...app.pubspec.dependencies, ...app.pubspec.devDependencies];
    if (deps.includes('build_runner')) {
      steps.push(
        step(app.dir, 'dart', ['run', 'build_runner', 'build', '--delete-conflicting-outputs']),
      );
    }
  }
  return steps;
}
