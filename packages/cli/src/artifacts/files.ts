/**
 * The artifacts on disk ("Storage in the repo"): how one app's artifacts are split into files, read
 * back, and written. Every file has sorted keys, sorted items and a final newline, so the same artifacts
 * is always the same bytes and a change shows as a small, readable git diff.
 *
 *   overview.json            the app at a glance, read first by an agent (not read back)
 *   manifest.json            the scan manifest
 *   nav.json                 nav sections and route groups
 *   screens/<screen>.json    a screen, the elements it contains and their validations
 *   conditions.json          conditions
 *   platform.json            permissions and deep links
 *   strings.json             string nodes without their texts (key, params, source, hash)
 *   strings/<locale>.json    string id → text, for one locale
 *   edges.jsonl              one edge per line
 *   derived/paths.json  flows.json  errors.json  gaps.json
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { Artifacts, Overview, type ArtifactEdge, type ArtifactNode } from '@helpwright/core';
import { newerFormat } from '../output.ts';
import { overview } from './overview.ts';

/** A JSON value with object keys sorted at every level. */
function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, sortKeys(v)]),
    );
  }
  return value;
}

const json = (value: unknown) => `${JSON.stringify(sortKeys(value), null, 2)}\n`;
const byId = <T extends { id: string }>(a: T, b: T) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** One app's artifacts as files: relative path → content. Throws on a node no file holds (a bug). */
export function artifactFiles(artifacts: Artifacts): Map<string, string> {
  const files = new Map<string, string>();
  const placed = new Set<string>();
  const put = (path: string, nodes: ArtifactNode[]) => {
    for (const n of nodes) placed.add(n.id);
    files.set(path, json([...nodes].sort(byId)));
  };
  const nodes = new Map(artifacts.nodes.map((n) => [n.id, n]));
  const ofKind = (...kinds: ArtifactNode['kind'][]) =>
    artifacts.nodes.filter((n) => kinds.includes(n.kind));

  files.set('overview.json', json(Overview.parse(overview(artifacts))));
  files.set('manifest.json', json(artifacts.manifest));
  put('nav.json', ofKind('nav_section', 'route_group'));
  put('conditions.json', ofKind('condition'));
  put('platform.json', ofKind('permission', 'deep_link'));

  // A screen's file: the screen first, then what it contains and their validations, by id.
  const contained = new Map<string, string[]>();
  const validations = new Map<string, string[]>();
  for (const e of artifacts.edges) {
    const m = e.type === 'contains' ? contained : e.type === 'validates' ? validations : null;
    m?.set(e.from, [...(m.get(e.from) ?? []), e.to]);
  }
  for (const screen of ofKind('screen')) {
    const inside = (contained.get(screen.id) ?? []).filter((id) => !placed.has(id));
    const rules = inside.flatMap((id) => validations.get(id) ?? []).filter((id) => !placed.has(id));
    const members = [...new Set([...inside, ...rules])]
      .map((id) => nodes.get(id))
      .filter((n): n is ArtifactNode => n !== undefined)
      .sort(byId);
    for (const n of [screen, ...members]) placed.add(n.id);
    files.set(`screens/${screen.id.slice('screen.'.length)}.json`, json([screen, ...members]));
  }

  const strings = ofKind('string').sort(byId);
  const texts = new Map<string, Record<string, string>>();
  for (const s of strings) {
    if (s.kind !== 'string') continue;
    for (const [locale, text] of Object.entries(s.values)) {
      texts.set(locale, { ...(texts.get(locale) ?? {}), [s.id]: text });
    }
  }
  put(
    'strings.json',
    strings.map(
      (s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== 'values')) as ArtifactNode,
    ),
  );
  for (const [locale, table] of texts) files.set(`strings/${locale}.json`, json(table));

  const unplaced = artifacts.nodes.filter((n) => !placed.has(n.id)).map((n) => n.id);
  if (unplaced.length) throw new Error(`artifact nodes with no file: ${unplaced.join(', ')}`);

  files.set('edges.jsonl', artifacts.edges.map((e) => `${JSON.stringify(sortKeys(e))}\n`).join(''));
  files.set('derived/paths.json', json(artifacts.derived.paths));
  files.set('derived/flows.json', json(artifacts.derived.flows));
  files.set('derived/errors.json', json(artifacts.derived.errors));
  files.set('derived/gaps.json', json(artifacts.derived.gaps));
  return files;
}

/** Reads one app's artifacts from their folder and checks them against the contract. */
export function readArtifacts(dir: string): Artifacts {
  const read = (path: string) => readFileSync(join(dir, path), 'utf8');
  const list = (path: string) => JSON.parse(read(path)) as ArtifactNode[];
  const nodes: ArtifactNode[] = [
    ...list('nav.json'),
    ...list('conditions.json'),
    ...list('platform.json'),
  ];
  const screensDir = join(dir, 'screens');
  if (existsSync(screensDir)) {
    for (const f of readdirSync(screensDir)
      .filter((f) => f.endsWith('.json'))
      .sort())
      nodes.push(...list(`screens/${f}`));
  }
  const values = new Map<string, Record<string, string>>();
  const stringsDir = join(dir, 'strings');
  if (existsSync(stringsDir)) {
    for (const f of readdirSync(stringsDir)
      .filter((f) => f.endsWith('.json'))
      .sort()) {
      const locale = f.slice(0, -'.json'.length);
      for (const [id, text] of Object.entries(
        JSON.parse(read(`strings/${f}`)) as Record<string, string>,
      ))
        values.set(id, { ...(values.get(id) ?? {}), [locale]: text });
    }
  }
  for (const s of list('strings.json'))
    nodes.push({ ...s, values: values.get(s.id) ?? {} } as ArtifactNode);
  const edges = read('edges.jsonl')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as ArtifactEdge);
  const parse = (path: string): unknown => JSON.parse(read(path));
  const manifest = parse('manifest.json');
  newerFormat(join(dir, 'manifest.json'), manifest);
  return Artifacts.parse({
    manifest,
    nodes: nodes.sort(byId),
    edges,
    derived: {
      paths: parse('derived/paths.json'),
      flows: parse('derived/flows.json'),
      errors: parse('derived/errors.json'),
      gaps: parse('derived/gaps.json'),
    },
  });
}

function filesUnder(dir: string, prefix = ''): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? filesUnder(join(dir, e.name), `${prefix}${e.name}/`) : [`${prefix}${e.name}`],
  );
}

/**
 * Makes `dir` hold exactly `files` (relative path → content). The artifacts folder belongs to
 * Helpwright (the artifacts are never hand-edited), so anything else in it is removed: a deleted screen's file, or
 * the old layout after a second app is added. Unchanged files are not rewritten.
 * Returns what changed.
 */
export function writeFiles(
  dir: string,
  files: ReadonlyMap<string, string>,
): { written: string[]; removed: string[] } {
  const written: string[] = [];
  const removed: string[] = [];
  for (const path of filesUnder(dir).sort()) {
    if (files.has(path)) continue;
    rmSync(join(dir, path));
    removed.push(path);
  }
  for (const [path, content] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const file = join(dir, path);
    if (existsSync(file) && readFileSync(file, 'utf8') === content) continue;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    written.push(path);
  }
  removeEmptyDirs(dir);
  return { written, removed };
}

function removeEmptyDirs(dir: string): void {
  if (!existsSync(dir)) return;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const sub = join(dir, e.name);
    removeEmptyDirs(sub);
    if (readdirSync(sub).length === 0) rmdirSync(sub);
  }
}
