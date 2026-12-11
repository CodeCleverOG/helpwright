/**
 * The CI workflow: every pull request runs the repository's own scripts, on the Flutter and Dart
 * versions the helper and the fixtures are built against.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { tempDir } from './fake-project.ts';

const root = join(import.meta.dirname, '../../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

interface Step {
  id?: string;
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
}
interface Job {
  name?: string;
  'runs-on'?: string;
  'timeout-minutes'?: number;
  permissions?: unknown;
  outputs?: Record<string, string>;
  needs?: string;
  if?: string;
  steps: Step[];
}
const text = read('.github/workflows/ci.yml');
const ci = parse(text) as {
  on: { pull_request: unknown; push: { branches: string[] }; [event: string]: unknown };
  permissions: Record<string, string>;
  concurrency: { group: string; 'cancel-in-progress': string };
  jobs: Record<string, Job>;
};
const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;

/** The `run` lines of a job, in order. */
const runs = (job: string) => (ci.jobs[job]?.steps ?? []).flatMap((s) => (s.run ? [s.run] : []));

describe('the CI workflow', () => {
  it('runs on pull requests and on pushes to main, read-only, and never on pull_request_target', () => {
    expect(ci.on.pull_request).toBeNull();
    expect(ci.on.push).toEqual({ branches: ['main'] });
    expect(Object.keys(ci.on)).toEqual(['pull_request', 'push']);
    expect(ci.permissions).toEqual({ contents: 'read' });
    expect(text).not.toMatch(/secrets\.|vars\./);
    for (const job of Object.values(ci.jobs)) expect(job.permissions).toBeUndefined();
    expect(ci.concurrency.group).toBe(
      "ci-${{ github.event_name == 'pull_request' && github.ref || github.sha }}",
    );
    expect(ci.concurrency['cancel-in-progress']).toBe("${{ github.event_name == 'pull_request' }}");
    // Values from the event reach scripts only through environment variables.
    for (const job of Object.values(ci.jobs))
      for (const step of job.steps) expect(step.run ?? '').not.toContain('${{');
  });

  it('runs the repository’s own scripts, which exist', () => {
    expect(runs('check')).toEqual(
      expect.arrayContaining(['pnpm lint', 'pnpm typecheck', 'pnpm test']),
    );
    expect(runs('fixtures')).toContain('pnpm test:fixtures');
    expect(runs('dart')).toEqual(expect.arrayContaining(['pnpm test:dart', 'pnpm notices']));
    // The third-party notices come after the helper's tests: a failing test stops the job first.
    const dartRuns = runs('dart');
    expect(dartRuns.indexOf('pnpm notices')).toBeGreaterThan(dartRuns.indexOf('pnpm test:dart'));
    // It bundles the CLI with esbuild, so the workspace is installed first.
    expect(dartRuns.indexOf('pnpm install --frozen-lockfile')).toBeLessThan(
      dartRuns.indexOf('pnpm test:dart'),
    );
    expect(runs('website')).toContain('pnpm run check');
    for (const name of ['lint', 'typecheck', 'test', 'test:fixtures', 'test:dart', 'notices'])
      expect(scripts[name]).toBeDefined();
    expect(read('website/package.json')).toContain('"check":');
  });

  it('installs from the lockfile with the pinned Node', () => {
    for (const job of ['check', 'fixtures', 'dart', 'website'])
      expect(runs(job)).toContain('pnpm install --frozen-lockfile');
    expect(text).toContain('node-version-file: .node-version');
    expect(text).toContain('node-version-file: website/.node-version');
  });

  it('uses the Flutter and Dart versions of the release build', () => {
    const steps = ci.jobs.fixtures?.steps ?? [];
    const flutter = steps.findIndex((s) => s.uses?.startsWith('subosito/flutter-action@'));
    expect(steps[flutter]?.with?.['flutter-version']).toBe('3.41.8');
    // Before the install: the pub cache key hashes every pubspec.lock under the checkout.
    expect(flutter).toBeGreaterThanOrEqual(0);
    expect(flutter).toBeLessThan(
      steps.findIndex((s) => s.run === 'pnpm install --frozen-lockfile'),
    );
    const dart = ci.jobs.dart?.steps.find((s) => s.uses?.startsWith('dart-lang/setup-dart@'));
    expect(dart?.with?.sdk).toBe('3.11.5');
    expect(read('.github/workflows/release.yml')).toContain("sdk: '3.11.5'");
  });

  it('runs the website job only when website/ changed, and skips it otherwise', () => {
    expect(ci.jobs.website?.needs).toBe('changes');
    expect(ci.jobs.website?.if).toBe("needs.changes.outputs.website == 'true'");
    expect(ci.jobs.changes?.outputs).toEqual({ website: '${{ steps.filter.outputs.website }}' });
    const setup = ci.jobs.website?.steps.find((s) => s.uses?.startsWith('pnpm/action-setup@'));
    // Relative to the repository root, not to the job's working directory.
    expect(setup?.with).toEqual({ package_json_file: 'website/package.json' });
  });

  it('sets up pnpm with pnpm/action-setup, pinned only by package.json', () => {
    for (const [name, job] of Object.entries(ci.jobs)) {
      const first = job.steps.findIndex((s) => s.run?.startsWith('pnpm '));
      if (first < 0) continue;
      const setup = job.steps.flatMap((s, i) =>
        s.uses?.startsWith('pnpm/action-setup@') ? [i] : [],
      );
      expect(setup, name).toHaveLength(1);
      const node = job.steps.findIndex((s) => s.uses?.startsWith('actions/setup-node@'));
      expect(node, name).toBeGreaterThanOrEqual(0);
      expect(setup[0], name).toBeGreaterThan(node);
      expect(setup[0], name).toBeLessThan(first);
      expect(job.steps[setup[0] as number]?.with ?? {}, name).not.toHaveProperty('version');
    }
    expect(text).not.toMatch(/corepack/i);
  });

  it('gives every job a time limit, a pinned Ubuntu, and a checkout that keeps no token', () => {
    for (const [name, job] of Object.entries(ci.jobs)) {
      expect(typeof job['timeout-minutes'], name).toBe('number');
      expect(job['runs-on'], name).toBe('ubuntu-24.04');
      for (const step of job.steps)
        if (step.uses?.startsWith('actions/checkout@'))
          expect(step.with?.['persist-credentials'], name).toBe(false);
    }
  });
});

describe('the release workflow’s pnpm setup', () => {
  it('is the same as the CI workflow’s', () => {
    const release = read('.github/workflows/release.yml');
    const steps = (parse(release) as { jobs: { build: Job } }).jobs.build.steps;
    const setup = steps.flatMap((s, i) => (s.uses?.startsWith('pnpm/action-setup@') ? [i] : []));
    expect(setup).toHaveLength(1);
    const action = steps[setup[0] as number];
    // One ref in both workflows, so pinning it later changes both together.
    for (const job of Object.values(ci.jobs))
      for (const step of job.steps)
        if (step.uses?.startsWith('pnpm/action-setup@')) expect(step.uses).toBe(action?.uses);
    expect(setup[0]).toBeGreaterThan(
      steps.findIndex((s) => s.uses?.startsWith('actions/setup-node@')),
    );
    expect(setup[0]).toBeLessThan(
      steps.findIndex((s) => s.run === 'pnpm install --frozen-lockfile'),
    );
    expect(action?.with ?? {}).not.toHaveProperty('version');
    expect(release).not.toMatch(/corepack/i);
  });
});

/**
 * A git that runs in `dir` and reads nothing of the developer's setup: no `GIT_DIR`, `GIT_INDEX_FILE`
 * or `GIT_WORK_TREE` from a hook that launched the tests, and no global or system configuration
 * (hooks, templates, signing).
 */
function gitIn(dir: string) {
  const env = {
    PATH: process.env.PATH,
    HOME: dir,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
  };
  return (...args: string[]) => execFileSync('git', args, { cwd: dir, env, stdio: 'pipe' });
}

/**
 * Runs the `changes` job's script, as GitHub does (bash with `-e` and `pipefail`), in a repository
 * shaped like a checkout: HEAD is the merge of a topic branch, which adds `path`, into its base.
 */
function filter(event: string, path: string): string {
  const dir = tempDir();
  const git = gitIn(dir);
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  writeFileSync(join(dir, 'base.txt'), 'base\n');
  git('add', '.');
  git('commit', '-q', '-m', 'base');
  git('checkout', '-q', '-b', 'topic');
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), 'changed\n');
  git('add', '.');
  git('commit', '-q', '-m', 'topic');
  git('checkout', '-q', 'main');
  git('merge', '-q', '--no-ff', '-m', 'merge', 'topic');
  const r = runFilter(dir, event);
  expect(r.status, r.stderr).toBe(0);
  return r.output;
}

/** Runs the `changes` job's script in `dir`, as GitHub does (bash with `-e` and `pipefail`). */
function runFilter(dir: string, event: string) {
  const script = ci.jobs.changes?.steps.find((s) => s.id === 'filter')?.run;
  expect(script).toBeDefined();
  const file = join(tempDir(), 'output');
  const r = spawnSync(
    'bash',
    ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script as string],
    {
      cwd: dir,
      env: { PATH: process.env.PATH, GITHUB_EVENT_NAME: event, GITHUB_OUTPUT: file },
      encoding: 'utf8',
    },
  );
  return {
    status: r.status,
    stderr: r.stderr,
    output: existsSync(file) ? readFileSync(file, 'utf8') : '',
  };
}

// Each test builds a repository with about ten git processes: leave room for a loaded machine.
describe('the changes job’s filter', { timeout: 30_000 }, () => {
  it('skips the website for a pull request that changes something else', () => {
    expect(filter('pull_request', 'notes/other.txt')).toBe('website=false\n');
  });

  it('does not take a sibling name for the website folder', () => {
    expect(filter('pull_request', 'website-notes.txt')).toBe('website=false\n');
  });

  it('runs the website for a pull request that changes website/', () => {
    expect(filter('pull_request', 'website/src/page.md')).toBe('website=true\n');
  });

  it('runs the website for a pull request that changes the workflow', () => {
    expect(filter('pull_request', '.github/workflows/ci.yml')).toBe('website=true\n');
  });

  it('runs the website on every push', () => {
    expect(filter('push', 'notes/other.txt')).toBe('website=true\n');
  });

  it('fails, and writes no answer, when the diff cannot be made', () => {
    // A checkout of one commit has no HEAD^1: the website checks must not quietly switch off.
    const dir = tempDir();
    const git = gitIn(dir);
    git('init', '-q', '-b', 'main');
    git(
      '-c',
      'user.email=test@example.com',
      '-c',
      'user.name=Test',
      'commit',
      '-q',
      '--allow-empty',
      '-m',
      'only',
    );
    const r = runFilter(dir, 'pull_request');
    expect(r.status).not.toBe(0);
    expect(r.output).toBe('');
  });

  it('checks out enough history for the diff against the base', () => {
    const checkout = ci.jobs.changes?.steps.find((s) => s.uses?.startsWith('actions/checkout@'));
    expect(Number(checkout?.with?.['fetch-depth'])).toBeGreaterThanOrEqual(2);
  });
});
