/**
 * `pnpm check`: runs only the steps whose inputs changed since they last passed.
 *
 * Lint, typecheck and the unit tests always run (seconds). The fixture tests (minutes, real
 * Flutter) and the Dart helper's tests run only when a file they depend on, or the Flutter/Dart
 * version, changed since their last pass: each pass is stamped with a hash of those inputs in
 * `node_modules/.cache/helpwright-check/`. `--full` (`pnpm check:full`) runs every step and builds the
 * binary.
 *
 *   node scripts/check.ts [--full]
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const stampDir = join(root, 'node_modules', '.cache', 'helpwright-check');
const full = process.argv.includes('--full');

interface Step {
  name: string;
  command: string;
  /** Paths (git pathspecs) whose files the step depends on; none: the step always runs. */
  inputs?: string[];
  /** Commands whose output is part of the inputs (tool versions). */
  tools?: [string, ...string[]][];
}

// What a scan runs. The KB commands (validate, approve, export) are not part of it: their unit
// tests cover them, so editing them doesn't rerun the Flutter fixtures.
const engine = [
  'packages/core/src',
  'packages/cli/src',
  ':!packages/cli/src/kb',
  ':!packages/cli/src/kb-commands.ts',
  'profiles',
  'package.json',
  'pnpm-lock.yaml',
];

const steps: Step[] = [
  { name: 'lint', command: 'pnpm lint' },
  { name: 'typecheck', command: 'pnpm typecheck' },
  { name: 'test', command: 'pnpm test' },
  {
    name: 'fixtures',
    command: 'pnpm test:fixtures',
    inputs: [
      ...engine,
      'analyzers/dart',
      'fixtures',
      'scripts/build-helper.ts',
      'scripts/check-fixtures.sh',
      // The fixture tests and the helpers they import.
      ...[
        'fixtures-flutter.test.ts',
        'helper-fixtures.test.ts',
        'profile-modules-flutter.test.ts',
        'engine-fixtures.test.ts',
        'harness.ts',
        'fake-project.ts',
        'setup.ts',
        'profile-fixture.ts',
        'engine-fixture.ts',
      ].map((f) => `packages/cli/test/${f}`),
    ],
    tools: [['flutter', '--version']],
  },
  {
    name: 'dart',
    command: 'pnpm test:dart',
    inputs: ['analyzers/dart'],
    tools: [['dart', '--version']],
  },
];
if (full) steps.push({ name: 'build', command: 'pnpm build' });

/** A hash of every file git sees under the inputs (committed, changed or new), plus tool versions. */
function inputHash(step: Step): string {
  const hash = createHash('sha256');
  const files = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...(step.inputs ?? [])],
    { cwd: root, encoding: 'utf8' },
  )
    .split('\0')
    .filter((f) => f !== '' && existsSync(join(root, f)))
    .sort();
  for (const f of files) {
    hash
      .update(f)
      .update('\0')
      .update(readFileSync(join(root, f)))
      .update('\0');
  }
  for (const [cmd, ...args] of step.tools ?? []) {
    hash.update(execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  }
  return hash.digest('hex');
}

mkdirSync(stampDir, { recursive: true });
const summary: string[] = [];
for (const step of steps) {
  const stamp = join(stampDir, step.name);
  const key = step.inputs ? inputHash(step) : undefined;
  if (!full && key && existsSync(stamp) && readFileSync(stamp, 'utf8') === key) {
    summary.push(`${step.name}: skipped (inputs unchanged since its last pass)`);
    continue;
  }
  console.log(`\n── ${step.name}: ${step.command}`);
  const started = Date.now();
  const r = spawnSync(step.command, { cwd: root, stdio: 'inherit', shell: true });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  if (r.status !== 0) {
    rmSync(stamp, { force: true });
    console.error(`\ncheck: ${step.name} failed after ${seconds}s`);
    process.exit(r.status ?? 1);
  }
  // Hash again after the step: a passing step must not stamp inputs that changed while it ran.
  if (key && inputHash(step) === key) writeFileSync(stamp, key);
  summary.push(`${step.name}: passed in ${seconds}s`);
}
console.log(`\ncheck: ok\n${summary.map((s) => `  ${s}`).join('\n')}`);
