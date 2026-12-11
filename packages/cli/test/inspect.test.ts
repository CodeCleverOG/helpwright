/**
 * `helpwright status` and `helpwright show`, on the contract's example artifacts (every node kind and edge
 * type, a flow, an error, a gap, two locales) plus small changes for the cases it lacks.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Artifacts } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import { artifactFiles, writeFiles } from '../src/artifacts/files.ts';
import { gapsIndex } from '../src/artifacts/derived.ts';
import {
  ArtifactsView,
  LIST_LIMIT,
  nodeReport,
  nodeText,
  screenTree,
  similarIds,
  statusReport,
  statusText,
} from '../src/artifacts/inspect.ts';
import { run } from '../src/main.ts';
import { ExitCode, type Envelope } from '../src/output.ts';
import { tempDir } from './fake-project.ts';

const examplePath = join(import.meta.dirname, '../../../schemas/v1/examples/artifacts.json');

/** The example artifacts without its policy (policies come from `.helpwright/policies/`, not the scan). */
function example(): Artifacts {
  const artifacts = Artifacts.parse(JSON.parse(readFileSync(examplePath, 'utf8')));
  return { ...artifacts, nodes: artifacts.nodes.filter((n) => n.kind !== 'policy') };
}

/** The example with an orphan screen and missing parts on two actions. */
function withGaps(): Artifacts {
  const artifacts = structuredClone(example());
  const src = { file: 'lib/a.dart', line: 3, extractor: 'test', confidence: 'inferred' as const };
  artifacts.nodes.push({
    id: 'screen.about',
    kind: 'screen',
    type: 'page',
    title: null,
    routes: [],
    entry: false,
    source: src,
    hash: { meaning: '00000000', text: '00000000' },
  });
  for (const n of artifacts.nodes) {
    if (n.id === 'action.login.submit' || n.id === 'action.settings.scan')
      Object.assign(n, {
        unresolved: [
          { part: 'effect', reason: 'native_code', symbol: 'flutter#MethodChannel.invokeMethod' },
        ],
      });
    if (n.id === 'action.forgot_password.send')
      Object.assign(n, { unresolved: [{ part: 'label', reason: 'runtime_value' }] });
  }
  // Nothing opens About: an orphan, its own start.
  artifacts.derived.paths.screens.unshift({
    screen: 'screen.about',
    paths: [{ start: 'screen.about', hops: [] }],
  });
  artifacts.derived.paths.roots = ['screen.about'];
  artifacts.derived.gaps.push({
    kind: 'unreached_widget',
    detail: 'LegacyBadge',
    file: 'lib/badge.dart',
    line: 4,
  });
  return Artifacts.parse({
    ...artifacts,
    nodes: artifacts.nodes.sort((a, b) => (a.id < b.id ? -1 : 1)),
  });
}

async function cli(cwd: string, argv: string[]) {
  let stdout = '';
  let stderr = '';
  const code = await run(argv, {
    stdout: { write: (s: string) => (stdout += s) },
    stderr: { write: (s: string) => (stderr += s) },
    env: {},
    cwd,
  });
  return { code, stdout, stderr };
}

const envelope = (stdout: string) => JSON.parse(stdout) as Envelope;

/** A project folder holding these artifacts, in the layout `helpwright scan` writes. */
function project(all: Artifacts[]): string {
  const dir = tempDir();
  const files = new Map<string, string>();
  for (const artifacts of all) {
    const sub = all.length > 1 ? `${artifacts.manifest.app.name}/` : '';
    for (const [path, text] of artifactFiles(artifacts)) files.set(`${sub}${path}`, text);
  }
  writeFiles(join(dir, '.helpwright/artifacts'), files);
  return dir;
}

describe('gaps index', () => {
  it('keeps each gap once, drops empty locations, sorts by kind and detail before place', () => {
    const gaps = gapsIndex([
      { kind: 'unresolved_effect', file: 'lib/b.dart', line: 9, detail: 'b' },
      { kind: 'opaque_ui', file: 'lib/a.dart', line: 1, detail: 'z' },
      { kind: 'unresolved_effect', file: 'lib/a.dart', line: 5, detail: 'b' },
      { kind: 'unresolved_effect', file: 'lib/b.dart', line: 9, detail: 'b' },
      { kind: 'unread_declaration', file: '', line: 0, detail: 'h1' },
      { kind: 'unresolved_effect', file: 'lib/z.dart', line: 1, detail: 'a' },
    ]);
    expect(gaps).toEqual([
      { kind: 'opaque_ui', detail: 'z', file: 'lib/a.dart', line: 1 },
      { kind: 'unread_declaration', detail: 'h1' },
      { kind: 'unresolved_effect', detail: 'a', file: 'lib/z.dart', line: 1 },
      { kind: 'unresolved_effect', detail: 'b', file: 'lib/a.dart', line: 5 },
      { kind: 'unresolved_effect', detail: 'b', file: 'lib/b.dart', line: 9 },
    ]);
    expect(gapsIndex([])).toEqual([]);
  });
});

describe('status report', () => {
  it('counts coverage and lists every gap with its place', () => {
    const r = statusReport(withGaps());
    expect(r.coverage.screens).toEqual({
      total: 4,
      by_type: { page: 4 },
      entry: 1,
      orphan: 1,
    });
    expect(r.coverage.actions).toEqual({ total: 4, labeled: 4, with_missing_parts: 3 });
    expect(r.gaps.unresolved_effects).toEqual([
      {
        kind: 'unresolved_effect',
        detail: 'widget.onHelp',
        file: 'lib/features/settings/settings_screen.dart',
        line: 58,
      },
    ]);
    expect(r.gaps.orphan_screens).toEqual([{ id: 'screen.about', file: 'lib/a.dart', line: 3 }]);
    expect(r.gaps.unreached_widgets).toEqual([
      { kind: 'unreached_widget', detail: 'LegacyBadge', file: 'lib/badge.dart', line: 4 },
    ]);
    expect(statusText(r, '.helpwright/artifacts')).toContain(
      'widgets no screen reaches: 1\n    lib/badge.dart:4  LegacyBadge',
    );
    expect(statusText(r, '.helpwright/artifacts')).toContain(
      'screen.about  lib/a.dart:3  no code found that opens it',
    );
    const opened = {
      ...r,
      gaps: {
        ...r.gaps,
        orphan_screens: [
          {
            id: 'screen.about',
            file: 'lib/a.dart',
            line: 3,
            opened_at: [
              { symbol: 'Menu.build', file: 'lib/menu.dart', line: 9 },
              { symbol: 'Tips.show', file: 'lib/tips.dart', line: 2 },
            ],
          },
        ],
      },
    };
    expect(statusText(opened, '.helpwright/artifacts')).toContain(
      'screen.about  lib/a.dart:3  created at lib/menu.dart:9 (Menu.build) +1',
    );
    expect(r.gaps.opaque_conditions.map((c) => c.id)).toEqual(['condition.opaque.login_1']);
    expect(r.packages_without_profile).toEqual(['beamer']);
  });

  it('groups missing parts by package and symbol, most affected first', () => {
    expect(statusReport(withGaps()).gaps.missing_parts).toEqual([
      {
        package: 'flutter',
        symbol: 'flutter#MethodChannel.invokeMethod',
        parts: [{ part: 'effect', reason: 'native_code', count: 2 }],
        actions: ['action.login.submit', 'action.settings.scan'],
      },
      {
        package: null,
        symbol: null,
        parts: [{ part: 'label', reason: 'runtime_value', count: 1 }],
        actions: ['action.forgot_password.send'],
      },
    ]);
  });

  it('caps long lists in text and says so; empty artifacts have no gaps', () => {
    const artifacts = structuredClone(example());
    artifacts.derived.gaps = Array.from({ length: LIST_LIMIT + 3 }, (_, i) => ({
      kind: 'opaque_ui' as const,
      detail: `Widget${String(i).padStart(2, '0')}()`,
      file: 'lib/a.dart',
      line: i + 1,
    }));
    const text = statusText(statusReport(artifacts), '.helpwright/artifacts');
    expect(text).toContain(`UI code not understood: ${LIST_LIMIT + 3}`);
    expect(text).toContain('… 3 more (--json lists all)');
    expect(text).not.toContain('Widget12()');

    const empty = Artifacts.parse({
      manifest: example().manifest,
      nodes: [],
      edges: [],
      derived: { paths: { entries: [], screens: [] }, flows: [], errors: [], gaps: [] },
    });
    const r = statusReport(empty);
    expect(r.coverage.actions).toEqual({ total: 0, labeled: 0, with_missing_parts: 0 });
    expect(statusText(r, '.helpwright/artifacts')).toContain('Gaps: none');
  });
});

describe('show <id>', () => {
  const view = new ArtifactsView(example());

  it('gives an element its screen, edges, conditions, paths and texts in every locale', () => {
    const r = nodeReport(view, 'action.login.submit');
    expect(r?.screen).toBe('screen.login');
    expect(r?.out.map((e) => [e.type, e.to])).toEqual([
      ['triggers', 'message.login.invalid_credentials'],
    ]);
    expect(r?.in.map((e) => e.from)).toEqual(['screen.login']);
    expect(r?.conditions.map((c) => c.id)).toEqual(['condition.opaque.login_1']);
    expect(r?.paths).toEqual([{ start: 'screen.login', hops: [] }]);
    const signIn = r?.strings.find((s) => s.id === 'string.signIn');
    expect(Object.keys(signIn?.values ?? {})).toEqual(['en', 'es']);
  });

  it("shows a slider's known numbers, and ? for an unknown end", () => {
    const artifacts = structuredClone(example());
    const submit = artifacts.nodes.find((n) => n.id === 'action.login.submit');
    if (submit?.kind !== 'action') throw new Error('example changed');
    submit.element = 'slider';
    submit.range = { max: 500, divisions: 4, value: 0.25 };
    expect(new ArtifactsView(artifacts).element(submit.id)).toMatch(
      /\(slider, \? to 500, 4 steps, starts at 0\.25\)$/,
    );
  });

  it("lists a screen's elements with what each one does, and its gates", () => {
    const r = nodeReport(view, 'screen.login');
    expect(r?.out.some((e) => e.type === 'contains')).toBe(false);
    expect(r?.elements.map((e) => e.id)).toEqual([
      'action.login.forgot_password',
      'action.login.submit',
      'field.login.email',
      'message.login.invalid_credentials',
    ]);
    const forgot = r?.elements.find((e) => e.id === 'action.login.forgot_password');
    expect(forgot?.edges.map((e) => e.type)).toEqual(['navigates_to', 'gated_by']);
    expect(r?.conditions.map((c) => c.id)).toEqual([
      'condition.opaque.login_1',
      'condition.platform.not_web',
    ]);
  });

  it("lists a screen's other texts in screen order, with their conditions", () => {
    const r = nodeReport(view, 'screen.login');
    if (!r) throw new Error('screen.login');
    expect(r.strings.map((s) => s.id)).toContain('string.lit.sign_in_with_your_work_email');
    const text = nodeText(view, r);
    expect(text).not.toContain('texts:');
    expect(text).toContain(
      [
        'Texts',
        '  string.lit.welcome_back "Welcome back"',
        '  string.lit.sign_in_with_your_work_email "Sign in with your work email" when condition.platform.not_web',
      ].join('\n'),
    );
  });

  it('finds the flows and error entry of a node, and texts with non-Latin ids', () => {
    expect(nodeReport(view, 'message.reset_email_sent')?.flows).toEqual(['flow.reset_password']);
    expect(nodeReport(view, 'message.login.invalid_credentials')?.error?.triggers).toEqual([
      'action.login.submit',
    ]);
    expect(nodeReport(view, 'action.settings.scan')?.strings.map((s) => s.id)).toContain(
      'string.lit.扫描收据',
    );
    expect(nodeReport(view, 'screen.nope')).toBeNull();
  });

  it('suggests similar ids', () => {
    expect(similarIds(view.artifacts, 'login')[0]).toBe('action.login.forgot_password');
    expect(similarIds(view.artifacts, 'screen.loginn')).toEqual([]);
    expect(similarIds(view.artifacts, 'foo.email')).toContain('field.login.email');
  });
});

describe('show --screens', () => {
  it('builds a tree by entry point; every screen once; orphans apart', () => {
    const t = screenTree(new ArtifactsView(withGaps()));
    const shape = (n: { id: string; via: string | null; children: unknown[] }): unknown => ({
      id: n.id,
      via: n.via,
      children: (n.children as (typeof n)[]).map(shape),
    });
    expect(t.roots.map(shape)).toEqual([
      {
        id: 'nav_section.settings',
        via: null,
        children: [{ id: 'screen.settings', via: null, children: [] }],
      },
      {
        id: 'screen.login',
        via: null,
        children: [
          { id: 'screen.forgot_password', via: 'action.login.forgot_password', children: [] },
        ],
      },
    ]);
    expect(t.orphans.map(shape)).toEqual([{ id: 'screen.about', via: null, children: [] }]);
    expect(t.unreachable).toEqual([]);
  });

  it('handles artifacts with no screens', () => {
    const artifacts = Artifacts.parse({
      manifest: example().manifest,
      nodes: [],
      edges: [],
      derived: { paths: { entries: [], screens: [] }, flows: [], errors: [], gaps: [] },
    });
    expect(screenTree(new ArtifactsView(artifacts))).toEqual({
      roots: [],
      orphans: [],
      unreachable: [],
    });
  });
});

describe('the commands', () => {
  it('status and show read the written artifacts, in text and --json', async () => {
    const dir = project([withGaps()]);
    const status = await cli(dir, ['status']);
    expect(status.code).toBe(ExitCode.ok);
    expect(status.stdout).toContain('shoply 2.4.0+12 → .helpwright/artifacts/');
    expect(status.stdout).toContain('flutter#MethodChannel.invokeMethod: effect 2 (native_code)');
    expect(status.stdout).toContain('screen.about  lib/a.dart:3');

    const json = envelope((await cli(dir, ['status', '--json'])).stdout);
    expect(json.ok).toBe(true);
    const apps = (json.data as { apps: { artifacts: string; app: { name: string } }[] }).apps;
    expect(apps.map((a) => [a.artifacts, a.app.name])).toEqual([
      ['.helpwright/artifacts', 'shoply'],
    ]);

    const show = await cli(dir, ['show', 'screen.login']);
    expect(show.code).toBe(ExitCode.ok);
    expect(show.stdout).toContain('On this screen');
    expect(show.stdout).toContain(
      'navigates_to (push) → screen.forgot_password "Reset password" (page)',
    );
    expect(show.stdout).toContain('found at: lib/features/auth/login_screen.dart:');
    expect(show.stdout).toMatch(/ {4}es: /);

    const screens = await cli(dir, ['--json', 'show', '--screens']);
    const tree = envelope(screens.stdout).data as { orphans: { id: string }[] };
    expect(tree.orphans.map((o) => o.id)).toEqual(['screen.about']);
    const flows = await cli(dir, ['show', '--flows']);
    expect(flows.stdout).toContain('flow.reset_password  (ends in success message)');
    expect(flows.stdout).toContain('5. message.reset_email_sent');
  });

  it('reads the same artifacts from a copy in another folder the same way', async () => {
    const a = await cli(project([example()]), ['--json', 'show', 'screen.login']);
    const b = await cli(project([example()]), ['--json', 'show', 'screen.login']);
    expect(a.stdout).toBe(b.stdout);
  });

  it('names an unknown id with similar ones, and the scan when there is no artifacts', async () => {
    const dir = project([example()]);
    const r = await cli(dir, ['--json', 'show', 'login']);
    expect(r.code).toBe(ExitCode.error);
    const [error] = envelope(r.stdout).errors;
    expect(error?.code).toBe('unknown_node');
    expect(error?.fix).toBe('Run: helpwright show action.login.forgot_password');

    const none = await cli(tempDir(), ['status']);
    expect(none.code).toBe(ExitCode.error);
    expect(none.stderr).toBe(
      `error: No artifacts in .helpwright/artifacts/.\n  fix: Run: helpwright scan\n`,
    );
  });

  it('asks for a scan when the artifacts are broken or from another version', async () => {
    const dir = project([example()]);
    rmSync(join(dir, '.helpwright/artifacts/derived/gaps.json'));
    const missing = envelope((await cli(dir, ['--json', 'status'])).stdout).errors[0];
    expect(missing?.code).toBe('artifacts_unreadable');
    expect(missing?.fix).toBe('Run: helpwright scan');

    writeFileSync(join(dir, '.helpwright/artifacts/derived/gaps.json'), '{ not json');
    expect(envelope((await cli(dir, ['--json', 'status'])).stdout).errors[0]?.code).toBe(
      'artifacts_unreadable',
    );
  });

  it('with several apps, status lists all and show needs --app', async () => {
    const other = structuredClone(example());
    other.manifest.app = { name: 'admin', version: null, root: 'apps/admin' };
    const dir = project([example(), other]);

    const status = envelope((await cli(dir, ['--json', 'status'])).stdout);
    const models = (status.data as { apps: { artifacts: string }[] }).apps.map((a) => a.artifacts);
    expect(models).toEqual(['.helpwright/artifacts/admin', '.helpwright/artifacts/shoply']);
    const one = envelope((await cli(dir, ['--json', 'status', '--app', 'admin'])).stdout);
    expect((one.data as { apps: unknown[] }).apps).toHaveLength(1);

    const ambiguous = envelope((await cli(dir, ['--json', 'show', 'screen.login'])).stdout);
    expect(ambiguous.errors[0]?.code).toBe('app_required');
    expect(ambiguous.errors[0]?.fix).toBe('Run: helpwright show --app admin');
    const shown = await cli(dir, ['show', 'screen.login', '--app', 'shoply']);
    expect(shown.code).toBe(ExitCode.ok);
    const unknown = envelope((await cli(dir, ['--json', 'show', '--flows', '--app', 'x'])).stdout);
    expect(unknown.errors[0]?.code).toBe('unknown_app');
  });

  it('rejects wrong usage: no mode, two modes, extra ids, options of other commands', async () => {
    const dir = project([example()]);
    for (const argv of [
      ['show'],
      ['show', '--screens', '--flows'],
      ['show', 'a', 'b'],
      ['show', 'screen.login', '--flows'],
      ['show', '--brief'],
      ['show', '--brief', '--screens'],
      ['show', '--brief', 'login', '--flows'],
      ['status', 'x'],
      ['status', '--screens'],
      ['scan', '--app', 'x'],
    ]) {
      const r = envelope((await cli(dir, ['--json', ...argv])).stdout);
      expect(r.errors[0]?.code, argv.join(' ')).toBe('usage');
    }
  });

  it('--brief shows the compact view of one or more screens, by id or name', async () => {
    const dir = project([example()]);
    const r = await cli(dir, ['show', '--brief', 'login', 'screen.settings']);
    expect(r.code).toBe(ExitCode.ok);
    expect(r.stdout).toMatch(/^screen\.login · page · "Sign in" \[string\.signIn\]\n/);
    expect(r.stdout).toContain('\n\nscreen.settings · ');
    expect(r.stdout).not.toContain('"hash"');

    const json = envelope((await cli(dir, ['--json', 'show', '--brief', 'login'])).stdout);
    const views = (json.data as { screens: { screen: string; text: string; cut: string[] }[] })
      .screens;
    expect(views.map((v) => [v.screen, v.cut])).toEqual([['screen.login', []]]);

    const wrong = envelope(
      (await cli(dir, ['--json', 'show', '--brief', 'action.login.submit'])).stdout,
    );
    expect(wrong.errors[0]?.code).toBe('unknown_screen');
    const near = envelope((await cli(dir, ['--json', 'show', '--brief', 'logi'])).stdout);
    expect(near.errors[0]?.fix).toBe('Run: helpwright show --brief screen.login');
  });

  it('leaves the artifact files untouched', async () => {
    const dir = project([example()]);
    const before = readFileSync(join(dir, '.helpwright/artifacts/manifest.json'), 'utf8');
    mkdirSync(join(dir, 'lib'));
    await cli(dir, ['status']);
    await cli(dir, ['show', '--screens']);
    expect(readFileSync(join(dir, '.helpwright/artifacts/manifest.json'), 'utf8')).toBe(before);
  });
});
