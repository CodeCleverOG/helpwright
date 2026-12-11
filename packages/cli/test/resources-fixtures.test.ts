/**
 * On the fixtures: the resource parsers produce exactly the golden artifacts' facts
 * that come from resource files: translations (`key` set), texts from platform files, permissions
 * and deep links. Code facts (screens, literals in Dart) come from the engine.
 *
 * GetX translations are code, read through the helper; they're checked on real Flutter in
 * `helper-fixtures.test.ts`. easy_localization's folder is code too (`EasyLocalization(path:)`,
 * read by the engine), so the test names it.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ArtifactNode, validate } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import { loadApp } from '../src/dart/detect.ts';
import { readAppResources } from '../src/resources/index.ts';
import { readEasyLocalization, type StringTable } from '../src/resources/strings.ts';
import type { GoldenArtifacts } from './harness.ts';

const fixturesDir = join(import.meta.dirname, '..', '..', '..', 'fixtures');
const fixtures = readdirSync(fixturesDir)
  .filter((d) => existsSync(join(fixturesDir, d, 'pubspec.yaml')))
  .sort();

/** Folders that the engine finds in code. */
const EASY_DIRS: Record<string, string> = {
  l10n_easy: 'assets/translations',
  l10n_regional: 'assets/translations',
};

type Item = GoldenArtifacts['nodes'][number];

/** A golden fact that a resource parser produces. */
function fromResources(n: Item): boolean {
  const file = (n.source as { file: string }).file;
  if (n.kind === 'permission' || n.kind === 'deep_link') return true;
  if (n.kind !== 'string') return false;
  // GetX tables are Dart code read through the helper (checked with real Flutter).
  return !file.endsWith('.dart');
}

function withoutExtractor<T extends { source: { extractor?: string } }>(n: T): T {
  const source = { ...n.source };
  delete source.extractor;
  return { ...n, source };
}

describe.each(fixtures)('fixture %s', (name) => {
  const dir = join(fixturesDir, name);
  const golden = JSON.parse(
    readFileSync(join(dir, 'expected', 'artifacts.json'), 'utf8'),
  ) as GoldenArtifacts;
  const app = loadApp(dir, dir);
  const tables: StringTable[] = [];
  const easy = EASY_DIRS[name];
  if (easy !== undefined) tables.push(readEasyLocalization(join(dir, easy), dir, 'en').table);

  it('reads exactly the golden facts that come from resource files', () => {
    expect(app).not.toBeNull();
    if (app === null) return;
    const r = readAppResources(app, 'en', tables);
    expect(r.warnings).toEqual([]);
    const actual = [...r.strings, ...r.permissions, ...r.deepLinks]
      .map(withoutExtractor)
      .filter((n) => fromResources(n as Item))
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    expect(actual).toEqual(golden.nodes.filter(fromResources));
  });

  it('produces schema-valid nodes, the same on every run', () => {
    if (app === null) return;
    const r = readAppResources(app, 'en', tables);
    const hash = { meaning: '00000000', text: '00000000' };
    for (const n of [...r.strings, ...r.permissions, ...r.deepLinks]) {
      const v = validate(ArtifactNode, { ...n, hash });
      if (!v.ok)
        expect.fail(`${n.id}: ${v.issues.map((i) => `${i.path}: ${i.message}`).join('; ')}`);
    }
    expect(JSON.stringify(readAppResources(app, 'en', tables))).toBe(JSON.stringify(r));
  });
});
