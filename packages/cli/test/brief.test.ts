/**
 * The compact screen view for agents (`helpwright show --brief`). On every fixture's golden
 * artifacts, each screen's view holds every id a KB section about that screen may cite, and the
 * views together hold every screen, element and text; plus the cases fixtures lack (texts only in
 * another locale, long lists cut and said so, non-Latin ids) and determinism.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Artifacts, type ArtifactNode } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import { BRIEF_LIMITS, screenBrief, screenIdOf } from '../src/artifacts/brief.ts';
import { ArtifactsView } from '../src/artifacts/inspect.ts';
import { type GoldenArtifacts, fromGolden } from './harness.ts';

const root = join(import.meta.dirname, '..', '..', '..');
const fixturesDir = join(root, 'fixtures');
const fixtures = readdirSync(fixturesDir).filter((d) =>
  existsSync(join(fixturesDir, d, 'expected', 'artifacts.json')),
);
const example = Artifacts.parse(
  JSON.parse(readFileSync(join(root, 'schemas', 'v1', 'examples', 'artifacts.json'), 'utf8')),
);

function fixture(name: string): Artifacts {
  const golden = JSON.parse(
    readFileSync(join(fixturesDir, name, 'expected', 'artifacts.json'), 'utf8'),
  ) as GoldenArtifacts;
  return Artifacts.parse(fromGolden(golden, example.manifest));
}

/** The words of a view, without the brackets and punctuation around ids. */
const tokens = (text: string) =>
  new Set(text.split(/\s+/).map((t) => t.replace(/^[[(]+|[\]),;:]+$/g, '')));

const TEXT_KEYS = ['title', 'label', 'hint', 'text', 'message'] as const;

/** Ids a node shows text through: its text fields, label versions, candidates, effect texts. */
function stringsOf(n: ArtifactNode): string[] {
  const out: string[] = [];
  for (const k of TEXT_KEYS) {
    const v = (n as Record<string, unknown>)[k];
    if (typeof v === 'string') out.push(v);
  }
  if (n.kind === 'screen') out.push(...(n.texts ?? []).map((t) => t.text));
  if (n.kind === 'action') {
    out.push(...(n.label_variants ?? []).map((v) => v.label));
    for (const u of n.unresolved ?? []) out.push(...(u.candidates ?? []));
    for (const x of n.effects ?? []) out.push(...(x.texts ?? []));
  }
  return out;
}

/**
 * What a KB section about this screen may cite, worked out from the artifacts independently of
 * the view: the screen, what it contains, the validations of its fields, the messages, screens,
 * permissions and tabs its edges name, the flows it is in, and every text all of those show.
 */
function citable(a: Artifacts, screen: string): Set<string> {
  const nodes = new Map(a.nodes.map((n) => [n.id, n]));
  const members = a.edges
    .filter((e) => e.type === 'contains' && e.from === screen)
    .map((e) => e.to);
  const own = new Set([screen, ...members]);
  const ids = new Set(own);
  for (const e of a.edges) {
    if (own.has(e.from) && e.type !== 'contains' && e.type !== 'gated_by') ids.add(e.to);
    if (e.type === 'opens' && e.to === screen) ids.add(e.from);
  }
  for (const f of a.derived.flows)
    if (f.steps.some((s) => s === screen || members.includes(s))) ids.add(f.id);
  for (const id of [...ids]) {
    const n = nodes.get(id);
    // A screen another one opens is cited by its id; its own texts are in its own view.
    if (n && (id === screen || n.kind !== 'screen')) for (const s of stringsOf(n)) ids.add(s);
  }
  return ids;
}

describe.each(fixtures)('fixture %s', (name) => {
  const artifacts = fixture(name);
  const view = new ArtifactsView(artifacts);
  const screens = artifacts.nodes.filter((n) => n.kind === 'screen');

  it("each screen's view holds every id a KB section about it may cite", () => {
    for (const s of screens) {
      const brief = screenBrief(view, s.id);
      const words = tokens(brief?.text ?? '');
      const missing = [...citable(artifacts, s.id)].filter((id) => !words.has(id));
      expect(missing, `${s.id} view lacks`).toEqual([]);
    }
  });

  it('the views together hold every screen, element, validation and the texts they show', () => {
    const all = new Set(screens.flatMap((s) => [...tokens(screenBrief(view, s.id)?.text ?? '')]));
    const facts = artifacts.nodes.filter((n) =>
      ['screen', 'action', 'field', 'message', 'setting', 'validation'].includes(n.kind),
    );
    const missing = [...facts.map((n) => n.id), ...facts.flatMap(stringsOf)].filter(
      (id) => !all.has(id),
    );
    expect(missing).toEqual([]);
  });

  it('drops the bookkeeping and gives the same text from a copy', () => {
    for (const s of screens) {
      const a = screenBrief(view, s.id);
      const b = screenBrief(new ArtifactsView(structuredClone(artifacts)), s.id);
      expect(b).toEqual(a);
      expect(a?.text).not.toMatch(/"hash"|extractor|confidence/);
    }
  });
});

describe('the brief view', () => {
  const view = new ArtifactsView(example);

  it('writes texts in the default locale and names the other locales', () => {
    const text = screenBrief(view, 'screen.login')?.text ?? '';
    expect(text).toContain('screen.login · page · "Sign in" [string.signIn]');
    expect(text).toContain('texts are in en; other locales (es) in strings/<locale>.json');
    expect(text).not.toContain('Iniciar');
  });

  it('finds a screen by its name without `screen.`, and nothing else', () => {
    expect(screenIdOf(view, 'login')).toBe('screen.login');
    expect(screenIdOf(view, 'screen.login')).toBe('screen.login');
    expect(screenIdOf(view, 'action.login.submit')).toBeNull();
    expect(screenIdOf(view, 'nope')).toBeNull();
    expect(screenBrief(view, 'action.login.submit')).toBeNull();
  });

  it('lists the gaps in its files, a text only another locale has, and non-Latin ids', () => {
    const text = screenBrief(view, 'screen.settings')?.text ?? '';
    expect(text).toContain(
      "gaps in this screen's files (1):\n  unresolved_effect lib/features/settings/settings_screen.dart:58 widget.onHelp",
    );
    expect(text).toContain('[string.lit.扫描收据]');

    const a = structuredClone(example);
    for (const n of a.nodes)
      if (n.id === 'string.settingsTab' && n.kind === 'string') n.values = { es: 'Ajustes' };
    expect(screenBrief(new ArtifactsView(a), 'screen.settings')?.text).toContain(
      '"Ajustes" (es only) [string.settingsTab]',
    );
  });

  it('cuts long lists and expressions, and says what was cut and where the rest is', () => {
    const a = structuredClone(example);
    const reaches = Array.from({ length: BRIEF_LIMITS.reaches + 2 }, (_, i) => ({
      symbol: `Repo.f${i}`,
      file: 'lib/repo.dart',
      line: i + 1,
    }));
    for (const n of a.nodes) {
      if (n.id === 'action.login.submit' && n.kind === 'action') n.reaches = reaches;
      if (n.id === 'condition.opaque.login_1' && n.kind === 'condition')
        n.expression = `x == '${'y'.repeat(BRIEF_LIMITS.expression)}'`;
    }
    const b = screenBrief(new ArtifactsView(a), 'screen.login');
    expect(b?.cut).toEqual([
      'reaches of action.login.submit (2 more in screens/login.json)',
      '1 long condition expressions (conditions.json, by the source line)',
    ]);
    expect(b?.text).toContain(`Repo.f${BRIEF_LIMITS.reaches - 1} lib/repo.dart`);
    expect(b?.text).not.toContain(`Repo.f${BRIEF_LIMITS.reaches} `);
    expect(b?.text).toMatch(/y…\n/);
    expect(b?.text).toMatch(
      /\ncut short: reaches of action\.login\.submit .* The full screen is screens\/login\.json/,
    );
    expect(screenBrief(view, 'screen.login')?.cut).toEqual([]);
  });

  it('marks an orphan and lists where code opens it', () => {
    const a = structuredClone(example);
    a.derived.paths.screens = a.derived.paths.screens.map((s) =>
      s.screen === 'screen.settings'
        ? { ...s, paths: [{ start: 'screen.settings', hops: [] }] }
        : s,
    );
    a.derived.paths.roots = ['screen.settings'];
    a.derived.gaps.push({
      kind: 'orphan_screen',
      detail: 'screen.settings',
      file: 'lib/features/settings/settings_screen.dart',
      line: 1,
      opened_at: [{ symbol: 'Menu.open', file: 'lib/menu.dart', line: 9 }],
    });
    const text = screenBrief(new ArtifactsView(a), 'screen.settings')?.text ?? '';
    expect(text).toContain('orphan: no entry reaches it and nothing Helpwright read opens it');
    expect(text).toContain('opened at lib/menu.dart:9 (Menu.open)');
  });

  it('says when a screen is reached only from an orphan, and starts its paths there', () => {
    const a = structuredClone(example);
    const target = a.derived.paths.screens.find((s) => s.paths.some((p) => p.hops.length > 0));
    if (!target) throw new Error('no screen with a hop');
    const [first] = target.paths;
    if (!first) throw new Error('no path');
    a.derived.paths.roots = [first.start];
    target.paths = [first];
    const text = screenBrief(new ArtifactsView(a), target.screen)?.text ?? '';
    expect(text).toContain('no entry reaches it: paths start at an orphan');
    expect(text).toContain('paths from an orphan:');
    expect(text).toContain(`  orphan ${first.start} › `);
  });
});
