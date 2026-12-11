/**
 * The helper client against fake helpers (small Node scripts), so `pnpm test` covers the
 * protocol handling without Dart: contract checks, errors, crashes, the version check.
 * The real helper is covered in helper-fixtures.test.ts.
 */
import { chmodSync, readFileSync } from 'node:fs';
import { join, matchesGlob } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findHelper, HELPER_VERSION, openAnalysis, startHelper } from '../src/dart/helper.ts';
import { tempDir, write } from './fake-project.ts';

const quiet = { debug: () => undefined };

/**
 * A fake helper: answers each request with `answer(request)` (a JS expression body), or
 * exits when it returns `undefined`.
 */
function fakeHelper(answer: string): string {
  const file = join(tempDir(), 'fake_helper');
  write(
    file,
    `#!/usr/bin/env node
const rl = require('node:readline').createInterface({ input: process.stdin });
const answer = (req) => { ${answer} };
rl.on('line', (line) => {
  const req = JSON.parse(line);
  const res = answer(req);
  if (res === undefined) process.exit(3);
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: req.id, ...res }) + '\\n');
});
`,
  );
  chmodSync(file, 0o755);
  return file;
}

const INIT_OK = `({ result: { protocol_version: 0, analyzer: { name: 'fake', version: '${HELPER_VERSION}' }, toolchain: { dart: '3.11.5' } } })`;

function open(path: string) {
  return openAnalysis(path, {
    env: process.env,
    log: quiet,
    root: '/app',
    sdkPath: '/sdk',
    exclude: [],
  });
}

describe('helper client', () => {
  it('sends requests and returns checked results', async () => {
    const path = fakeHelper(`
      if (req.method === 'initialize') return ${INIT_OK};
      if (req.method === 'files') return { result: { files: ['lib/main.dart'] } };
      if (req.method === 'shutdown') return { result: null };`);
    const helper = await open(path);
    expect(await helper.request('files', {})).toEqual({ files: ['lib/main.dart'] });
    await helper.close();
    await helper.close(); // twice is fine
  });

  it('rejects results that break the contract', async () => {
    const path = fakeHelper(`
      if (req.method === 'initialize') return ${INIT_OK};
      if (req.method === 'files') return { result: { files: ['/abs/path.dart'] } };
      return { result: null };`);
    const helper = await open(path);
    await expect(helper.request('files', {})).rejects.toThrow(/breaks the contract: files\[0\]/);
    await helper.close();
  });

  it('turns JSON-RPC errors into helper_failed errors', async () => {
    const path = fakeHelper(`
      if (req.method === 'initialize') return ${INIT_OK};
      if (req.method === 'files') return { error: { code: -32001, message: 'Call initialize first.' } };
      return { result: null };`);
    const helper = await open(path);
    await expect(helper.request('files', {})).rejects.toMatchObject({
      code: 'helper_failed',
      message: 'Helper error in files (-32001): Call initialize first.',
    });
    await helper.close();
  });

  it('fails pending and later requests when the helper exits', async () => {
    const path = fakeHelper(`
      if (req.method === 'initialize') return ${INIT_OK};
      return undefined;`); // exits without answering
    const helper = await open(path);
    await expect(helper.request('files', {})).rejects.toThrow(/helper stopped \(exit 3\)/);
    await expect(helper.request('files', {})).rejects.toThrow(/helper stopped/);
    await helper.close();
  });

  it('fails on output that is not JSON', async () => {
    const file = join(tempDir(), 'noisy');
    write(file, '#!/bin/sh\necho "Building..."\nsleep 5\n');
    chmodSync(file, 0o755);
    const helper = startHelper(file, { env: process.env, log: quiet });
    await expect(helper.request('files', {})).rejects.toThrow(/isn't JSON: Building/);
    await helper.close();
  });

  it('refuses a helper of another version', async () => {
    const path = fakeHelper(`
      if (req.method === 'initialize') return { result: { protocol_version: 0, analyzer: { name: 'fake', version: '9.9.9' }, toolchain: {} } };
      return { result: null };`);
    await expect(open(path)).rejects.toThrow(
      `version 9.9.9, but this helpwright needs ${HELPER_VERSION}`,
    );
  });

  it('reports a helper that cannot start', async () => {
    const helper = startHelper(join(tempDir(), 'missing'), { env: process.env, log: quiet });
    await expect(helper.request('files', {})).rejects.toMatchObject({ code: 'helper_failed' });
  });
});

describe('findHelper', () => {
  it('prefers HELPWRIGHT_DART_HELPER, and says where it looked when nothing is there', () => {
    const path = fakeHelper('return { result: null };');
    expect(findHelper({ HELPWRIGHT_DART_HELPER: path }, false)).toBe(path);
    try {
      findHelper({ HELPWRIGHT_DART_HELPER: '/nowhere/helper' }, true);
      // The repo build may exist on a developer machine; then it is found instead.
    } catch (err) {
      expect(err).toMatchObject({ code: 'helper_missing' });
      expect((err as Error).message).toContain('/nowhere/helper');
    }
  });
});

describe('exclude globs', () => {
  // The Dart helper matches the same cases (analyzers/dart/test/protocol_test.dart).
  const cases = JSON.parse(
    readFileSync(join(import.meta.dirname, '../../../analyzers/dart/test/glob_cases.json'), 'utf8'),
  ) as { glob: string; path: string; matches: boolean }[];
  it.each(cases)('$glob vs $path: $matches', ({ glob, path, matches }) => {
    expect(matchesGlob(path, glob)).toBe(matches);
  });
});
