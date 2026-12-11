import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Artifacts } from '@helpwright/core';
import { expectGolden, fromGolden, goldenText, goldenView, runHelpwright } from './harness.ts';

const root = join(import.meta.dirname, '..', '..', '..');
const exampleArtifacts = JSON.parse(
  readFileSync(join(root, 'schemas', 'v1', 'examples', 'artifacts.json'), 'utf8'),
) as Artifacts;

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'helpwright-harness-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('golden harness', () => {
  it('passes when the value equals the golden file, ignoring key order', () => {
    const file = join(dir, 'g.json');
    expectGolden({ b: [1, 2], a: 'x' }, file, true);
    expectGolden({ a: 'x', b: [1, 2] }, file, false);
  });

  it('fails with a diff when the value differs, and leaves the file alone', () => {
    const file = join(dir, 'g.json');
    expectGolden({ label: 'Sign in' }, file, true);
    expect(() => {
      expectGolden({ label: 'Log in' }, file, false);
    }).toThrow(/differs from golden file/);
    expect(readFileSync(file, 'utf8')).toBe(goldenText({ label: 'Sign in' }));
  });

  it('fails on a missing golden file and says how to create it', () => {
    expect(() => {
      expectGolden({}, join(dir, 'missing.json'), false);
    }).toThrow(/pnpm test:update/);
  });

  it('update mode writes canonical JSON (2 spaces, final newline, non-ASCII kept)', () => {
    const file = join(dir, 'nested', 'g.json');
    expectGolden({ id: 'string.lit.扫描', n: 1 }, file, true);
    expect(readFileSync(file, 'utf8')).toBe('{\n  "id": "string.lit.扫描",\n  "n": 1\n}\n');
  });

  it('treats undefined fields like absent ones', () => {
    const file = join(dir, 'g.json');
    expectGolden({ a: 1 }, file, true);
    expectGolden({ a: 1, b: undefined }, file, false);
  });

  it('runs the real CLI in a directory and returns the envelope', () => {
    const r = runHelpwright(dir, ['--version']);
    expect(r.exitCode).toBe(0);
    expect(r.envelope).toMatchObject({ ok: true, command: 'version' });
  });
});

describe('goldenView', () => {
  it('drops hashes, extractor names and the manifest, and nothing else', () => {
    const view = goldenView(exampleArtifacts);
    expect(Object.keys(view)).toEqual(['nodes', 'edges', 'derived']);
    expect(view.nodes).toHaveLength(exampleArtifacts.nodes.length);
    for (const n of view.nodes) {
      expect(n).not.toHaveProperty('hash');
      expect(n.source).not.toHaveProperty('extractor');
      expect(n.source).toHaveProperty('confidence');
    }
    const nav = view.edges.find((e) => e.type === 'navigates_to');
    expect(nav).toMatchObject({ mode: 'push', source: { line: 31, confidence: 'exact' } });
    expect(nav?.source).not.toHaveProperty('extractor');
  });

  it('round-trips through fromGolden into a valid-shaped artifacts', () => {
    const back = fromGolden(goldenView(exampleArtifacts), exampleArtifacts.manifest) as Artifacts;
    expect(back.nodes.map((n) => n.id)).toEqual(exampleArtifacts.nodes.map((n) => n.id));
    expect(back.nodes[0]?.hash).toEqual({ meaning: '00000000', text: '00000000' });
    expect(back.nodes[0]?.source.extractor).toBe('golden');
  });
});
