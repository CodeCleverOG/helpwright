/**
 * Golden-file test harness: run `helpwright` against a fixture app and compare what it produces
 * with a hand-written golden file.
 *
 * - `runHelpwright(cwd, args)` runs the real CLI (`--json`) in a directory and returns the envelope;
 *   `runHelpwrightAsync` does the same without blocking, so tests can scan in parallel.
 * - `expectGolden(actual, file)` compares a value with a golden JSON file and fails with a
 *   readable diff. With `HELPWRIGHT_UPDATE_GOLDEN=1` (`pnpm test:update`) it rewrites the file instead,
 *   so an intended change is one command, reviewed in the git diff.
 * - `goldenView(artifacts)` is the part of a scanned artifacts that golden artifacts pin down (see fixtures/README.md).
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Artifacts } from '@helpwright/core';
import { expect } from 'vitest';

const bin = fileURLToPath(new URL('../src/bin.ts', import.meta.url));

export const UPDATE_ENV = 'HELPWRIGHT_UPDATE_GOLDEN';

export interface HelpwrightRun {
  exitCode: number | null;
  envelope: { ok: boolean; command: string; data: unknown; errors: unknown[]; warnings: unknown[] };
  stderr: string;
}

/** Runs `helpwright --json <args>` with `cwd` as the working directory. */
export function runHelpwright(cwd: string, args: string[]): HelpwrightRun {
  const r = spawnSync(process.execPath, [bin, '--json', ...args], { cwd, encoding: 'utf8' });
  return {
    exitCode: r.status,
    envelope: JSON.parse(r.stdout) as HelpwrightRun['envelope'],
    stderr: r.stderr,
  };
}

/** `runHelpwright` without blocking the event loop, for tests that run in parallel. */
export function runHelpwrightAsync(cwd: string, args: string[]): Promise<HelpwrightRun> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [bin, '--json', ...args], { cwd });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (d: string) => (stdout += d));
    child.stderr.setEncoding('utf8').on('data', (d: string) => (stderr += d));
    child.on('error', fail);
    child.on('close', (exitCode) => {
      try {
        done({ exitCode, envelope: JSON.parse(stdout) as HelpwrightRun['envelope'], stderr });
      } catch (e) {
        fail(
          new Error(
            `helpwright ${args.join(' ')}: no JSON on stdout (exit ${exitCode}): ${stderr}`,
            {
              cause: e,
            },
          ),
        );
      }
    });
  });
}

/** The canonical text of a golden file: 2-space JSON and a final newline, so diffs stay small. */
export function goldenText(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/** Compares `actual` with the golden JSON `file`, or rewrites the file in update mode. */
export function expectGolden(
  actual: unknown,
  file: string,
  update = process.env[UPDATE_ENV] === '1',
): void {
  if (update) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, goldenText(actual));
    return;
  }
  if (!existsSync(file)) {
    expect.fail(
      `golden file ${file} is missing. To create it from this output, run: pnpm test:update`,
    );
  }
  const expected: unknown = JSON.parse(readFileSync(file, 'utf8'));
  // Round-trip through JSON so `undefined` fields compare like absent ones, as in the file.
  expect(JSON.parse(JSON.stringify(actual)), `differs from golden file ${file}`).toEqual(expected);
}

type Item = Record<string, unknown> & { source?: Record<string, unknown> | undefined };

/** Artifacts without what golden artifacts leave out: the manifest, node hashes and extractor rule names. */
export interface GoldenArtifacts {
  nodes: Item[];
  edges: Item[];
  derived: Artifacts['derived'];
}

function withoutKeys(item: Item, keys: string[]): Item {
  const out: Item = {};
  for (const [k, v] of Object.entries(item)) {
    if (keys.includes(k)) continue;
    out[k] =
      k === 'source' && v !== null && typeof v === 'object'
        ? withoutKeys(v as Item, ['extractor'])
        : v;
  }
  return out;
}

export function goldenView(artifacts: Artifacts): GoldenArtifacts {
  return {
    nodes: artifacts.nodes.map((n) => withoutKeys(n, ['hash'])),
    edges: artifacts.edges.map((e) => withoutKeys(e, [])),
    derived: artifacts.derived,
  };
}

/**
 * The inverse, for checking golden files with the real artifacts schema: fills in placeholder hashes, an
 * extractor and a manifest, so `Artifacts` validates shapes and integrity (every referenced id exists).
 */
export function fromGolden(golden: GoldenArtifacts, manifest: Artifacts['manifest']): unknown {
  const fill = (item: Item): Item =>
    item.source === undefined ? item : { ...item, source: { ...item.source, extractor: 'golden' } };
  return {
    manifest,
    nodes: golden.nodes.map((n) => ({
      ...fill(n),
      hash: { meaning: '00000000', text: '00000000' },
    })),
    edges: golden.edges.map(fill),
    derived: golden.derived,
  };
}
