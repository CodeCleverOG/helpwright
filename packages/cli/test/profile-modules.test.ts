/**
 * Profile modules on their fixtures. Each fixture's rulebook is loaded from its own
 * lock file, then checked against its golden artifacts through its NCM snapshot (`expected/ncm.json`):
 * every element, effect, message, title, route, map feature and state link the golden artifacts says
 * comes from a module's symbols is matched by that module, and the rule's paths read the
 * golden text. What the snapshot doesn't hold (method bodies) is checked against the real
 * helper in `profile-modules-flutter.test.ts`.
 */
import { readdirSync } from 'node:fs';
import type { Invoke, Ncm } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import { builtinProfiles } from '../src/profiles/builtin.ts';
import { matchAnnotations, matchRules } from '../src/profiles/match.ts';
import { readFirst, type PathValue } from '../src/profiles/path.ts';
import { pathsOf, type Rule } from '../src/profiles/rulebook.ts';
import { fixturesDir, loadFixture, type Fixture } from './profile-fixture.ts';
const fixtures = readdirSync(fixturesDir, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .sort();

const first = (values: PathValue[]) => values[0]?.node;
const symbolOf = (n: Ncm | undefined) =>
  n?.t === 'invoke' || n?.t === 'expr' || n?.t === 'const' ? n.symbol : undefined;
const literal = (n: Ncm | undefined): string | number | boolean | null | undefined =>
  n?.t === 'literal' ? n.value : n?.t === 'const' ? literal(n.value) : undefined;

/**
 * The string id a text value stands for, when a rule can tell: a literal, an l10n key read by
 * a `strings` rule (`'cart'.tr` → `string.cart`), or a gen-l10n accessor (`l10n.settings`).
 */
function textId(f: Fixture, n: Ncm | undefined): string | undefined {
  const lit = literal(n);
  if (typeof lit === 'string') {
    return f.artifacts.nodes.find(
      (s) => s.kind === 'string' && s.key === null && Object.values(s.values ?? {}).includes(lit),
    )?.id;
  }
  if (n?.t === 'invoke') {
    for (const rule of matchRules(f.book, n, f.env.types, 'strings')) {
      const key = literal(first(readFirst(n, pathsOf(rule, 'key'), f.env)));
      if (typeof key === 'string') return `string.${key}`;
    }
  }
  const symbol = symbolOf(n);
  const accessors = f.book.rules.some((r) => r.kind === 'strings' && r.attrs.accessors_of);
  const member = symbol?.match(/#AppLocalizations\.(\w+)$/)?.[1];
  return accessors && member ? `string.${member}` : undefined;
}

// ── activation ───────────────────────────────────────────────────────────────────────────────

describe('activation from each fixture lock file', () => {
  const expected: Record<string, string[]> = {
    bloc_effects: ['flutter_bloc'],
    conditions: [],
    custom_components: [],
    domains: [],
    effects: ['file_picker', 'image_picker', 'share_plus', 'url_launcher'],
    forms: [],
    inventory: [],
    l10n_custom: ['easy_localization'],
    l10n_easy: ['easy_localization'],
    l10n_gen: ['gen_l10n'],
    l10n_regional: ['easy_localization'],
    l10n_slang: ['slang'],
    linker: [],
    maps: [
      'flutter_map',
      'google_maps_flutter',
      'mapbox_maps_flutter',
      'maplibre',
      'maplibre_gl',
      'url_launcher',
    ],
    messages_packages: ['flutter_smart_dialog', 'fluttertoast'],
    nav_auto_route: ['auto_route'],
    nav_drawer: [],
    nav_getx: ['get'],
    nav_go_router: ['go_router'],
    nav_navigator: [],
    nav_nested: [],
    nav_params: [],
    nav_stack: [],
    nav_wrappers: ['go_router'],
    no_l10n: [],
    package_widgets: [],
    permissions_links: ['permission_handler'],
    state_provider: [],
    state_riverpod: ['riverpod'],
    tabs_index: ['animated_bottom_navigation_bar'],
    tabs_pickers: [],
    tabs_state: [],
  };
  it('lists every fixture', () => {
    expect(Object.keys(expected)).toEqual(fixtures);
  });
  it.each(fixtures)('%s', (fixture) => {
    const modules = loadFixture(fixture).book.modules;
    // Fixtures with a .helpwright/helpwright.yaml add their own rules last.
    const own = ['conditions', 'package_widgets'].includes(fixture) ? ['helpwright.yaml'] : [];
    expect(modules).toEqual([
      'flutter/core',
      ...(expected[fixture] ?? []).map((m) => `flutter/${m}`),
      ...own,
    ]);
  });
  it('every built-in module is used by some fixture', () => {
    const used = new Set(fixtures.flatMap((f) => loadFixture(f).book.modules));
    const all = Object.keys(builtinProfiles()).map((p) => p.replace(/\.yaml$/, ''));
    expect(all.filter((m) => !used.has(m))).toEqual([]);
  });
});

// ── golden facts, per fixture ────────────────────────────────────────────────────────────────

/** A drawer button Flutter adds to the app bar by itself: no call to match (engine-tested). */
const implied = (f: ReturnType<typeof loadFixture>, id: string, file: string, line: number) =>
  /\.open_(end_)?drawer$/.test(id) && f.at(file, line).some((i) => i.symbol === 'flutter#AppBar');

/** How many golden facts were compared (not skipped), over all fixtures. */
const checked = { elements: 0, labels: 0, edges: 0, messages: 0, titles: 0, features: 0 };

describe.each(fixtures)('modules on %s', (fixture) => {
  const f = loadFixture(fixture);

  it('matches every exact action and field, and reads its label', () => {
    const problems: string[] = [];
    for (const el of f.artifacts.nodes) {
      if (el.kind !== 'action' && el.kind !== 'field') continue;
      if (el.source.confidence !== 'exact' || el.element === 'map_feature') continue;
      // A swiped row or a pulled list: its role is its gesture.
      const role =
        el.kind === 'field' ? 'field' : el.element === 'area' ? (el.gesture ?? '') : el.element;
      const where = `${el.id} at ${el.source.file}:${el.source.line}`;
      const here = f.at(el.source.file, el.source.line);
      if (here.length === 0) continue; // a method body the snapshot doesn't hold
      if (implied(f, el.id, el.source.file, el.source.line)) continue;
      // A bar's choice written as a plain text (`children: {0: Text('Metric')}`).
      if (el.element === 'tab' && here.every((i) => i.symbol === 'flutter#Text')) continue;
      // A destination a bar builds from its position is the bar's own rule.
      const builds = (i: (typeof here)[number]) =>
        matchRules(f.book, i, f.env.types, 'screens.tabs').some((r) => pathsOf(r, 'item').length);
      if (el.element === 'tab' && here.some(builds)) {
        checked.elements++;
        continue;
      }
      const node = here.find((i) => matchRules(f.book, i, f.env.types, `roles.${role}`).length);
      const rule = node && matchRules(f.book, node, f.env.types, `roles.${role}`)[0];
      if (!node || !rule) {
        problems.push(`${where}: no ${role} rule (${here.map((i) => i.symbol).join(', ')})`);
        continue;
      }
      checked.elements++;
      const id = textId(f, first(readFirst(node, pathsOf(rule, 'label'), f.env)));
      if (id !== undefined) {
        checked.labels++;
        if (id !== el.label) problems.push(`${where}: label ${id}, golden ${String(el.label)}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('matches every exact navigation edge from a call, with its mode and target', () => {
    const problems: string[] = [];
    for (const edge of f.artifacts.edges) {
      if (edge.type !== 'navigates_to' || edge.source?.confidence !== 'exact') continue;
      const { file, line } = edge.source;
      const where = `${edge.from} → ${edge.to} at ${file}:${line}`;
      const calls = f.at(file, line).filter((c) => !c.symbol.startsWith(`${f.app.pubspec.name}#`));
      // A tab action's target is the shell's page at its index (engine-tested), not a call's.
      if (calls.length === 0 || implied(f, edge.from, file, line) || edge.mode === 'tab') continue;
      const call = calls.find((c) => matchRules(f.book, c, f.env.types, 'effects.').length);
      const rule = call && matchRules(f.book, call, f.env.types, 'effects.')[0];
      if (!call || !rule) {
        problems.push(`${where}: no effect rule (${calls.map((c) => c.symbol).join(', ')})`);
        continue;
      }
      checked.edges++;
      const mode = rule.kind === 'effects.navigate' ? rule.attrs.mode : rule.kind.slice(8);
      if (mode !== edge.mode) problems.push(`${where}: mode ${String(mode)}`);
      const target = ['to', 'route', 'name', 'content'].flatMap((k) => pathsOf(rule, k));
      // A route the app's own function builds (`push(Details.route())`) is read by the engine.
      const built = Object.values(call.args).some(
        (a) =>
          a.t === 'invoke' && a.type !== undefined && a.symbol.startsWith(`${f.app.pubspec.name}#`),
      );
      // A route handed in (`Navigator.push(context, route)` in a component given `route:`) is
      // bound by the engine from each caller.
      const handedIn = Object.values(call.args).some(
        (a) =>
          a.t === 'expr' &&
          (a.param !== undefined || a.symbol?.startsWith(`${f.app.pubspec.name}#`) === true),
      );
      // A drawer's content is the Scaffold's `drawer:` / `endDrawer:`, not an argument of the call.
      if (
        readFirst(call, target, f.env).length === 0 &&
        !built &&
        !handedIn &&
        edge.mode !== 'drawer'
      )
        problems.push(`${where}: no target read`);
    }
    expect(problems).toEqual([]);
  });

  it('matches every exact message trigger, and reads its text and title', () => {
    const problems: string[] = [];
    for (const edge of f.artifacts.edges) {
      if (edge.type !== 'triggers' || edge.source?.confidence !== 'exact') continue;
      const message = f.node(edge.to);
      const where = `${edge.to} at ${edge.source.file}:${edge.source.line}`;
      // A call into the app's own code (a message helper) is followed by the engine.
      const calls = f
        .at(edge.source.file, edge.source.line)
        .filter((c) => !c.symbol.startsWith(`${f.app.pubspec.name}#`));
      const call = calls.find((c) => matchRules(f.book, c, f.env.types, 'effects.message').length);
      // A text the tap reveals by writing a field is the engine's, not a rule's.
      const action = f.node(edge.from);
      const writes = action?.effects?.some((x) => x.kind === 'change');
      if (!call) {
        if (calls.length && !writes) problems.push(`${where}: no message rule`);
        continue;
      }
      checked.messages++;
      const rule = matchRules(f.book, call, f.env.types, 'effects.message')[0];
      if (!rule) continue;
      // `error` comes from where it is shown (a catch block, a failure state), not the rule.
      if (message?.type !== 'error' && (rule.attrs.type ?? 'info') !== message?.type)
        problems.push(`${where}: type`);
      const read = first(readFirst(call, pathsOf(rule, 'text'), f.env));
      const text = textId(f, read);
      // A text the app's getter or method returns (`strings.saved`, `t.add.saved(item: …)`) is read
      // by the engine.
      const getter =
        (read?.t === 'expr' || read?.t === 'invoke') &&
        read.symbol?.startsWith(`${f.app.pubspec.name}#`);
      // A text with a loop variable in it (`'Sorted: ${order.label}'`) is read per item by the engine.
      const loop = read !== undefined && JSON.stringify(read).includes('"each":');
      // A text known only at runtime (`Text(failure)`) is none for both.
      if ((text ?? null) !== (message?.text ?? null) && !getter && !loop)
        problems.push(`${where}: text ${String(text)}`);
      if (message?.title) {
        const title = textId(f, first(readFirst(call, pathsOf(rule, 'title'), f.env)));
        if (title !== message.title) problems.push(`${where}: title ${String(title)}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('reads the title of every screen whose root is a screen container', () => {
    const problems: string[] = [];
    for (const screen of f.artifacts.nodes.filter((n) => n.kind === 'screen')) {
      const symbol = screen.source.symbol;
      const root = symbol.includes('.')
        ? f.at(screen.source.file, screen.source.line)[0]
        : f.ncm.trees[`${f.app.pubspec.name}#${symbol}`];
      if (root?.t !== 'invoke' || !f.book.containers.includes(root.symbol)) continue;
      checked.titles++;
      const read = readFirst(root, f.book.titles, f.env);
      const id = textId(f, first(read));
      const golden = screen.title ?? null;
      if (golden === null ? id !== undefined : read.length === 0 || (id && id !== golden)) {
        problems.push(`${screen.id}: title ${String(id)}, golden ${String(golden)}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('matches every map feature on the map, with its id or label', () => {
    const problems: string[] = [];
    for (const a of f.artifacts.nodes.filter((n) => n.element === 'map_feature')) {
      const where = `${a.id} at ${a.source.file}:${a.source.line}`;
      const here = f.at(a.source.file, a.source.line);
      if (here.length === 0) continue;
      const anchor = a.id.split('.')[2] ?? '';
      if (anchor.startsWith('map_')) {
        // A map-wide tap or long-press: the map widget's callback.
        const gesture = anchor === 'map_tap' ? 'tap' : 'long_press';
        const ok = here.some((i) =>
          matchRules(f.book, i, f.env.types, 'maps.widgets').some(
            (r) =>
              readFirst(i, pathsOf(r, gesture), f.env).length > 0 ||
              readFirst(i, pathsOf(r, 'events'), f.env).length > 0,
          ),
        );
        if (ok) checked.features++;
        else problems.push(`${where}: no map widget with a ${gesture} callback`);
        continue;
      }
      const node = here.find((i) => matchRules(f.book, i, f.env.types, 'maps.features').length);
      const rule = node && matchRules(f.book, node, f.env.types, 'maps.features')[0];
      if (!node || !rule) {
        problems.push(`${where}: no map feature rule (${here.map((i) => i.symbol).join(', ')})`);
        continue;
      }
      checked.features++;
      const id = literal(first(readFirst(node, pathsOf(rule, 'id'), f.env)));
      const label = textId(f, first(readFirst(node, pathsOf(rule, 'label'), f.env)));
      const named = typeof id === 'string' && id.replace(/\W+/g, '_') === anchor;
      if (!named && label !== (a.label ?? undefined)) {
        problems.push(`${where}: id ${String(id)}, label ${String(label)}`);
      }
    }
    expect(problems).toEqual([]);
  });
});

describe('golden coverage', () => {
  it('compared real golden facts, not only skipped them', () => {
    expect(checked.elements).toBeGreaterThanOrEqual(72);
    expect(checked.labels).toBeGreaterThanOrEqual(69);
    expect(checked.edges).toBeGreaterThanOrEqual(39);
    expect(checked.messages).toBeGreaterThanOrEqual(10);
    expect(checked.titles).toBeGreaterThanOrEqual(51);
    expect(checked.features).toBeGreaterThanOrEqual(10);
  });
});

// ── module details ───────────────────────────────────────────────────────────────────────────

const rulesFor = (f: Fixture, n: Ncm | undefined, kind: string): Rule[] =>
  n?.t === 'invoke' ? matchRules(f.book, n, f.env.types, kind) : [];
const read = (f: Fixture, n: Ncm, rule: Rule, key: string) =>
  readFirst(n, pathsOf(rule, key), f.env).map((v) => v.node);

/** Walks route rules from a node: (full path, target symbol, name) for every route. */
function routesOf(
  f: Fixture,
  n: Ncm,
  prefix = '',
): { path: string; target?: string; name?: string }[] {
  const out: { path: string; target?: string; name?: string }[] = [];
  const nodes = n.t === 'list' ? n.items : [n];
  for (const item of nodes) {
    const rule = rulesFor(f, item, 'screens.routes')[0];
    if (!rule || item.t !== 'invoke') continue;
    const own = literal(read(f, item, rule, 'path')[0]);
    const path =
      typeof own !== 'string'
        ? prefix
        : own.startsWith('/')
          ? own
          : `${prefix.replace(/\/$/, '')}/${own}`;
    const target = symbolOf(read(f, item, rule, 'target')[0]);
    const name = literal(read(f, item, rule, 'name')[0]);
    if (target) out.push({ path, target, ...(typeof name === 'string' ? { name } : {}) });
    for (const key of ['children', 'branches']) {
      for (const child of read(f, item, rule, key)) out.push(...routesOf(f, child, path));
    }
  }
  return out;
}

describe('flutter/core', () => {
  it('MaterialApp routes are a table: key = path, target read from the value', () => {
    const f = loadFixture('nav_navigator');
    const app = f.at('lib/main.dart', 15).find((i) => i.symbol === 'flutter#MaterialApp');
    if (!app) throw new Error('no MaterialApp');
    const [rule] = rulesFor(f, app, 'screens.routes');
    if (!rule) throw new Error('no route rule');
    expect(literal(read(f, app, rule, 'initial')[0])).toBe('/');
    const table = read(f, app, rule, 'table')[0];
    if (table?.t !== 'map') throw new Error('no route table');
    expect(
      table.entries.map((e) => [
        literal(e.key),
        readFirst(e.value, pathsOf(rule, 'target'), f.env).map((v) => symbolOf(v.node)),
      ]),
    ).toEqual([
      ['/', ['nav_navigator#WelcomeScreen']],
      ['/home', ['nav_navigator#HomeScreen']],
      ['/settings', ['nav_navigator#SettingsScreen']],
    ]);
  });

  it('a ListView.builder repeats the row its itemBuilder returns', () => {
    const f = loadFixture('nav_go_router');
    const list = f.invokes.find((i) => i.symbol === 'flutter#ListView.builder');
    const [rule] = rulesFor(f, list, 'repeats');
    if (!list || !rule) throw new Error('no repeat rule');
    expect(read(f, list, rule, 'item').map(symbolOf)).toEqual(['flutter#ListTile']);
  });

  it('maps keyboard types to input types and platform checks to platforms', () => {
    const f = loadFixture('forms');
    const lines = new Set<number>();
    const fields = f.invokes.filter(
      (i) =>
        i.symbol === 'flutter#TextFormField' && !lines.has(i.span.line) && lines.add(i.span.line),
    );
    const types = fields.map((field) => {
      const rule = rulesFor(f, field, 'roles.field')[0];
      const value = rule && first(readFirst(field, pathsOf(rule, 'input_type'), f.env));
      return value?.t === 'const' ? (f.book.inputTypes.get(value.symbol) ?? '?') : 'text';
    });
    expect(types).toEqual(['name', 'email', 'text', 'multiline', 'phone']);
    const c = loadFixture('conditions').book.conditions;
    expect(c.get('flutter#kIsWeb')?.value).toEqual(['web']);
    expect(c.get('dart:io#Platform.isIOS')?.value).toEqual(['ios']);
    expect(c.get('flutter#TargetPlatform.android')?.value).toEqual(['android']);
  });
});

describe('flutter/go_router', () => {
  const f = loadFixture('nav_go_router');
  const router = f.ncm.values['nav_go_router#router'];
  if (!router) throw new Error('no router value');
  const config = router.t === 'const' ? router.value : router;

  it('walks nested routes, branches and names into full paths', () => {
    expect(routesOf(f, config)).toEqual([
      { path: '/sign-in', target: 'nav_go_router#SignInScreen' },
      { path: '/', target: 'nav_go_router#HomeScreen' },
      { path: '/notes/:id', target: 'nav_go_router#NoteScreen' },
      { path: '/new', target: 'nav_go_router#NewNoteScreen', name: 'newNote' },
      { path: '/settings', target: 'nav_go_router#SettingsScreen' },
      { path: '/settings/account', target: 'nav_go_router#AccountScreen' },
      { path: '/premium', target: 'nav_go_router#PremiumScreen' },
    ]);
    // The golden screens' routes are exactly these.
    const golden = f.artifacts.nodes.flatMap((n) => n.routes ?? []).sort();
    expect(
      routesOf(f, config)
        .map((r) => r.path)
        .sort(),
    ).toEqual(golden);
  });

  it('a ShellRoute has a shell, and a GoRoute a redirect that can send the user away', () => {
    const shell = f.invokes.find((i) => i.symbol === 'go_router#ShellRoute');
    const [rule] = rulesFor(f, shell, 'screens.routes');
    if (!shell || !rule) throw new Error('no ShellRoute rule');
    expect(read(f, shell, rule, 'shell').map(symbolOf)).toEqual(['nav_go_router#BannerShell']);
    const guarded = f.invokes.find((i) => i.symbol === 'go_router#GoRoute' && 'redirect' in i.args);
    const [routeRule] = rulesFor(f, guarded, 'screens.routes');
    if (!guarded || !routeRule) throw new Error('no guarded GoRoute');
    expect(read(f, guarded, routeRule, 'redirect')[0]?.t).toBe('closure');
  });

  it('a StatefulShellRoute has a shell (not a screen) and tab branches in order', () => {
    const shell = f.invokes.find((i) => i.symbol === 'go_router#StatefulShellRoute.indexedStack');
    const [rule] = rulesFor(f, shell, 'screens.routes');
    if (!shell || !rule) throw new Error('no shell rule');
    expect(read(f, shell, rule, 'shell').map(symbolOf)).toEqual(['nav_go_router#AppShell']);
    const branches = read(f, shell, rule, 'branches')[0];
    expect(branches?.t === 'list' && branches.items.length).toBe(2);
  });

  it('pushNamed navigates by route name', () => {
    const call = f.at('lib/screens/home_screen.dart', 25)[0];
    const [rule] = rulesFor(f, call, 'effects.navigate');
    if (!call || !rule) throw new Error('no pushNamed rule');
    expect(literal(read(f, call, rule, 'name')[0])).toBe('newNote');
    expect(rule.attrs.mode).toBe('push');
  });
});

describe('flutter/get', () => {
  const f = loadFixture('nav_getx');
  it('reads GetPage routes from GetMaterialApp', () => {
    const app = f.invokes.find((i) => i.symbol === 'get#GetMaterialApp');
    if (!app) throw new Error('no GetMaterialApp');
    const [rule] = rulesFor(f, app, 'screens.routes');
    if (!rule) throw new Error('no app rule');
    expect(literal(read(f, app, rule, 'initial')[0])).toBe('/');
    expect(routesOf(f, app)).toEqual([
      { path: '/', target: 'nav_getx#HomeView' },
      { path: '/cart', target: 'nav_getx#CartView' },
      { path: '/product/:id', target: 'nav_getx#ProductView' },
      { path: '/orders', target: 'nav_getx#OrdersView' },
      { path: '/legacy', target: 'nav_getx#LegacyView' },
      { path: '/promo', target: 'nav_getx#PromoView' },
    ]);
  });

  it("'key'.tr is a string key of the getx table", () => {
    const tr = f.invokes.find((i) => i.symbol === 'get#Trans.tr');
    const [rule] = rulesFor(f, tr, 'strings');
    expect(rule?.attrs.table).toBe('getx');
  });
});

describe('flutter/auto_route', () => {
  const f = loadFixture('nav_auto_route');
  it('@RoutePage() screens match the annotation rule', () => {
    const routed = f.declarations
      .filter((d) => matchAnnotations(f.book, d, 'screens.routes').length > 0)
      .map((d) => d.symbol);
    expect(routed).toEqual([
      'nav_auto_route#HomeScreen',
      'nav_auto_route#LibraryScreen',
      'nav_auto_route#ShelfScreen',
      'nav_auto_route#ReadingScreen',
      'nav_auto_route#NoteScreen',
      'nav_auto_route#ProfileScreen',
      'nav_auto_route#VaultScreen',
      'nav_auto_route#UnlockScreen',
    ]);
    const plain = f.declarations.find((d) => d.symbol === 'nav_auto_route#NotesApp');
    expect(plain && matchAnnotations(f.book, plain)).toEqual([]);
  });

  it('a pushed route object is the navigation target', () => {
    const call = f.at('lib/screens/home_screen.dart', 21)[0];
    const [rule] = rulesFor(f, call, 'effects.navigate');
    if (!call || !rule) throw new Error('no pushRoute rule');
    expect(read(f, call, rule, 'to').map(symbolOf)).toEqual(['nav_auto_route#NoteRoute']);
  });
});

describe('flutter/flutter_bloc', () => {
  const f = loadFixture('bloc_effects');
  const symbols = (n: Ncm[]) => n.map(symbolOf);

  it('add() dispatches an event to the store it is called on', () => {
    const add = f.invokes.find((i) => i.symbol === 'bloc#Bloc.add');
    const [rule] = rulesFor(f, add, 'state.dispatch');
    if (!add || !rule) throw new Error('no dispatch rule');
    expect(symbols(read(f, add, rule, 'event'))).toEqual(['bloc_effects#LoginSubmitted']);
    const store = read(f, add, rule, 'store')[0];
    expect(store?.t === 'invoke' && store.type).toBe('bloc_effects#LoginBloc');
  });

  it('on<E>() handles an event type, and emit() sets states', () => {
    const ons = (f.ncm.constructors['bloc_effects#LoginBloc'] ?? []).map((c) => c.call);
    const handled = ons.map((on) => {
      const [rule] = rulesFor(f, on, 'state.handlers');
      return rule ? symbols(read(f, on, rule, 'event'))[0] : undefined;
    });
    expect(handled).toEqual(['bloc_effects#LoginSubmitted', 'bloc_effects#ResetRequested']);
    const emitted = Object.values(f.ncm.calls)
      .flat()
      .flatMap(({ call }) =>
        rulesFor(f, call, 'state.emits').flatMap((r) =>
          readFirst(call, pathsOf(r, 'state'), f.env),
        ),
      )
      .map((v) => [symbolOf(v.node), v.when.map((w) => w.holds)]);
    expect(emitted).toEqual([
      ['bloc_effects#ResetEmailSent', []],
      ['bloc_effects#LoginLoading', []],
      ['bloc_effects#LoginSuccess', [true]],
      ['bloc_effects#LoginFailure', [false]],
    ]);
  });

  it('a BlocListener listens to the store in its type argument', () => {
    const listener = f.ncm.trees['bloc_effects#LoginScreen'];
    const [rule] = rulesFor(f, listener ?? undefined, 'state.listeners');
    if (!listener || !rule) throw new Error('no listener rule');
    expect(symbols(read(f, listener, rule, 'store'))).toEqual(['bloc_effects#LoginBloc']);
    expect(read(f, listener, rule, 'listener')[0]?.t).toBe('closure');
  });
});

describe('flutter/riverpod', () => {
  it("a provider's store is its notifier class, hand-written or generated", () => {
    const f = loadFixture('state_riverpod');
    const stores = ['authProvider', 'visitsProvider', 'favoritesProvider'].map((name) => {
      const value = f.ncm.values[`state_riverpod#${name}`];
      const provider = value?.t === 'const' ? value.value : value;
      const [rule] = rulesFor(f, provider, 'state.stores');
      return provider && rule ? symbolOf(read(f, provider, rule, 'store')[0]) : undefined;
    });
    expect(stores).toEqual([
      'state_riverpod#AuthNotifier',
      'state_riverpod#VisitsNotifier',
      'state_riverpod#Favorites',
    ]);
  });
});

describe('maps', () => {
  const f = loadFixture('maps');
  const callsOf = (method: string) =>
    Object.entries(f.ncm.calls)
      .filter(([handle]) => handle.endsWith(`#${method}`))
      .flatMap(([, calls]) => calls.map((c) => c.call));

  it('maplibre_gl: onFeatureTapped.add registers a handler that gets the layer id', () => {
    const add = callsOf('_TrailMapScreenState._onMapCreated').find(
      (c) => c.symbol === 'dart:core#List.add',
    );
    const [rule] = rulesFor(f, add, 'maps.handlers');
    expect(rule?.attrs.layer_param).toBe(3);
    // Any other List.add is not a map handler.
    const other = { ...add, receiver: { t: 'expr', source: 'items' } } as Invoke;
    expect(rulesFor(f, other, 'maps.handlers')).toEqual([]);
  });

  // A layer with taps off lives in a method body: profile-modules-flutter.test.ts.

  it('maplibre: a click handler asks which parks-layer features were tapped', () => {
    const query = callsOf('_ParksMapScreenState._onEvent').find((c) =>
      c.symbol.endsWith('MapController.featuresAtPoint'),
    );
    const [rule] = rulesFor(f, query, 'maps.queries');
    if (!query || !rule) throw new Error('no query rule');
    const layers = read(f, query, rule, 'layers')[0];
    expect(layers?.t === 'list' && layers.items.map(literal)).toEqual(['parks-layer']);
    expect(f.book.mapEvents.get('maplibre_platform_interface#MapEventClick')).toBe('tap');
    expect(f.book.mapEvents.get('maplibre_platform_interface#MapEventLongClick')).toBe(
      'long_press',
    );
  });

  it('google_maps_flutter: a shape is interactive only with consumeTapEvents', () => {
    // One per place in the code (the snapshot also holds the trees of members).
    const lines = new Set<number>();
    const shapes = f.invokes.filter(
      (i) =>
        i.symbol.endsWith('platform_interface#Polygon') &&
        !lines.has(i.span.line) &&
        lines.add(i.span.line),
    );
    const interactive = shapes.map((s) => {
      const [rule] = rulesFor(f, s, 'maps.features');
      const set = rule && literal(read(f, s, rule, 'interactive')[0]);
      return [
        literal(read(f, s, rule ?? ({} as Rule), 'id')[0]),
        set ?? rule?.attrs.interactive_by_default,
      ];
    });
    expect(interactive).toEqual([
      ['library', true],
      ['lawn', false],
    ]);
  });

  it('flutter_map: a marker built from a list taps through its child', () => {
    const marker = f.at('lib/screens/places_map_tab.dart', 32)[0];
    const [rule] = rulesFor(f, marker, 'maps.features');
    if (!marker || !rule) throw new Error('no marker rule');
    expect(read(f, marker, rule, 'handler')[0]?.t).toBe('closure');
    expect(symbolOf(read(f, marker, rule, 'icon')[0])).toBe('flutter#Icons.place');
    const plain = f.at('lib/screens/places_map_tab.dart', 39)[0];
    const [plainRule] = rulesFor(f, plain, 'maps.features');
    expect(plain && plainRule && read(f, plain, plainRule, 'handler')).toEqual([]);
  });
});
