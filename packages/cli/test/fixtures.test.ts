/**
 * Checks the hand-written golden artifacts of the fixture apps until the engine can produce
 * them: each file is canonical and sorted, passes the real artifacts schema and its integrity
 * checks, and every source location points at the code it describes. Line numbers are what
 * hand-written goldens get wrong most easily, so they are checked against the fixture's files.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Artifacts, HelpwrightConfig, validate } from '@helpwright/core';
import { parse as parseYaml } from 'yaml';
import { type GoldenArtifacts, fromGolden, goldenText } from './harness.ts';

const root = join(import.meta.dirname, '..', '..', '..');
const fixturesDir = join(root, 'fixtures');
const fixtures = readdirSync(fixturesDir).filter((d) =>
  existsSync(join(fixturesDir, d, 'pubspec.yaml')),
);
const manifest = (
  JSON.parse(
    readFileSync(join(root, 'schemas', 'v1', 'examples', 'artifacts.json'), 'utf8'),
  ) as Artifacts
).manifest;

type Item = GoldenArtifacts['nodes'][number];
interface Src {
  file: string;
  line: number;
  symbol?: string;
}

const edgeKey = (e: Item) =>
  JSON.stringify([e['from'], e['type'], e['to'], e['mode'] ?? '', e['when'] ?? []]);
const isSorted = (keys: string[]) => keys.every((k, i) => i === 0 || (keys[i - 1] ?? '') < k);

it('there are fixtures, each with its golden artifacts', () => {
  expect(fixtures.length).toBeGreaterThanOrEqual(12);
  for (const f of fixtures)
    expect(existsSync(join(fixturesDir, f, 'expected', 'artifacts.json'))).toBe(true);
});

describe.each(fixtures)('fixture %s', (name) => {
  const dir = join(fixturesDir, name);
  const text = readFileSync(join(dir, 'expected', 'artifacts.json'), 'utf8');
  const golden = JSON.parse(text) as GoldenArtifacts;
  const lines = new Map<string, string[]>();
  const lineAt = (s: Src): string | undefined => {
    if (!lines.has(s.file)) {
      const path = join(dir, s.file);
      lines.set(s.file, existsSync(path) ? readFileSync(path, 'utf8').split('\n') : []);
    }
    return lines.get(s.file)?.[s.line - 1];
  };

  it('is canonical JSON with nodes and edges sorted, so diffs stay small', () => {
    expect(text).toBe(goldenText(golden));
    expect(isSorted(golden.nodes.map((n) => n['id'] as string))).toBe(true);
    expect(isSorted(golden.edges.map(edgeKey))).toBe(true);
  });

  it('has no hashes or extractor names (decided in and)', () => {
    for (const item of [...golden.nodes, ...golden.edges]) {
      expect(item).not.toHaveProperty('hash');
      expect(item.source ?? {}).not.toHaveProperty('extractor');
    }
  });

  it('passes the artifacts schema and its integrity checks', () => {
    const r = validate(Artifacts, fromGolden(golden, manifest));
    if (!r.ok) expect.fail(r.issues.map((i) => `${i.path}: ${i.message}`).join('\n'));
  });

  it('points every source at an existing line of the fixture', () => {
    for (const item of [...golden.nodes, ...golden.edges]) {
      if (!item.source) continue;
      const s = item.source as unknown as Src;
      expect(
        lineAt(s)?.trim(),
        `${JSON.stringify(item).slice(0, 80)} → ${s.file}:${s.line}`,
      ).toBeTruthy();
    }
  });

  it('points screens at their class and strings at their text', () => {
    for (const n of golden.nodes) {
      const s = n.source as unknown as Src;
      const line = lineAt(s) ?? '';
      // A screen whose symbol is a class is sourced at that class. A top-level function
      // (`showCustomDialog`) owns an inline dialog too: its symbol has no dot, and the line is
      // the widget, not a class.
      if (
        n['kind'] === 'screen' &&
        s.symbol &&
        !s.symbol.includes('.') &&
        /^\s*class /.test(line)
      ) {
        expect(line, n['id'] as string).toContain(`class ${s.symbol}`);
      }
      if (n['kind'] === 'string') {
        const key = n['key'] as string | null;
        const value = Object.values(n['values'] as Record<string, string>)[0] ?? '';
        if (key === null) {
          // A literal: its text starts on this line. Adjacent literals ('Delete ' 'account') are
          // joined, and template placeholders are written `$name` in Dart (`${a.name}` is named
          // after its last identifier). A text a method changed (`toUpperCase()`) is
          // written in another case.
          const next = [1, 2].map((i) => lineAt({ ...s, line: s.line + i }) ?? '');
          const named = (x: string) => x.replace(/\$\{[\w.]*?(\w+)\}/g, '$$$1').toLowerCase();
          const joined = named([line, ...next].join('\n').replace(/['"]\s*['"]/g, ''));
          const text = value.replace(/\{(\w+)\}/g, '$$$1').toLowerCase();
          const at = `${n['id'] as string} at ${s.file}:${s.line}`;
          // A template with a value Helpwright knows in place (`'Sorted: ${order.label}'` for each sort
          // order, `'${shares[i].toInt()}%'`) is the text users see: it starts with what
          // is written before the value.
          const composed = text.includes('$') ? undefined : joined.match(/'([^'$]*)\$\{?\w/)?.[1];
          if (composed !== undefined && !joined.includes(text))
            expect(text.startsWith(composed), at).toBe(true);
          else {
            expect(named(line), at).toContain(text.split(' ')[0]);
            expect(joined, at).toContain(text);
          }
        } else {
          // A translation: its line holds the key (last segment for nested JSON) and the text
          // of the locale that file is. Locale keys are sorted, so that text is one of the
          // values, not always the first.
          const values = Object.values(n['values'] as Record<string, string>);
          const at = `${n['id'] as string} at ${s.file}:${s.line}`;
          // Written as the file has it: `add_item` for slang's `addItem` (`key_case`).
          const loose = (t: string) => t.replace(/[_-]/g, '').toLowerCase();
          expect(loose(line), at).toContain(loose(key.split('.').at(-1) ?? ''));
          // slang's linked text (`@:home.title is empty`) and plural map (`items: {`) are read
          // into the text users see, so only the key is on the line.
          const rewritten = line.includes('@:') || /\{\s*$/.test(line);
          if (!rewritten)
            expect(
              values.some((text) => line.includes(text)),
              at,
            ).toBe(true);
        }
      }
    }
  });

  it('puts every action, field, message and setting on exactly one screen', () => {
    const owners = new Map<string, number>();
    for (const e of golden.edges) {
      if (e['type'] === 'contains')
        owners.set(e['to'] as string, (owners.get(e['to'] as string) ?? 0) + 1);
    }
    for (const n of golden.nodes) {
      if (['action', 'field', 'message', 'setting'].includes(n['kind'] as string)) {
        expect(owners.get(n['id'] as string), n['id'] as string).toBe(1);
      }
    }
  });

  it('has a valid .helpwright/helpwright.yaml when it has one', () => {
    const config = join(dir, '.helpwright', 'helpwright.yaml');
    if (!existsSync(config)) return;
    const r = validate(HelpwrightConfig, parseYaml(readFileSync(config, 'utf8')));
    if (!r.ok) expect.fail(r.issues.map((i) => `${i.path}: ${i.message}`).join('\n'));
  });

  it('lists every screen once in the paths index', () => {
    const screens = golden.nodes.filter((n) => n['kind'] === 'screen').map((n) => n['id']);
    expect(golden.derived.paths.screens.map((s) => s.screen)).toEqual(screens);
  });
});
