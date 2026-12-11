/** A fixture app with its rulebook (from its lock file), golden artifacts and NCM snapshot. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CodeQueryResult, Invoke, Ncm } from '@helpwright/core';
import { readConfig } from '../src/config.ts';
import { loadApp } from '../src/dart/detect.ts';
import { appFacts } from '../src/project-commands.ts';
import { builtinProfiles } from '../src/profiles/builtin.ts';
import type { Types } from '../src/profiles/match.ts';
import type { PathEnv } from '../src/profiles/path.ts';
import { loadRulebook } from '../src/profiles/rulebook.ts';

export const fixturesDir = join(import.meta.dirname, '..', '..', '..', 'fixtures');

type Declaration = CodeQueryResult<'declarations'>['declarations'][number];
interface Snapshot {
  declarations: Record<string, Declaration[]>;
  trees: Record<string, Ncm | null>;
  values: Record<string, Ncm>;
  constructors: Record<string, { call: Invoke }[]>;
  calls: Record<string, { call: Invoke }[]>;
}
interface GoldenNode {
  id: string;
  kind: string;
  source: { file: string; line: number; symbol: string; confidence: string };
  element?: string;
  gesture?: string;
  effects?: { kind: string }[];
  type?: string;
  key?: string | null;
  label?: string | null;
  title?: string | null;
  text?: string;
  routes?: string[];
  values?: Record<string, string>;
}
interface GoldenEdge {
  from: string;
  type: string;
  to: string;
  mode?: string;
  source?: { file: string; line: number; confidence: string };
}

export function loadFixture(fixture: string) {
  const dir = join(fixturesDir, fixture);
  const read = (f: string): unknown => JSON.parse(readFileSync(join(dir, 'expected', f), 'utf8'));
  const ncm = read('ncm.json') as Snapshot;
  const artifacts = read('artifacts.json') as { nodes: GoldenNode[]; edges: GoldenEdge[] };
  const app = loadApp(fixturesDir, dir);
  if (!app) throw new Error(`${fixture} is not an app`);
  const book = loadRulebook(builtinProfiles(), 'flutter', appFacts(app), readConfig(dir));
  const declarations = Object.values(ncm.declarations).flat();
  const supertypes = new Map(declarations.map((d) => [d.symbol, d.supertypes]));
  const types: Types = { supertypes: (s) => supertypes.get(s) ?? [] };
  const invokes: Invoke[] = [];
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v !== null && typeof v === 'object') {
      if ((v as { t?: unknown }).t === 'invoke') invokes.push(v as Invoke);
      Object.values(v).forEach(walk);
    }
  };
  walk([ncm.trees, ncm.values, ncm.constructors, ncm.calls]);
  const at = (file: string, line: number) =>
    invokes.filter((i) => i.span.file === file && i.span.line === line);
  const node = (id: string | null | undefined) => artifacts.nodes.find((n) => n.id === id);
  const env: PathEnv = { book, types };
  return { app, artifacts, ncm, book, env, at, node, declarations, invokes };
}

export type Fixture = ReturnType<typeof loadFixture>;
