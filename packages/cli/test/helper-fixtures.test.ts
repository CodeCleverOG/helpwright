/**
 * On real Flutter: the Dart helper answers every Code Query method on every
 * fixture with results that pass the protocol schemas (the client checks each one), and the
 * normalized trees match each fixture's golden NCM snapshot (`expected/ncm.json`).
 *
 * The snapshot holds, per fixture: the files, their declarations, the `uiTree` of every
 * declaration that builds UI, the `calls` of every closure in those trees, the `constValue` of
 * every top-level variable, and the `typeOf` of every declaration. Review changes to it in the
 * git diff (`pnpm test:update` rewrites it). Needs the built helper and resolved fixtures, so it
 * runs in `pnpm test:fixtures`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CodeQueryResult, Ncm } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import { findHelper, openAnalysis, type Helper } from '../src/dart/helper.ts';
import { dartSdkPath, findFlutterSdk } from '../src/dart/toolchain.ts';
import { readGetxTranslations } from '../src/resources/getx.ts';
import { tableStrings } from '../src/resources/strings.ts';
import { expectGolden, type GoldenArtifacts } from './harness.ts';

const fixturesDir = join(import.meta.dirname, '..', '..', '..', 'fixtures');
const enabled = process.env.HELPWRIGHT_FLUTTER_TESTS === '1';
const fixtures = readdirSync(fixturesDir, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .sort();

const quiet = { debug: () => undefined };

function closureHandles(node: unknown, out: Set<string>): void {
  if (Array.isArray(node)) {
    for (const n of node) closureHandles(n, out);
  } else if (node !== null && typeof node === 'object') {
    const n = node as Record<string, unknown>;
    if (n.t === 'closure' && typeof n.handle === 'string') out.add(n.handle);
    for (const v of Object.values(n)) closureHandles(v, out);
  }
}

async function open(dir: string): Promise<Helper> {
  return openAnalysis(findHelper(process.env, false), {
    env: process.env,
    log: quiet,
    root: dir,
    sdkPath: dartSdkPath(findFlutterSdk(dir, process.env)),
    exclude: [],
  });
}

type Declaration = CodeQueryResult<'declarations'>['declarations'][number];

async function snapshotOf(dir: string) {
  const helper = await open(dir);
  try {
    const { diagnostics } = await helper.request('diagnostics', {});
    expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);

    const { files } = await helper.request('files', {});
    const declarations: Record<string, Declaration[]> = {};
    for (const file of files) {
      declarations[file] = (await helper.request('declarations', { file })).declarations;
    }
    const all = Object.values(declarations).flat();

    const trees: Record<string, Ncm> = {};
    const values: Record<string, Ncm> = {};
    const types: Record<string, string | null> = {};
    for (const d of all) {
      // Handles and symbols resolve back to the same declaration.
      expect((await helper.request('resolve', { decl: d.decl })).declaration).toEqual(d);
      const bySymbol = (await helper.request('resolve', { symbol: d.symbol })).declaration;
      if (all.filter((o) => o.symbol === d.symbol).length === 1) expect(bySymbol).toEqual(d);
      for (const s of d.supertypes) {
        expect((await helper.request('isSubtype', { type: d.symbol, of: s })).subtype).toBe(true);
      }

      types[d.symbol] = (await helper.request('typeOf', { decl: d.decl })).type;
      const { tree } = await helper.request('uiTree', { decl: d.decl });
      if (tree !== null) trees[d.symbol] = tree;
      if (d.kind === 'variable') {
        values[d.symbol] = (await helper.request('constValue', { decl: d.decl })).value;
      }
    }

    // What creating each class does (its constructors), where that calls anything.
    const constructors: Record<string, CodeQueryResult<'calls'>['calls']> = {};
    for (const d of all.filter((d) => d.kind === 'class')) {
      const { calls } = await helper.request('calls', { closure: d.decl });
      if (calls.length > 0) constructors[d.symbol] = calls;
    }

    // Every closure reachable from the trees, values and calls, until none is new.
    const calls: Record<string, CodeQueryResult<'calls'>['calls']> = {};
    const pending = new Set<string>();
    closureHandles([trees, values, constructors], pending);
    while (pending.size > 0) {
      const handle = [...pending].sort()[0] as string;
      pending.delete(handle);
      const result = (await helper.request('calls', { closure: handle })).calls;
      calls[handle] = result;
      const found = new Set<string>();
      closureHandles(result, found);
      for (const h of found) if (!(h in calls)) pending.add(h);
    }
    const sortedCalls = Object.fromEntries(
      Object.entries(calls).sort(([a], [b]) => (a < b ? -1 : 1)),
    );
    return { files, declarations, types, trees, values, constructors, calls: sortedCalls };
  } finally {
    await helper.close();
  }
}

describe.runIf(enabled)('the Dart helper on the fixtures', () => {
  // Each fixture has its own helper session, so they run in parallel.
  describe.concurrent('every fixture', () => {
    it.each(fixtures)(
      '%s: every method follows the contract, and the NCM matches the golden snapshot',
      async (name) => {
        const dir = join(fixturesDir, name);
        const snapshot = await snapshotOf(dir);
        // Same code, same answers: the golden comparison fails on any change between sessions.
        expectGolden(snapshot, join(dir, 'expected', 'ncm.json'));
      },
      180_000,
    );
  });

  it('reads GetX translations into exactly the golden strings', async () => {
    const dir = join(fixturesDir, 'nav_getx');
    const golden = JSON.parse(
      readFileSync(join(dir, 'expected', 'artifacts.json'), 'utf8'),
    ) as GoldenArtifacts;
    const helper = await open(dir);
    try {
      const { table, warnings } = await readGetxTranslations(helper, 'en');
      expect(warnings).toEqual([]);
      const strings = (table === null ? [] : tableStrings(table)).map((n) => {
        const source: { extractor?: string } = { ...n.source };
        delete source.extractor;
        return { ...n, source };
      });
      expect(strings).toEqual(golden.nodes.filter((n) => n.kind === 'string' && n.key !== null));
    } finally {
      await helper.close();
    }
  });

  it('answers protocol errors with JSON-RPC errors and keeps serving', async () => {
    const helper = await open(join(fixturesDir, 'no_l10n'));
    try {
      const fail = (p: Promise<unknown>) =>
        p.then(
          () => expect.fail('expected an error'),
          (e: unknown) => (e as Error).message,
        );
      expect(await fail(helper.request('declarations', { file: 'lib/nope.dart' }))).toContain(
        '(-32003)',
      );
      expect(await fail(helper.request('declarations', { file: '../x.dart' }))).toContain(
        '(-32602)',
      );
      expect(
        await fail(helper.request('uiTree', { decl: 'package:no_l10n/x.dart#Nope' })),
      ).toContain('(-32002)');
      expect(
        await fail(helper.request('calls', { closure: 'closure:lib/main.dart:999:1' })),
      ).toContain('(-32002)');
      expect(
        (await helper.request('resolve', { decl: 'package:no_l10n/x.dart#Nope' })).declaration,
      ).toBeNull();
      expect((await helper.request('resolve', { symbol: 'nope#Nothing' })).declaration).toBeNull();
      expect(
        (await helper.request('isSubtype', { type: 'nope#Nothing', of: 'flutter#Widget' })).subtype,
      ).toBe(false);
      // Still serving after the errors.
      expect((await helper.request('files', {})).files).toContain('lib/main.dart');
    } finally {
      await helper.close();
    }
  });

  it('applies exclude globs to files', async () => {
    const dir = join(fixturesDir, 'no_l10n');
    const helper = await openAnalysis(findHelper(process.env, false), {
      env: process.env,
      log: quiet,
      root: dir,
      sdkPath: dartSdkPath(findFlutterSdk(dir, process.env)),
      exclude: ['lib/screens/**'],
    });
    try {
      const { files } = await helper.request('files', {});
      expect(files.some((f) => f.startsWith('lib/screens/'))).toBe(false);
      expect(files).toContain('lib/main.dart');
    } finally {
      await helper.close();
    }
  });
});
