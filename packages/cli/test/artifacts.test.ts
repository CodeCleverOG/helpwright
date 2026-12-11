/**
 * Hashes, derived indexes, the artifact files and rename detection, on small hand-made graphs.
 * (Every fixture's full artifacts are checked against its golden in `engine-fixtures.test.ts`, and
 * written twice and from another path in `fixtures-flutter.test.ts`.)
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Artifacts } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import type { Extraction } from '../src/engine/extract.ts';
import { buildArtifacts, type ScanFacts } from '../src/artifacts/build.ts';
import { MAX_PATHS, pathsIndex } from '../src/artifacts/derived.ts';
import { artifactFiles, readArtifacts, writeFiles } from '../src/artifacts/files.ts';
import { overview } from '../src/artifacts/overview.ts';
import { canonical } from '../src/artifacts/hash.ts';
import { detectRenames, editDistance } from '../src/artifacts/rename.ts';
import { artifactDirs } from '../src/project-commands.ts';
import { HelpwrightError } from '../src/output.ts';
import { tempDir, write } from './fake-project.ts';

type Node = Extraction['nodes'][number];
type Edge = Extraction['edges'][number];

const src = (line: number, file = 'lib/a.dart') => ({
  file,
  line,
  symbol: 'A.build',
  extractor: 'test',
  confidence: 'exact' as const,
});
const at = (line: number) => ({ source: src(line) });

const str = (id: string, values: Record<string, string>, key: string | null = null): Node => ({
  id,
  kind: 'string',
  key,
  values,
  ...at(1),
});
const screen = (id: string, entry = false, title: string | null = null): Node => ({
  id,
  kind: 'screen',
  type: 'page',
  title,
  routes: [],
  entry,
  ...at(2),
});
const action = (id: string, label: string | null, line = 3): Node => ({
  id,
  kind: 'action',
  element: 'button',
  label,
  ...at(line),
});
const contains = (from: string, to: string): Edge => ({ from, type: 'contains', to });
const nav = (from: string, to: string, extra: Partial<Edge> = {}): Edge => ({
  from,
  type: 'navigates_to',
  to,
  mode: 'push',
  source: src(9),
  ...extra,
});

/** A small app: Login (entry) → Sign in → Home; a Settings screen nothing opens. */
function extraction(over: Partial<Extraction> = {}): Extraction {
  return {
    nodes: [
      action('action.login.sign_in', 'string.signIn'),
      screen('screen.home'),
      screen('screen.login', true, 'string.lit.login'),
      screen('screen.settings'),
      str('string.lit.login', { en: 'Login' }),
      str('string.signIn', { en: 'Sign in', ar: 'تسجيل الدخول' }, 'signIn'),
    ],
    edges: [
      contains('screen.login', 'action.login.sign_in'),
      nav('action.login.sign_in', 'screen.home'),
    ],
    gaps: [],
    submits: [],
    packagesRead: [],
    collisions: [],
    inventory: [],
    codeIndex: { declarations: [], edges: [] },
    reached: [],
    excluded: [],
    ...over,
  };
}

const facts: ScanFacts = {
  toolVersion: '0.0.0',
  app: { name: 'demo', version: '1.0.0', root: '.' },
  platforms: ['ios', 'android'],
  defaultLocale: 'en',
  profiles: ['flutter/core'],
  toolchain: { dart: '3.11.5', flutter: '3.41.8' },
};

const hashOf = (artifacts: Artifacts, id: string) => artifacts.nodes.find((n) => n.id === id)?.hash;

function edit(e: Extraction, id: string, change: (n: Record<string, unknown>) => void) {
  const copy = structuredClone(e);
  const n = copy.nodes.find((x) => x.id === id) as Record<string, unknown> | undefined;
  if (!n) throw new Error(id);
  change(n);
  return copy;
}

describe('hashes', () => {
  const base = buildArtifacts(extraction(), facts);

  it('are 8 hex characters, the same on every build', () => {
    expect(hashOf(base, 'action.login.sign_in')).toMatchObject({
      meaning: expect.stringMatching(/^[0-9a-f]{8}$/) as unknown,
      text: expect.stringMatching(/^[0-9a-f]{8}$/) as unknown,
    });
    expect(buildArtifacts(extraction(), facts)).toEqual(base);
  });

  it('ignore location: moving code changes neither hash', () => {
    const moved = edit(extraction(), 'action.login.sign_in', (n) => {
      n.source = { ...src(120, 'lib/other.dart'), symbol: 'B.build', extractor: 'other' };
    });
    expect(hashOf(buildArtifacts(moved, facts), 'action.login.sign_in')).toEqual(
      hashOf(base, 'action.login.sign_in'),
    );
  });

  it('a change in the default locale is a text change only, on every node that shows the text', () => {
    const e = edit(extraction(), 'string.signIn', (n) => {
      n.values = { en: 'Log in', ar: 'تسجيل الدخول' };
    });
    const artifacts = buildArtifacts(e, facts);
    for (const id of ['action.login.sign_in', 'string.signIn']) {
      expect(hashOf(artifacts, id)?.meaning).toBe(hashOf(base, id)?.meaning);
      expect(hashOf(artifacts, id)?.text).not.toBe(hashOf(base, id)?.text);
    }
    // A screen that doesn't show it is untouched.
    expect(hashOf(artifacts, 'screen.login')).toEqual(hashOf(base, 'screen.login'));
  });

  it('a change in another locale only changes neither hash', () => {
    const e = edit(extraction(), 'string.signIn', (n) => {
      n.values = { en: 'Sign in', ar: 'دخول', de: 'Anmelden' };
    });
    const artifacts = buildArtifacts(e, facts);
    for (const id of ['action.login.sign_in', 'string.signIn'])
      expect(hashOf(artifacts, id)).toEqual(hashOf(base, id));
  });

  it('a new target, a new condition or a new parent is a meaning change', () => {
    const retarget = extraction();
    retarget.edges[1] = nav('action.login.sign_in', 'screen.settings');
    const gated = extraction({
      nodes: [
        ...extraction().nodes,
        {
          id: 'condition.plan.premium',
          kind: 'condition',
          type: 'plan',
          expression: 'plan == premium',
          ...at(4),
        },
      ],
    });
    gated.edges[1] = nav('action.login.sign_in', 'screen.home', {
      when: ['condition.plan.premium'],
    });
    const moved = extraction();
    moved.edges[0] = contains('screen.settings', 'action.login.sign_in');
    for (const e of [retarget, gated, moved]) {
      const h = hashOf(buildArtifacts(e, facts), 'action.login.sign_in');
      expect(h?.meaning).not.toBe(hashOf(base, 'action.login.sign_in')?.meaning);
      expect(h?.text).toBe(hashOf(base, 'action.login.sign_in')?.text);
    }
  });

  it("a screen text's wording is a text change; a new text or condition a meaning change", () => {
    const shows = (texts: { text: string; when?: string[] }[], values = { en: 'Welcome' }) =>
      hashOf(
        buildArtifacts(
          extraction({
            nodes: [
              ...extraction().nodes.map((n) => (n.id === 'screen.login' ? { ...n, texts } : n)),
              str('string.lit.welcome', values),
              {
                id: 'condition.plan.premium',
                kind: 'condition',
                type: 'plan',
                expression: 'plan == premium',
                ...at(4),
              },
            ],
          }),
          facts,
        ),
        'screen.login',
      );
    const one = shows([{ text: 'string.lit.welcome' }]);
    const reworded = shows([{ text: 'string.lit.welcome' }], { en: 'Hello' });
    expect(reworded?.meaning).toBe(one?.meaning);
    expect(reworded?.text).not.toBe(one?.text);
    const gated = shows([{ text: 'string.lit.welcome', when: ['condition.plan.premium'] }]);
    const two = shows([{ text: 'string.lit.welcome' }, { text: 'string.lit.login' }]);
    for (const h of [gated, two]) expect(h?.meaning).not.toBe(one?.meaning);
    expect(one?.meaning).not.toBe(hashOf(base, 'screen.login')?.meaning);
  });

  it('a new element on a screen leaves the screen meaning alone', () => {
    const e = extraction();
    e.nodes.push(action('action.login.help', null, 5));
    e.edges.push(contains('screen.login', 'action.login.help'));
    expect(hashOf(buildArtifacts(e, facts), 'screen.login')).toEqual(hashOf(base, 'screen.login'));
  });

  it('a condition is hashed by content, so renumbered opaque conditions do not churn', () => {
    const withCond = (id: string) => {
      const e = extraction({
        nodes: [
          ...extraction().nodes,
          { id, kind: 'condition', type: 'opaque', expression: 'x > 1', ...at(4) },
        ],
      });
      e.edges[1] = nav('action.login.sign_in', 'screen.home', { when: [id] });
      return hashOf(buildArtifacts(e, facts), 'action.login.sign_in');
    };
    expect(withCond('condition.opaque.login_1')).toEqual(withCond('condition.opaque.login_2'));
  });

  it('a validation rule change is a meaning change of the field', () => {
    const form = (rule: string) => {
      const e = extraction({
        nodes: [
          ...extraction().nodes,
          {
            id: 'field.login.password',
            kind: 'field',
            label: null,
            input_type: 'text',
            required: true,
            secure: true,
            ...at(6),
          },
          {
            id: 'validation.login.password_min_length',
            kind: 'validation',
            rule,
            message: null,
            ...at(7),
          },
        ],
      });
      e.edges.push(contains('screen.login', 'field.login.password'), {
        from: 'field.login.password',
        type: 'validates',
        to: 'validation.login.password_min_length',
      });
      return hashOf(buildArtifacts(e, facts), 'field.login.password')?.meaning;
    };
    expect(form('min_length:6')).not.toBe(form('min_length:8'));
  });

  it('a missing label: whether it is missing is meaning, its candidates are text', () => {
    const missing = (candidate: string) =>
      edit(extraction(), 'action.login.sign_in', (n) => {
        n.label = null;
        n.unresolved = [{ part: 'label', reason: 'native_code', candidates: [candidate] }];
      });
    const a = hashOf(buildArtifacts(missing('string.signIn'), facts), 'action.login.sign_in');
    const b = hashOf(buildArtifacts(missing('string.lit.login'), facts), 'action.login.sign_in');
    expect(a?.meaning).toBe(b?.meaning);
    expect(a?.text).not.toBe(b?.text);
    expect(a?.meaning).not.toBe(hashOf(base, 'action.login.sign_in')?.meaning);
  });

  it('where a tap reaches is not part of either hash', () => {
    const pointed = (line: number) =>
      edit(extraction(), 'action.login.sign_in', (n) => {
        n.reaches = [{ symbol: 'Store.save', file: 'lib/store.dart', line }];
      });
    const a = hashOf(buildArtifacts(pointed(4), facts), 'action.login.sign_in');
    const b = hashOf(buildArtifacts(pointed(40), facts), 'action.login.sign_in');
    expect(a).toEqual(b);
    expect(a).toEqual(hashOf(base, 'action.login.sign_in'));
  });

  it('a missing effect is meaning, where its trail was lost is not', () => {
    const lost = (line: number, symbol = 'sdk#vibrate') =>
      edit(extraction(), 'action.login.sign_in', (n) => {
        n.unresolved = [
          { part: 'effect', reason: 'not_found', symbol, file: 'lib/login.dart', line },
        ];
      });
    const a = hashOf(buildArtifacts(lost(4), facts), 'action.login.sign_in');
    expect(a).toEqual(hashOf(buildArtifacts(lost(40), facts), 'action.login.sign_in'));
    const other = hashOf(buildArtifacts(lost(4, 'sdk#beep'), facts), 'action.login.sign_in');
    expect(a?.meaning).not.toBe(other?.meaning);
    expect(a?.meaning).not.toBe(hashOf(base, 'action.login.sign_in')?.meaning);
  });

  it('canonical JSON sorts keys at every level and drops undefined', () => {
    expect(canonical({ b: 1, a: { d: [2, { y: 1, x: undefined }], c: null } })).toBe(
      '{"a":{"c":null,"d":[2,{"y":1}]},"b":1}',
    );
  });
});

describe('derived: paths', () => {
  const s = (id: string, entry = false) => ({ id, kind: 'screen' as const, entry });
  const a = (id: string) => ({ id, kind: 'action' as const });
  /** `screen.x` contains `action.x.<to>` → `screen.<to>`. */
  function graph(entries: string[], links: [string, string][], dialogs: string[] = []) {
    const names = new Set([...entries, ...links.flat()]);
    const nodes = [
      ...[...names].map((n) => ({
        ...s(`screen.${n}`, entries.includes(n)),
        ...(dialogs.includes(n) ? { type: 'dialog' as const } : {}),
      })),
      ...links.map(([f, t]) => a(`action.${f}.${t}`)),
    ];
    const edges = links.flatMap(([f, t]) => [
      { from: `screen.${f}`, type: 'contains' as const, to: `action.${f}.${t}` },
      { from: `action.${f}.${t}`, type: 'navigates_to' as const, to: `screen.${t}` },
    ]);
    return pathsIndex(nodes, edges);
  }
  const hopsTo = (p: ReturnType<typeof pathsIndex>, id: string) =>
    p.screens.find((x) => x.screen === `screen.${id}`)?.paths.map((x) => x.hops.map((h) => h.to));

  it('finds every shortest path, sorted by id; cycles and self-links end', () => {
    const p = graph(
      ['a'],
      [
        ['a', 'c'],
        ['a', 'b'],
        ['b', 'd'],
        ['c', 'd'],
        ['d', 'a'],
        ['d', 'd'],
      ],
    );
    expect(p.entries).toEqual(['screen.a']);
    expect(hopsTo(p, 'a')).toEqual([[]]);
    expect(hopsTo(p, 'd')).toEqual([
      ['screen.b', 'screen.d'],
      ['screen.c', 'screen.d'],
    ]);
  });

  it('keeps a hop’s via; a screen-started hop and a tap to the same screen are two hops', () => {
    const p = pathsIndex(
      [s('screen.home', true), s('screen.sign_in'), a('action.home.go')],
      [
        { from: 'screen.home', type: 'contains', to: 'action.home.go' },
        { from: 'action.home.go', type: 'navigates_to', to: 'screen.sign_in' },
        { from: 'screen.home', type: 'navigates_to', to: 'screen.sign_in', via: 'redirect' },
      ],
    );
    expect(p.screens.find((x) => x.screen === 'screen.sign_in')?.paths).toEqual([
      { start: 'screen.home', hops: [{ action: 'action.home.go', to: 'screen.sign_in' }] },
      {
        start: 'screen.home',
        hops: [{ action: 'screen.home', to: 'screen.sign_in', via: 'redirect' }],
      },
    ]);
  });

  it('starts paths at an orphan no entry reaches, so one lost link costs that link', () => {
    // a is the entry; nothing opens b, which opens c and d.
    const p = graph(
      ['a'],
      [
        ['b', 'c'],
        ['c', 'd'],
      ],
    );
    expect(p.roots).toEqual(['screen.b']);
    expect(hopsTo(p, 'b')).toEqual([[]]);
    expect(hopsTo(p, 'c')).toEqual([['screen.c']]);
    expect(hopsTo(p, 'd')).toEqual([['screen.c', 'screen.d']]);
    expect(p.screens.find((x) => x.screen === 'screen.d')?.paths[0]?.start).toBe('screen.b');
    expect(pathsIndex([], [])).toEqual({ entries: [], screens: [] });
  });

  it('keeps only the paths from an entry when an orphan reaches a screen by as many hops', () => {
    const p = graph(
      ['a'],
      [
        ['a', 'z'],
        ['o', 'z'],
      ],
    );
    expect(p.screens.find((x) => x.screen === 'screen.z')?.paths).toEqual([
      { start: 'screen.a', hops: [{ action: 'action.a.z', to: 'screen.z' }] },
    ]);
  });

  it('keeps the paths from an entry when an orphan also reaches a screen, even by fewer hops', () => {
    // a → x → y → z from the entry; the orphan o opens z directly.
    const p = graph(
      ['a'],
      [
        ['a', 'x'],
        ['x', 'y'],
        ['y', 'z'],
        ['o', 'z'],
      ],
    );
    expect(p.roots).toEqual(['screen.o']);
    expect(p.screens.find((x) => x.screen === 'screen.z')?.paths).toEqual([
      {
        start: 'screen.a',
        hops: [
          { action: 'action.a.x', to: 'screen.x' },
          { action: 'action.x.y', to: 'screen.y' },
          { action: 'action.y.z', to: 'screen.z' },
        ],
      },
    ]);
  });

  it('roots a loop at its first page by id before any dialog, which a page opens', () => {
    // A dialog and the page that opens it open each other; the dialog's id sorts first.
    const p = graph(
      [],
      [
        ['details', 'a_confirm'],
        ['a_confirm', 'details'],
      ],
      ['a_confirm'],
    );
    expect(p.roots).toEqual(['screen.details']);
    expect(hopsTo(p, 'a_confirm')).toEqual([['screen.a_confirm']]);
    // Only dialogs left: the first by id.
    expect(
      graph(
        [],
        [
          ['b', 'a'],
          ['a', 'b'],
        ],
        ['a', 'b'],
      ).roots,
    ).toEqual(['screen.a']);
  });

  it('roots a loop of screens that only open each other at its first screen by id', () => {
    // q ⇄ p, both opened only by each other; r opened by p. No entry at all.
    const p = graph(
      [],
      [
        ['q', 'p'],
        ['p', 'q'],
        ['p', 'r'],
      ],
    );
    expect(p.entries).toEqual([]);
    expect(p.roots).toEqual(['screen.p']);
    expect(hopsTo(p, 'q')).toEqual([['screen.q']]);
    expect(hopsTo(p, 'r')).toEqual([['screen.r']]);
    // Every screen has a place, and the result doesn't depend on input order.
    expect(p.screens.every((x) => x.paths.length > 0)).toBe(true);
    const reversed = graph(
      [],
      [
        ['p', 'r'],
        ['p', 'q'],
        ['q', 'p'],
      ],
    );
    expect(reversed).toEqual(p);
  });

  it('keeps the shortest from any entry, and no more than MAX_PATHS', () => {
    const wide: [string, string][] = [];
    for (let i = 0; i < MAX_PATHS + 5; i++) wide.push(['a', `m${i}`], [`m${i}`, 'z']);
    const p = graph(['a', 'y'], [...wide, ['y', 'z']]);
    expect(hopsTo(p, 'z')).toEqual([['screen.z']]);
    const q = graph(['a'], wide);
    expect(hopsTo(q, 'z')).toHaveLength(MAX_PATHS);
    expect(hopsTo(q, 'z')?.[0]).toEqual(['screen.m0', 'screen.z']);
  });

  it('starts tabs at their nav section; an entry screen inside a tab is not its own entry', () => {
    const p = pathsIndex(
      [s('screen.home', true), s('screen.more'), { id: 'nav_section.home', kind: 'nav_section' }],
      [{ from: 'screen.home', type: 'reached_via', to: 'nav_section.home' }],
    );
    expect(p.entries).toEqual(['nav_section.home']);
    expect(p.screens[0]).toEqual({
      screen: 'screen.home',
      paths: [{ start: 'nav_section.home', hops: [] }],
    });
    // Nothing opens More: an orphan, its own start.
    expect(p.roots).toEqual(['screen.more']);
    expect(p.screens[1]).toEqual({
      screen: 'screen.more',
      paths: [{ start: 'screen.more', hops: [] }],
    });
  });
});

describe('derived: flows and errors, manifest coverage', () => {
  it('a submit is a flow through its fields; its validations and error messages are errors', () => {
    const e = extraction({
      nodes: [
        ...extraction().nodes,
        {
          id: 'field.login.email',
          kind: 'field',
          label: null,
          input_type: 'email',
          required: true,
          secure: false,
          ...at(6),
        },
        {
          id: 'field.login.password',
          kind: 'field',
          label: null,
          input_type: 'text',
          required: false,
          secure: true,
          ...at(7),
        },
        {
          id: 'validation.login.email_required',
          kind: 'validation',
          rule: 'required',
          message: null,
          ...at(8),
        },
        { id: 'message.login.wrong', kind: 'message', type: 'error', text: null, ...at(9) },
        { id: 'message.login.hi', kind: 'message', type: 'info', text: null, ...at(9) },
        {
          id: 'condition.state.failed',
          kind: 'condition',
          type: 'state',
          expression: 'failed',
          ...at(9),
        },
      ],
      submits: [
        {
          action: 'action.login.sign_in',
          screen: 'screen.login',
          fields: ['field.login.email', 'field.login.password'],
        },
      ],
      gaps: [
        { kind: 'opaque_ui', file: 'lib/a.dart', line: 1, detail: 'x' },
        { kind: 'opaque_ui', file: 'lib/a.dart', line: 1, detail: 'x' },
        { kind: 'unresolved_string', file: 'lib/a.dart', line: 2, detail: 'gone' },
        { kind: 'unresolved_string', file: 'lib/b.dart', line: 3, detail: 'gone' },
      ],
      packagesRead: ['fancy_ui'],
    });
    e.edges.push(
      contains('screen.login', 'field.login.email'),
      contains('screen.login', 'field.login.password'),
      contains('screen.login', 'message.login.wrong'),
      contains('screen.login', 'message.login.hi'),
      { from: 'field.login.email', type: 'validates', to: 'validation.login.email_required' },
      {
        from: 'action.login.sign_in',
        type: 'triggers',
        to: 'message.login.wrong',
        when: ['condition.state.failed'],
        source: src(9),
      },
    );
    const artifacts = buildArtifacts(e, facts);
    expect(artifacts.derived.flows).toEqual([
      {
        id: 'flow.login.sign_in',
        end_reason: 'submit',
        steps: [
          'screen.login',
          'field.login.email',
          'field.login.password',
          'action.login.sign_in',
        ],
      },
    ]);
    expect(artifacts.derived.errors).toEqual([
      {
        message: 'message.login.wrong',
        screens: ['screen.login'],
        triggers: ['action.login.sign_in'],
        fields: [],
        conditions: ['condition.state.failed'],
      },
      {
        message: 'validation.login.email_required',
        screens: ['screen.login'],
        triggers: ['action.login.sign_in'],
        fields: ['field.login.email'],
        conditions: [],
      },
    ]);
    expect(artifacts.manifest.coverage).toMatchObject({
      opaque_ui: 1,
      unresolved_strings: 1,
      orphan_screens: 1,
      actions_labeled: 1,
      packages_without_profile: ['fancy_ui'],
    });
  });

  it('the manifest: sorted platforms, locales from the strings, no commit or time', () => {
    const m = buildArtifacts(extraction(), facts).manifest;
    expect(m.platforms).toEqual(['android', 'ios']);
    expect(m.locales).toEqual(['ar', 'en']);
    expect(m.coverage.nodes).toEqual({ action: 1, screen: 3, string: 2 });
    expect(m.coverage.confidence).toEqual({ exact: 7, inferred: 0, traced: 0 });
    expect(Object.keys(m)).not.toContain('commit');
  });

  it('a broken graph is never built (an edge to a node that does not exist)', () => {
    const e = extraction();
    e.edges.push(nav('action.login.sign_in', 'screen.gone'));
    expect(() => buildArtifacts(e, facts)).toThrow(/unknown node screen.gone/);
  });
});

function snapshot(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string, prefix: string) => {
    for (const name of readdirSync(d).sort()) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) walk(full, `${prefix}${name}/`);
      else out[`${prefix}${name}`] = readFileSync(full, 'utf8');
    }
  };
  walk(dir, '');
  return out;
}

describe('artifact files', () => {
  const artifacts = buildArtifacts(extraction(), facts);

  it('splits by kind, with sorted keys and a final newline; strings per locale', () => {
    const files = artifactFiles(artifacts);
    expect([...files.keys()].sort()).toEqual([
      'conditions.json',
      'derived/errors.json',
      'derived/flows.json',
      'derived/gaps.json',
      'derived/paths.json',
      'edges.jsonl',
      'manifest.json',
      'nav.json',
      'overview.json',
      'platform.json',
      'screens/home.json',
      'screens/login.json',
      'screens/settings.json',
      'strings.json',
      'strings/ar.json',
      'strings/en.json',
    ]);
    expect(JSON.parse(files.get('strings/ar.json') ?? '')).toEqual({
      'string.signIn': 'تسجيل الدخول',
    });
    expect(files.get('strings.json')).not.toContain('values');
    const login = JSON.parse(files.get('screens/login.json') ?? '') as { id: string }[];
    expect(login.map((n) => n.id)).toEqual(['screen.login', 'action.login.sign_in']);
    expect(files.get('edges.jsonl')?.split('\n')[0]).toBe(
      '{"from":"action.login.sign_in","mode":"push","source":{"confidence":"exact","extractor":"test","file":"lib/a.dart","line":9,"symbol":"A.build"},"to":"screen.home","type":"navigates_to"}',
    );
    for (const text of files.values()) expect(text.endsWith('\n')).toBe(true);
  });

  it('round-trips: what is written reads back as the same artifacts (the overview is not read)', () => {
    const dir = tempDir();
    writeFiles(dir, artifactFiles(artifacts));
    expect(readArtifacts(dir)).toEqual(artifacts);
  });

  it('reads the beta’s format 0 and stops at a newer Helpwright’s', () => {
    const dir = tempDir();
    writeFiles(dir, artifactFiles(artifacts));
    const manifest = join(dir, 'manifest.json');
    const text = readFileSync(manifest, 'utf8');
    writeFileSync(manifest, text.replace('"schema_version": 1', '"schema_version": 0'));
    expect(readArtifacts(dir).manifest.schema_version).toBe(0);
    writeFileSync(manifest, text.replace('"schema_version": 1', '"schema_version": 2'));
    expect(() => readArtifacts(dir)).toThrow(/written by a newer helpwright \(format 2/);
  });

  it('writing twice is byte-identical and rewrites nothing; stale files go', () => {
    const dir = tempDir();
    write(join(dir, 'screens/old.json'), '[]\n');
    write(join(dir, 'notes/stray.txt'), 'x');
    const first = writeFiles(dir, artifactFiles(artifacts));
    expect(first.removed).toEqual(['notes/stray.txt', 'screens/old.json']);
    const bytes = snapshot(dir);
    expect(writeFiles(dir, artifactFiles(buildArtifacts(extraction(), facts)))).toEqual({
      written: [],
      removed: [],
    });
    expect(snapshot(dir)).toEqual(bytes);
    expect(Object.keys(bytes)).not.toContain('notes/stray.txt');
  });

  it('non-English screen ids make valid file names', () => {
    const e = extraction();
    e.nodes.push(screen('screen.首页'));
    const files = artifactFiles(buildArtifacts(e, facts));
    const dir = tempDir();
    writeFiles(dir, files);
    expect(readArtifacts(dir).nodes.map((n) => n.id)).toContain('screen.首页');
  });

  it('throws on a node no file holds (an element on no screen is a bug)', () => {
    const e = extraction();
    e.nodes.push(action('action.nowhere.x', null));
    expect(() => artifactFiles(buildArtifacts(e, facts))).toThrow(/no file: action.nowhere.x/);
  });
});

describe('artifact folders (multi-app layout)', () => {
  const app = (root: string, name: string) =>
    ({ root, pubspec: { name } }) as Parameters<typeof artifactDirs>[0][number];

  it('one app: .helpwright/artifacts; several: .helpwright/artifacts/<name>; one name twice: an error', () => {
    const one = app('.', 'shop');
    expect([...artifactDirs([one]).values()]).toEqual(['.helpwright/artifacts']);
    const [a, b] = [app('apps/shop', 'shop'), app('apps/admin', 'admin')];
    expect([...artifactDirs([a, b]).values()]).toEqual([
      '.helpwright/artifacts/shop',
      '.helpwright/artifacts/admin',
    ]);
    expect(() => artifactDirs([a, app('other/shop', 'shop')])).toThrow(HelpwrightError);
  });
});

describe('rename detection', () => {
  const artifactsWith = (
    id: string,
    label: string,
    key: string | null,
    parent = 'screen.login',
  ) => {
    const e = extraction({
      nodes: [
        action(id, 'string.x'),
        screen('screen.home'),
        screen('screen.login', true),
        screen('screen.profile'),
        str('string.x', { en: label }, key),
      ],
      edges: [contains(parent, id), nav(id, 'screen.home')],
    });
    return buildArtifacts(e, facts);
  };

  it('same l10n key, moved to another screen: a rename', () => {
    const before = artifactsWith('action.login.export', 'Export data', 'export');
    const after = artifactsWith('action.profile.export', 'Export data', 'export', 'screen.profile');
    expect(detectRenames(before, after)).toEqual([
      { from: 'action.login.export', to: 'action.profile.export', score: 9 },
    ]);
  });

  it('a relabelled literal with the same effect and screen: a rename', () => {
    const before = artifactsWith('action.login.forgot_password', 'Forgot password?', null);
    const after = artifactsWith('action.login.reset_password', 'Reset password?', null);
    expect(detectRenames(before, after).map((r) => r.to)).toEqual(['action.login.reset_password']);
  });

  it('a tie, a weak match or a different kind stays removed + added', () => {
    const before = artifactsWith('action.login.a', 'Alpha', null);
    const tie = buildArtifacts(
      extraction({
        nodes: [
          action('action.login.b', 'string.x'),
          action('action.login.c', 'string.x'),
          screen('screen.home'),
          screen('screen.login', true),
          str('string.x', { en: 'Alpha' }),
        ],
        edges: [
          contains('screen.login', 'action.login.b'),
          contains('screen.login', 'action.login.c'),
          nav('action.login.b', 'screen.home'),
          nav('action.login.c', 'screen.home'),
        ],
      }),
      facts,
    );
    expect(detectRenames(before, tie)).toEqual([]);
    const weak = artifactsWith('action.profile.z', 'Completely different', null, 'screen.profile');
    const unlinked = structuredClone(weak);
    unlinked.edges = unlinked.edges.filter((e) => e.type !== 'navigates_to');
    expect(detectRenames(before, unlinked)).toEqual([]);
    expect(detectRenames(before, before)).toEqual([]);
  });

  it('edit distance counts code points', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('首页', '首頁')).toBe(1);
    expect(editDistance('', 'abc')).toBe(3);
  });
});

describe('not covered: screens nothing reaches', () => {
  it('a screen no path reaches is a gap at the screen, sorted with the engine gaps', () => {
    const artifacts = buildArtifacts(
      extraction({
        gaps: [{ kind: 'unreached_widget', file: 'lib/w.dart', line: 4, detail: 'Badge' }],
      }),
      facts,
    );
    expect(artifacts.derived.gaps).toEqual([
      { kind: 'orphan_screen', detail: 'screen.settings', file: 'lib/a.dart', line: 2 },
      { kind: 'unreached_widget', detail: 'Badge', file: 'lib/w.dart', line: 4 },
    ]);
    expect(artifacts.manifest.coverage.orphan_screens).toBe(1);
  });

  it('says where code that runs creates an orphan, and nothing when none does', () => {
    const place = { symbol: 'Reminder.start', file: 'lib/r.dart', line: 7 };
    const artifacts = buildArtifacts(
      extraction({ openedAt: { 'screen.settings': [place], 'screen.home': [place] } }),
      facts,
    );
    expect(artifacts.derived.gaps).toEqual([
      {
        kind: 'orphan_screen',
        detail: 'screen.settings',
        opened_at: [place],
        file: 'lib/a.dart',
        line: 2,
      },
    ]);
    expect(buildArtifacts(extraction({ openedAt: {} }), facts).derived.gaps).toEqual([
      { kind: 'orphan_screen', detail: 'screen.settings', file: 'lib/a.dart', line: 2 },
    ]);
  });

  it('no gap when every screen is reached', () => {
    const e = extraction();
    e.nodes = e.nodes.filter((n) => n.id !== 'screen.settings');
    expect(buildArtifacts(e, facts).derived.gaps).toEqual([]);
  });
});

describe('overview', () => {
  it('the app at a glance: texts in the default locale, what each screen opens and holds', () => {
    const e = extraction();
    e.nodes.push(
      {
        id: 'nav_section.home',
        kind: 'nav_section',
        type: 'tab',
        label: 'string.signIn',
        icon: 'home',
        ...at(5),
      },
      // A title with no text in the default locale.
      str('string.lit.only_ar', { ar: 'مرحبا' }),
    );
    (e.nodes.find((n) => n.id === 'screen.home') as { title: string | null }).title =
      'string.lit.only_ar';
    // Screens are counted by type: a dialog is not a page.
    (e.nodes.find((n) => n.id === 'screen.settings') as { type: string }).type = 'dialog';
    e.edges.push({ from: 'screen.home', type: 'reached_via', to: 'nav_section.home' });
    expect(overview(buildArtifacts(e, facts))).toEqual({
      app: { name: 'demo', version: '1.0.0', root: '.' },
      default_locale: 'en',
      locales: ['ar', 'en'],
      platforms: ['android', 'ios'],
      entries: ['nav_section.home', 'screen.login'],
      roots: ['screen.settings'],
      sections: [
        {
          id: 'nav_section.home',
          type: 'tab',
          label: 'Sign in',
          icon: 'home',
          screens: ['screen.home'],
        },
      ],
      screens: [
        {
          id: 'screen.home',
          type: 'page',
          title: null,
          routes: [],
          entry: false,
          source: 'lib/a.dart:2',
          opens: [],
          contains: {},
          orphan: false,
        },
        {
          id: 'screen.login',
          type: 'page',
          title: 'Login',
          routes: [],
          entry: true,
          source: 'lib/a.dart:2',
          opens: ['screen.home'],
          contains: { action: 1 },
          orphan: false,
        },
        {
          id: 'screen.settings',
          type: 'dialog',
          title: null,
          routes: [],
          entry: false,
          source: 'lib/a.dart:2',
          opens: [],
          contains: {},
          orphan: true,
        },
      ],
      flows: [],
      counts: {
        nodes: { action: 1, nav_section: 1, screen: 3, string: 3 },
        screens: { dialog: 1, page: 2 },
        edges: 3,
      },
      gaps: { orphan_screen: 1 },
      inventory: {
        ui: { total: 0, explained: 0, linked: 0 },
        strings: { shown: 0, not_ui: 0, not_explained: 0, reasons: {} },
      },
    });
  });

  it('is written as overview.json: sorted keys, the same bytes on every build', () => {
    const a = artifactFiles(buildArtifacts(extraction(), facts)).get('overview.json');
    expect(a).toBe(artifactFiles(buildArtifacts(extraction(), facts)).get('overview.json'));
    expect(Object.keys(JSON.parse(a ?? '{}') as object)).toEqual(
      [...Object.keys(JSON.parse(a ?? '{}') as object)].sort(),
    );
  });
});
