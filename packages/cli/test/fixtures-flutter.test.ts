/**
 * On real Flutter. Every fixture is scanned once from a copy of its prepared
 * folder (`scripts/check-fixtures.sh` prepares the fixtures just before) and the artifacts read back
 * as its golden artifacts (the only test of each fixture's full output); these scans run in
 * parallel. What doesn't depend on the fixture's code runs on one fixture per kind of `helpwright
 * prepare` (nothing to generate, gen-l10n, build_runner): a fresh copy (its files git keeps, new
 * ones included, as after `git clone`; never ignored build output) fails `helpwright scan` with exit 4
 * and the pub get fix; then `helpwright init`, `helpwright prepare` and `helpwright scan` succeed and a second scan
 * changes no byte; a scan of a copy in another folder writes the same bytes. It needs
 * Flutter and the built helper, so it runs in `pnpm test:fixtures` (`HELPWRIGHT_FLUTTER_TESTS=1`), not
 * in `pnpm test`.
 */
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DiffReport } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import { tempDir } from './fake-project.ts';
import { readArtifacts } from '../src/artifacts/files.ts';
import {
  expectGolden,
  goldenView,
  runHelpwright,
  runHelpwrightAsync,
  type HelpwrightRun,
} from './harness.ts';

const fixturesDir = fileURLToPath(new URL('../../../fixtures/', import.meta.url));
const enabled = process.env.HELPWRIGHT_FLUTTER_TESTS === '1';
const fixtures = readdirSync(fixturesDir, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .sort();

/** Every file under a folder, path → content. */
function snapshot(dir: string, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) Object.assign(out, snapshot(full, `${prefix}${name}/`));
    else out[`${prefix}${name}`] = readFileSync(full, 'utf8');
  }
  return out;
}

function freshCopy(name: string): string {
  const files = spawnSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', name],
    {
      cwd: fixturesDir,
      encoding: 'utf8',
    },
  )
    .stdout.split('\0')
    .filter((f) => f !== '');
  const dir = tempDir();
  for (const f of files) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    copyFileSync(join(fixturesDir, f), join(dir, f));
  }
  return join(dir, name);
}

/** One fixture per kind of `helpwright prepare`: nothing to generate, gen-l10n, build_runner. */
const fromScratch = ['no_l10n', 'l10n_gen', 'nav_auto_route'];

/**
 * A copy of a fixture as `scripts/check-fixtures.sh` left it: its files and the generated code,
 * with only the parts of `.dart_tool/` a scan reads, and without its golden files or old output.
 */
function preparedCopy(name: string): string {
  const from = join(fixturesDir, name);
  const keepTool = new Set(['package_config.json', 'package_graph.json', 'version']);
  const dir = join(tempDir(), name);
  cpSync(from, dir, {
    recursive: true,
    filter: (src) => {
      const rel = relative(from, src).split(sep);
      if (rel[0] === 'expected' || rel[0] === 'build') return false;
      if (rel[0] === '.helpwright' && (rel[1] === 'artifacts' || rel[1] === 'cache')) return false;
      if (rel[0] === '.dart_tool' && rel.length > 1)
        return rel.length === 2 && keepTool.has(rel[1] ?? '');
      return true;
    },
  });
  return dir;
}

/** The checks every successful scan of a fixture passes. */
function expectScanned(name: string, dir: string, scan: HelpwrightRun): void {
  expect(scan.envelope.errors).toEqual([]);
  expect(scan.exitCode).toBe(0);
  // No two different texts, and no two different conditions, share an id.
  expect(
    scan.envelope.warnings.filter((w) => (w as { code: string }).code === 'id_collision'),
  ).toEqual([]);
  expect(scan.envelope.data).toMatchObject({
    apps: [{ root: '.', name }],
    stopped_after: 'write',
  });
  // The written artifacts read back as the golden artifacts.
  const artifacts = join(dir, '.helpwright', 'artifacts');
  expectGolden(
    goldenView(readArtifacts(artifacts)),
    join(fixturesDir, name, 'expected', 'artifacts.json'),
  );
  // The scan reports the gaps as written, each once.
  const written: Record<string, number> = {};
  for (const g of readArtifacts(artifacts).derived.gaps)
    written[g.kind] = (written[g.kind] ?? 0) + 1;
  const reported = (scan.envelope.data as { apps: { facts: { gaps: object } }[] }).apps[0];
  expect(reported?.facts.gaps).toEqual(written);
}

describe.runIf(enabled)('fixtures on real Flutter', () => {
  describe.concurrent('every fixture', () => {
    it.each(fixtures)(
      '%s: a scan writes the golden artifacts',
      async (name) => {
        const dir = preparedCopy(name);
        expectScanned(name, dir, await runHelpwrightAsync(dir, ['scan']));
      },
      300_000,
    );
  });

  it.each(fromScratch)(
    '%s: scan fails before prepare, then init → prepare → scan pass, and a rescan changes nothing',
    (name) => {
      const dir = freshCopy(name);

      const before = runHelpwright(dir, ['scan']);
      expect(before.exitCode).toBe(4);
      expect(before.envelope.errors[0]).toMatchObject({
        code: 'dependencies_not_resolved',
        fix: 'Run: flutter pub get',
      });

      expect(runHelpwright(dir, ['init']).exitCode).toBe(0);
      const prepare = runHelpwright(dir, ['prepare']);
      expect(prepare.envelope.errors).toEqual([]);
      expect(prepare.envelope.warnings).toEqual([]);
      expectScanned(name, dir, runHelpwright(dir, ['scan']));

      // Determinism: a rescan, a new analysis session, changes no byte.
      const artifacts = join(dir, '.helpwright', 'artifacts');
      const bytes = snapshot(artifacts);
      const again = runHelpwright(dir, ['scan']);
      expect(again.envelope.data).toMatchObject({ changes: { written: [], removed: [] } });
      expect(snapshot(artifacts)).toEqual(bytes);
    },
    300_000,
  );

  // Paths in the artifacts are relative to the app, so one fixture shows it for all.
  it('a copy in another folder writes the same bytes, and the old artifacts folder goes', () => {
    const dir = preparedCopy('no_l10n');
    expect(runHelpwright(dir, ['scan']).exitCode).toBe(0);
    const bytes = snapshot(join(dir, '.helpwright', 'artifacts'));
    const elsewhere = join(tempDir(), 'another', 'clone');
    cpSync(dir, elsewhere, { recursive: true });
    rmSync(join(elsewhere, '.helpwright', 'artifacts'), { recursive: true });
    // An artifacts folder under its old name (before) is removed, with a warning.
    mkdirSync(join(elsewhere, '.helpwright', 'model'), { recursive: true });
    writeFileSync(join(elsewhere, '.helpwright', 'model', 'manifest.json'), '{}');
    const moved = runHelpwright(elsewhere, ['scan']);
    expect(moved.exitCode).toBe(0);
    expect(moved.envelope.warnings.map((w) => (w as { code: string }).code)).toContain(
      'old_artifacts_removed',
    );
    expect(existsSync(join(elsewhere, '.helpwright', 'model'))).toBe(false);
    expect(snapshot(join(elsewhere, '.helpwright', 'artifacts'))).toEqual(bytes);
  }, 300_000);

  // Change detection on real code: git and the helper's fingerprints, not a fake.
  it('helpwright diff: reformatting and comments list nothing, a changed text does', () => {
    const dir = preparedCopy('no_l10n');
    expect(runHelpwright(dir, ['scan']).exitCode).toBe(0);
    const kb = join(dir, '.helpwright', 'kb', 'screens', 'home.md');
    mkdirSync(dirname(kb), { recursive: true });
    writeFileSync(kb, '---\nid: kb.screen.home\n---\n\nThe home screen [ref:screen.home].\n');
    const run = (cmd: string, args: string[]) => {
      const r = spawnSync(cmd, args, { cwd: dir, encoding: 'utf8' });
      expect(r.status, r.stderr).toBe(0);
    };
    run('git', ['init', '-q']);
    run('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', 'add', '-A']);
    run('git', [
      '-c',
      'user.name=T',
      '-c',
      'user.email=t@example.com',
      'commit',
      '-q',
      '-m',
      'base',
    ]);
    const home = join(dir, 'lib', 'screens', 'home_screen.dart');
    const text = readFileSync(home, 'utf8');
    writeFileSync(
      home,
      `// A comment on top.\n\n${text.replace('  @override', '  /// Builds it.\n\n  @override')}`,
    );
    run('dart', ['format', '--line-length', '40', 'lib']);
    expect(runHelpwright(dir, ['scan']).exitCode).toBe(0);
    const same = runHelpwright(dir, ['diff', '--base', 'HEAD']);
    expect(same.envelope.errors).toEqual([]);
    expect(same.envelope.data).toMatchObject({
      counts: {
        code: { added: 0, removed: 0, changed: 0 },
        facts: { added: 0, removed: 0, meaning: 0, text: 0 },
      },
    });
    expect(same.exitCode).toBe(0);

    writeFileSync(home, readFileSync(home, 'utf8').replace("'扫描'", "'Scan a code'"));
    expect(runHelpwright(dir, ['scan']).exitCode).toBe(0);
    const changed = runHelpwright(dir, ['diff', '--base', 'HEAD']);
    const data = changed.envelope.data as DiffReport;
    expect(data.counts.code.changed).toBeGreaterThan(0);
    expect(data.check.map((c) => c.id).concat(data.stale.map((s) => s.id))).toContain(
      'kb.screen.home',
    );
    expect(changed.exitCode).toBe(2);
  }, 300_000);
});
