/**
 * Profile modules on code that only the real helper can show: route tables in
 * getters, listeners registered in `build` / `initState`, and map logic in methods. Runs with
 * `pnpm test:fixtures` (needs Flutter and the built helper), like `helper-fixtures.test.ts`.
 */
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { builtinProfiles } from '../src/profiles/builtin.ts';
import type { Invoke, Ncm } from '@helpwright/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { findHelper, openAnalysis, type Helper } from '../src/dart/helper.ts';
import { dartSdkPath, findFlutterSdk } from '../src/dart/toolchain.ts';
import { matchRules } from '../src/profiles/match.ts';
import { readFirst } from '../src/profiles/path.ts';
import { pathsOf, type Rule } from '../src/profiles/rulebook.ts';
import { fixturesDir, loadFixture } from './profile-fixture.ts';

const enabled = process.env.HELPWRIGHT_FLUTTER_TESTS === '1';

const symbolOf = (n: Ncm | undefined) =>
  n?.t === 'invoke' || n?.t === 'expr' || n?.t === 'const' || n?.t === 'closure'
    ? n.symbol
    : undefined;
const literal = (n: Ncm | undefined): unknown =>
  n?.t === 'literal' ? n.value : n?.t === 'const' ? literal(n.value) : undefined;

/** A fixture with its rulebook and a live helper. */
function live(fixture: string) {
  const f = loadFixture(fixture);
  let helper: Helper;
  beforeAll(async () => {
    const dir = join(fixturesDir, fixture);
    helper = await openAnalysis(findHelper(process.env, false), {
      env: process.env,
      log: { debug: () => undefined },
      root: dir,
      sdkPath: dartSdkPath(findFlutterSdk(dir, process.env)),
      exclude: [],
    });
  });
  afterAll(async () => {
    await helper.close();
  });
  const decl = async (symbol: string) => {
    const { declaration } = await helper.request('resolve', { symbol });
    if (!declaration) throw new Error(`${symbol} not found`);
    return declaration.decl;
  };
  return {
    f,
    resolves: async (symbol: string): Promise<boolean> =>
      (await helper.request('resolve', { symbol })).declaration !== null,
    calls: async (symbol: string): Promise<{ call: Invoke; conditions: unknown[] }[]> =>
      (await helper.request('calls', { closure: await decl(symbol) })).calls,
    value: async (symbol: string): Promise<Ncm> =>
      (await helper.request('constValue', { decl: await decl(symbol) })).value,
    rules: (n: Ncm | undefined, kind: string): Rule[] =>
      n?.t === 'invoke' ? matchRules(f.book, n, f.env.types, kind) : [],
    read: (n: Ncm, rule: Rule, key: string) =>
      readFirst(n, pathsOf(rule, key), f.env).map((v) => v.node),
  };
}

describe.skipIf(!enabled)('auto_route on nav_auto_route', () => {
  const t = live('nav_auto_route');

  it('the router table and the generated PageInfo lead to the screens', async () => {
    // A `late final` field: its initializer is its value (helper 0.5.0).
    const field = await t.value('nav_auto_route#AppRouter.routes');
    const routes = field.t === 'const' ? field.value : field;
    if (routes.t !== 'list') throw new Error('routes is not a list');
    const table = [];
    for (const route of routes.items) {
      const [rule] = t.rules(route, 'screens.routes');
      if (!rule || route.t !== 'invoke') throw new Error('no route rule');
      const page = symbolOf(t.read(route, rule, 'target')[0]);
      // `HomeRoute.page` is a PageInfo whose builder returns the screen.
      const info = await t.value(page ?? '');
      const pageInfo = info.t === 'const' ? info.value : info;
      const [infoRule] = t.rules(pageInfo, 'screens.routes');
      const screen = infoRule && symbolOf(t.read(pageInfo, infoRule, 'target')[0]);
      table.push([literal(t.read(route, rule, 'path')[0]), screen]);
    }
    expect(table).toEqual([
      // The first route has no path of its own (`initial: true`).
      [undefined, 'nav_auto_route#HomeScreen'],
      ['/profile', 'nav_auto_route#ProfileScreen'],
      ['/notes/:id', 'nav_auto_route#NoteScreen'],
      ['/vault', 'nav_auto_route#VaultScreen'],
      ['/unlock', 'nav_auto_route#UnlockScreen'],
      ['/library', 'nav_auto_route#LibraryScreen'],
    ]);
  });
});

describe.skipIf(!enabled)('easy_localization on l10n_easy', () => {
  const t = live('l10n_easy');
  it('EasyLocalization(path:) says where the translation files are', async () => {
    const calls = await t.calls('l10n_easy#main');
    const run = calls.find((c) => c.call.symbol === 'flutter#runApp')?.call;
    const app = run?.args['0'];
    const [rule] = t.rules(app, 'strings');
    if (!app || !rule) throw new Error('no EasyLocalization rule');
    expect(literal(t.read(app, rule, 'folder')[0])).toBe('assets/translations');
    expect(rule.attrs.table).toBe('easy_localization');
  });
});

describe.skipIf(!enabled)('riverpod on state_riverpod', () => {
  const t = live('state_riverpod');
  it('ref.listen in build listens to a provider, on both screens', async () => {
    for (const build of [
      'state_riverpod#LoginScreen.build',
      'state_riverpod#_HomeScreenState.build',
    ]) {
      const listen = (await t.calls(build)).find((c) => t.rules(c.call, 'state.listeners').length);
      const [rule] = t.rules(listen?.call, 'state.listeners');
      if (!listen || !rule) throw new Error(`no listener in ${build}`);
      expect(symbolOf(t.read(listen.call, rule, 'store')[0])).toBe('state_riverpod#authProvider');
      expect(t.read(listen.call, rule, 'listener')[0]?.t).toBe('closure');
    }
  });
});

describe.skipIf(!enabled)('ChangeNotifier listeners on state_provider', () => {
  const t = live('state_provider');
  it('addListener in initState listens to the notifier it is called on', async () => {
    const calls = await t.calls('state_provider#_ShopScreenState.initState');
    const add = calls.find((c) => t.rules(c.call, 'state.listeners').length)?.call;
    const [rule] = t.rules(add, 'state.listeners');
    if (!add || !rule) throw new Error('no addListener rule');
    const store = t.read(add, rule, 'store')[0];
    expect(store?.t === 'expr' && store.type).toBe('state_provider#Session');
    expect(symbolOf(t.read(add, rule, 'listener')[0])).toBe(
      'state_provider#_ShopScreenState._onSessionChanged',
    );
  });
});

describe.skipIf(!enabled)('map logic on maps', () => {
  const t = live('maps');

  it('maplibre_gl: taps off on one layer, a handler registered under a condition', async () => {
    const layers = (await t.calls('maps#_RiversMapScreenState._addLayers'))
      .map((c) => c.call)
      .flatMap((call) =>
        t.rules(call, 'maps.features').map((rule) => {
          const off = literal(t.read(call, rule, 'interactive')[0]);
          return [literal(t.read(call, rule, 'id')[0]), off ?? rule.attrs.interactive_by_default];
        }),
      );
    expect(layers).toEqual([
      ['rivers-layer', false],
      ['gauges-layer', true],
    ]);
    const add = (await t.calls('maps#_RiversMapScreenState._onMapCreated')).find(
      (c) => t.rules(c.call, 'maps.handlers').length,
    );
    expect(add?.conditions).toHaveLength(1);
  });

  it('mapbox: layers, an interaction for one layer, and a tappable annotation', async () => {
    const calls = (await t.calls('maps#StationsLogic.attach')).map((c) => c.call);
    const features = calls.flatMap((call) =>
      t
        .rules(call, 'maps.features')
        .map((rule) => [
          literal(t.read(call, rule, 'id')[0]) ?? null,
          literal(t.read(call, rule, 'label')[0]) ?? null,
        ]),
    );
    expect(features).toEqual([
      ['stations-layer', null],
      ['lines-layer', null],
      [null, 'Depot'],
    ]);
    // addInteraction has a rule per interaction class; the one whose handler reads applies.
    const handlers = calls.flatMap((call) =>
      t
        .rules(call, 'maps.handlers')
        .filter((rule) => t.read(call, rule, 'handler').length > 0)
        .map((rule) => ({
          layers: t.read(call, rule, 'layers').map(literal),
          handler: t.read(call, rule, 'handler')[0]?.t,
          gesture: rule.attrs.gesture ?? 'tap',
        })),
    );
    expect(handlers).toEqual([
      { layers: ['stations-layer'], handler: 'closure', gesture: 'tap' },
      { layers: [], handler: 'closure', gesture: 'tap' },
    ]);
  });
});

/** Symbols a module names, in matchers, receivers, event lists and symbol-keyed maps. */
function moduleSymbols(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const v of value) moduleSymbols(v, out);
  else if (value !== null && typeof value === 'object') {
    for (const [key, v] of Object.entries(value)) {
      if (
        [
          'invoke',
          'call',
          'annotation',
          'receiver',
          'tap_events',
          'long_press_events',
          'guards',
          'native',
          'required',
          'length',
        ].includes(key)
      ) {
        for (const s of [v].flat()) out.add(String(s));
      } else if (key === 'accessors_of' && String(v).includes('#')) {
        out.add(String(v)); // a supertype (`slang#BaseTranslations`), not `arb`
      } else if (key === 'platform' || key === 'input_types' || key === 'permission_names') {
        for (const s of Object.keys(v as object)) out.add(s);
      } else moduleSymbols(v, out);
    }
  }
  return out;
}

/** A fixture whose packages declare every symbol of the module. */
const SYMBOLS_IN: Record<string, string> = {
  core: 'l10n_gen', // the SDK plus intl (core's not-UI patterns name DateFormat and NumberFormat)
  go_router: 'nav_go_router',
  auto_route: 'nav_auto_route',
  get: 'nav_getx',
  gen_l10n: 'l10n_gen',
  easy_localization: 'l10n_easy',
  flutter_bloc: 'bloc_effects',
  riverpod: 'state_riverpod',
  google_maps_flutter: 'maps',
  flutter_map: 'maps',
  maplibre_gl: 'maps',
  maplibre: 'maps',
  mapbox_maps_flutter: 'maps',
  permission_handler: 'permissions_links',
  fluttertoast: 'messages_packages',
  flutter_smart_dialog: 'messages_packages',
  url_launcher: 'effects',
  share_plus: 'effects',
  image_picker: 'effects',
  file_picker: 'effects',
  animated_bottom_navigation_bar: 'tabs_index',
  slang: 'l10n_slang',
};

describe.skipIf(!enabled)('every profile symbol exists', () => {
  it('lists every built-in module', () => {
    const modules = Object.keys(builtinProfiles()).map((p) => p.replace(/^flutter\/|\.yaml$/g, ''));
    expect(Object.keys(SYMBOLS_IN).sort()).toEqual(modules.sort());
  });
  // A misspelled or renamed symbol would never match and no fixture would notice.
  // One analysis per fixture, shared by the modules whose packages it has.
  const byFixture = new Map<string, string[]>();
  for (const [module, fixture] of Object.entries(SYMBOLS_IN))
    byFixture.set(fixture, [...(byFixture.get(fixture) ?? []), module]);
  for (const [fixture, modules] of byFixture) {
    describe(`in ${fixture}'s packages`, () => {
      const t = live(fixture);
      it.each(modules)('%s resolves', async (module) => {
        const source = builtinProfiles()[`flutter/${module}.yaml`] ?? '';
        const missing = [];
        for (const symbol of moduleSymbols(parseYaml(source))) {
          if (!(await t.resolves(symbol))) missing.push(symbol);
        }
        expect(missing).toEqual([]);
      });
    });
  }
});
