/**
 * Profile system: built-in modules, activation, helpwright.yaml merge (–), path
 * expressions, matchers and `flutter/core` on the fixtures' NCM.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HelpwrightConfig, type Declaration, type Invoke, type Ncm } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import { builtinProfiles, readProfileDir, type ProfileSources } from '../src/profiles/builtin.ts';
import { isA, matchAnnotations, matchRules, noTypes, type Types } from '../src/profiles/match.ts';
import { readFirst, readPath, type PathEnv } from '../src/profiles/path.ts';
import {
  CONFIG_MODULE,
  frameworkModules,
  isActive,
  isScreenExcluded,
  loadRulebook,
  pathsOf,
  type AppFacts,
  type Rule,
  type Rulebook,
} from '../src/profiles/rulebook.ts';
import { HelpwrightError } from '../src/output.ts';
import { tempDir } from './fake-project.ts';

// ── helpers ──────────────────────────────────────────────────────────────────────────────────

const PUBSPEC = 'name: demo\ndependencies:\n  flutter:\n    sdk: flutter\n';

function facts(
  packages: string[] = [],
  files: Record<string, string> = {},
  direct: string[] = packages,
): AppFacts {
  const all: Record<string, string> = { 'pubspec.yaml': PUBSPEC, ...files };
  return {
    package: 'demo',
    packages: new Set(packages),
    direct: new Set(direct),
    readFile: (p) => all[p] ?? null,
  };
}

function config(raw: unknown): HelpwrightConfig {
  return HelpwrightConfig.parse(raw);
}

const lit = (value: string | number | boolean | null): Ncm => ({ t: 'literal', value });
const span = { file: 'lib/a.dart', line: 1 };
function inv(symbol: string, args: Record<string, Ncm> = {}, extra: Partial<Invoke> = {}): Invoke {
  return { t: 'invoke', symbol, decl: null, args, span, ...extra };
}
const closure = (...returns: Ncm[]): Ncm => ({ t: 'closure', handle: 'c', params: [], returns });

function caught(fn: () => unknown): HelpwrightError {
  try {
    fn();
  } catch (err) {
    if (err instanceof HelpwrightError) return err;
    throw err;
  }
  throw new Error('expected a HelpwrightError');
}

/** Two tiny modules standing in for a framework. */
const TOY: ProfileSources = {
  'toy/core.yaml': `
detect: { file: pubspec.yaml, contains: 'sdk: flutter' }
roles:
  button: { invoke: [toy#Button], label: [arg.child.text], handler: arg.onPressed }
  text: { invoke: toy#Text, text: arg.0 }
screens: { containers: [toy#Page], title: [arg.title.text] }
conditions: { platform: { 'toy#isWeb': web } }
`,
  'toy/router.yaml': `
activate_when: { package: [router, router_plus] }
roles:
  button: { invoke: toy#LinkButton, label: arg.text }
effects:
  navigate: [{ call: router#go, route: arg.0, mode: replace }]
screens: { containers: [toy#Page, toy#RouterPage] }
`,
  'toy/aaa.yaml': `activate_when: { package: aaa }\nrepeats: [{ invoke: toy#List.builder, item: arg.itemBuilder.returns }]\n`,
  'other/core.yaml': `detect: { file: Package.swift }\n`,
};

// ── built-in modules and activation ─────────────────────────────────────────────────

describe('built-in profiles', () => {
  it('every built-in module is valid, with core first', () => {
    const sources = builtinProfiles();
    expect(Object.keys(sources)).toContain('flutter/core.yaml');
    const frameworks = new Set(Object.keys(sources).map((p) => p.split('/')[0] ?? ''));
    for (const framework of frameworks) {
      const modules = frameworkModules(sources, framework);
      expect(modules[0]?.name).toBe(`${framework}/core`);
    }
  });

  it('reads <framework>/<module>.yaml files only, sorted', () => {
    const dir = tempDir();
    mkdirSync(join(dir, 'b'));
    mkdirSync(join(dir, 'a'));
    writeFileSync(join(dir, 'b', 'z.yaml'), 'z');
    writeFileSync(join(dir, 'b', 'core.yaml'), 'c');
    writeFileSync(join(dir, 'b', 'notes.md'), 'n');
    writeFileSync(join(dir, 'a', 'core.yaml'), 'a');
    writeFileSync(join(dir, 'top.yaml'), 't');
    expect(readProfileDir(dir)).toEqual({
      'a/core.yaml': 'a',
      'b/core.yaml': 'c',
      'b/z.yaml': 'z',
    });
  });
});

describe('activation', () => {
  const modules = Object.fromEntries(
    frameworkModules(TOY, 'toy').map(({ name, module }) => [name, module]),
  );

  it('loads core first, then the others by name', () => {
    expect(Object.keys(modules)).toEqual(['toy/core', 'toy/aaa', 'toy/router']);
  });

  it('detect needs the file, and its text when given', () => {
    const core = modules['toy/core'];
    if (!core) throw new Error('no core');
    expect(isActive(core, facts())).toBe(true);
    expect(isActive(core, { ...facts(), readFile: () => null })).toBe(false);
    expect(isActive(core, { ...facts(), readFile: () => 'name: plain_dart\n' })).toBe(false);
  });

  it('activate_when needs any listed package, transitive ones included', () => {
    const router = modules['toy/router'];
    if (!router) throw new Error('no router');
    expect(isActive(router, facts([]))).toBe(false);
    expect(isActive(router, facts(['http']))).toBe(false);
    expect(isActive(router, facts(['router_plus']))).toBe(true);
  });

  it('activate_when direct needs a dependency listed in pubspec.yaml', () => {
    const sources = { 'toy/core.yaml': 'activate_when: { package: l10n, direct: true }\n' };
    const [core] = frameworkModules(sources, 'toy');
    if (!core) throw new Error('no module');
    expect(isActive(core.module, facts(['l10n'], {}, []))).toBe(false);
    expect(isActive(core.module, facts(['l10n'], {}, ['l10n']))).toBe(true);
  });

  it('the built-in gen_l10n module is active on an l10n.yaml or a direct flutter_localizations', () => {
    const gen = frameworkModules(builtinProfiles(), 'flutter').find(
      (m) => m.name === 'flutter/gen_l10n',
    )?.module;
    if (!gen) throw new Error('no gen_l10n');
    const withYaml = {
      ...facts([], {}, []),
      readFile: (p: string) => (p === 'l10n.yaml' ? '' : null),
    };
    expect(isActive(gen, withYaml)).toBe(true);
    expect(isActive(gen, { ...facts([], {}, []), readFile: () => null })).toBe(false);
    expect(
      isActive(gen, {
        ...facts(['flutter_localizations'], {}, ['flutter_localizations']),
        readFile: () => null,
      }),
    ).toBe(true);
  });

  it('keeps only the active modules in the rulebook', () => {
    expect(loadRulebook(TOY, 'toy', facts(), null).modules).toEqual(['toy/core']);
    const book = loadRulebook(TOY, 'toy', facts(['router', 'aaa']), null);
    expect(book.modules).toEqual(['toy/core', 'toy/aaa', 'toy/router']);
    expect(book.rules.map((r) => `${r.module}:${r.kind}`)).toEqual([
      'toy/core:roles.button',
      'toy/core:roles.text',
      'toy/aaa:repeats',
      'toy/router:roles.button',
      'toy/router:effects.navigate',
    ]);
    expect(book.containers).toEqual(['toy#Page', 'toy#RouterPage']);
    expect(book.rules[4]).toEqual({
      kind: 'effects.navigate',
      module: 'toy/router',
      match: 'call',
      symbols: ['router#go'],
      attrs: { route: ['arg.0'], mode: 'replace' },
    });
  });

  it('rejects an unknown framework, naming the known ones', () => {
    const err = caught(() => loadRulebook(TOY, 'swiftui', facts(), null));
    expect(err.code).toBe('unknown_framework');
    expect(err.message).toContain('known: other, toy');
  });

  it('reports a broken built-in module as a bug', () => {
    const broken = { 'toy/core.yaml': 'roles: [' };
    expect(caught(() => frameworkModules(broken, 'toy')).code).toBe('invalid_profile');
    const invalid = { 'toy/core.yaml': 'activate_when: { package: x }\nroles: { buton: {} }\n' };
    const err = caught(() => frameworkModules(invalid, 'toy'));
    expect(err.code).toBe('invalid_profile');
    expect(err.message).toContain('toy/core');
  });
});

// ── helpwright.yaml merge ─────────────────────────────────────────────────────────────────

describe('helpwright.yaml merge', () => {
  const load = (raw: unknown, packages = ['router']) =>
    loadRulebook(TOY, 'toy', facts(packages), config(raw));
  const buttons = (book: Rulebook) => book.rules.filter((r) => r.kind === 'roles.button');

  it('+ adds a project rule first, keeping the profile rules and their attributes', () => {
    const book = load({ roles: { button: { invoke: ['+AppButton', '+ui#Brand'] } } });
    expect(book.modules).toEqual(['toy/core', 'toy/router', CONFIG_MODULE]);
    expect(buttons(book)).toEqual([
      {
        kind: 'roles.button',
        module: CONFIG_MODULE,
        match: 'invoke',
        symbols: ['demo#AppButton', 'ui#Brand'],
        attrs: { label: ['arg.child.text', 'arg.text'], handler: ['arg.onPressed'] },
      },
      expect.objectContaining({ module: 'toy/core' }),
      expect.objectContaining({ module: 'toy/router' }),
    ]);
  });

  it('a list without + replaces the profile rules of that role', () => {
    const book = load({ roles: { button: { invoke: ['AppButton'], label: 'arg.caption' } } });
    expect(buttons(book)).toEqual([
      expect.objectContaining({
        module: CONFIG_MODULE,
        symbols: ['demo#AppButton'],
        attrs: { label: ['arg.caption'], handler: ['arg.onPressed'] },
      }),
    ]);
    // Other roles are untouched.
    expect(book.rules.some((r) => r.kind === 'roles.text')).toBe(true);
  });

  it('+ attributes go after the profile ones, plain ones replace them', () => {
    const book = load({
      roles: { button: { invoke: '+Tap', label: ['+arg.title.text'], handler: 'arg.onTap' } },
    });
    expect(buttons(book)[0]?.attrs).toEqual({
      label: ['arg.child.text', 'arg.text', 'arg.title.text'],
      handler: ['arg.onTap'],
    });
  });

  it('a role the profile lacks starts empty, and named members resolve to the app', () => {
    const book = load({ roles: { toggle: { invoke: '+Prefs.toggle', value: 'arg.on' } } });
    expect(book.rules[0]).toEqual({
      kind: 'roles.toggle',
      module: CONFIG_MODULE,
      match: 'invoke',
      symbols: ['demo#Prefs.toggle'],
      attrs: { value: ['arg.on'] },
    });
  });

  it('adds conditions, and the project wins on the same symbol', () => {
    const book = load({
      conditions: { plan: { 'UserState.isPremium': 'premium' }, flag: { 'toy#isWeb': 'beta' } },
    });
    expect(book.conditions.get('demo#UserState.isPremium')).toEqual({
      type: 'plan',
      value: 'premium',
      module: CONFIG_MODULE,
    });
    expect(book.conditions.get('toy#isWeb')).toEqual({
      type: 'flag',
      value: 'beta',
      module: CONFIG_MODULE,
    });
    expect(book.modules.at(-1)).toBe(CONFIG_MODULE);
  });

  it('a config with no rules adds no module', () => {
    expect(load({ default_locale: 'de', conditions: {} }).modules).toEqual([
      'toy/core',
      'toy/router',
    ]);
  });

  it('exclude.screens takes class names and file globs', () => {
    const c = config({ exclude: { screens: ['DevMenuScreen', 'lib/debug/**', '*.g.dart'] } });
    const at = (file: string, className: string) => isScreenExcluded(c, { file, className });
    expect(at('lib/dev.dart', 'DevMenuScreen')).toBe(true);
    expect(at('lib/dev.dart', 'DevMenuScreenTwo')).toBe(false);
    expect(at('lib/debug/a/b.dart', 'X')).toBe(true);
    expect(at('lib/debugger.dart', 'X')).toBe(false);
    expect(at('x.g.dart', 'X')).toBe(true);
    expect(isScreenExcluded(null, { file: 'lib/debug/a.dart', className: 'X' })).toBe(false);
  });
});

// ── matchers ────────────────────────────────────────────────────────────────────────

describe('matchers', () => {
  const book = loadRulebook(
    TOY,
    'toy',
    facts(['router']),
    config({ roles: { link: { invoke: '+toy#Button' } } }),
  );
  const types: Types = {
    supertypes: (s) => (s === 'demo#PillButton' ? ['toy#Button', 'toy#Widget'] : []),
  };

  it('invoke matches the class and its subclasses, not its other constructors', () => {
    expect(matchRules(book, inv('toy#Text'), types).map((r) => r.kind)).toEqual(['roles.text']);
    expect(matchRules(book, inv('demo#PillButton'), types).map((r) => r.kind)).toEqual([
      'roles.link',
      'roles.button',
    ]);
    expect(matchRules(book, inv('demo#PillButton'), noTypes)).toEqual([]);
    expect(matchRules(book, inv('toy#Button.icon'), types)).toEqual([]);
    expect(matchRules(book, inv('demo#Text'), types)).toEqual([]);
  });

  it('call matches exactly that symbol', () => {
    expect(matchRules(book, inv('router#go'), types).map((r) => r.kind)).toEqual([
      'effects.navigate',
    ]);
    const sub: Types = { supertypes: () => ['router#go'] };
    expect(matchRules(book, inv('demo#go'), sub)).toEqual([]);
  });

  it('filters by kind or kind prefix, in precedence order (helpwright.yaml first)', () => {
    const node = inv('toy#Button');
    expect(matchRules(book, node, types, 'roles.').map((r) => r.module)).toEqual([
      CONFIG_MODULE,
      'toy/core',
    ]);
    expect(matchRules(book, node, types, 'roles.button').map((r) => r.module)).toEqual([
      'toy/core',
    ]);
    expect(matchRules(book, node, types, 'effects.')).toEqual([]);
  });

  it('annotation rules match annotated declarations, not calls', () => {
    const sources = {
      'toy/core.yaml':
        'detect: { file: pubspec.yaml }\nscreens: { routes: [{ annotation: toy#Route }, { invoke: toy#R, path: arg.0 }] }\n',
    };
    const b = loadRulebook(sources, 'toy', facts(), null);
    const decl = (annotations?: string[]): Declaration => ({
      decl: 'h',
      symbol: 'demo#Home',
      kind: 'class',
      supertypes: [],
      ...(annotations ? { annotations } : {}),
      span,
    });
    expect(matchAnnotations(b, decl(['toy#Other', 'toy#Route'])).map((r) => r.symbols)).toEqual([
      ['toy#Route'],
    ]);
    expect(matchAnnotations(b, decl(['toy#Route']), 'roles.button')).toEqual([]);
    expect(matchAnnotations(b, decl())).toEqual([]);
    expect(matchRules(b, inv('toy#Route'), noTypes)).toEqual([]);
  });

  it('receiver narrows a call to the field it is called on', () => {
    const sources = {
      'toy/core.yaml':
        "detect: { file: pubspec.yaml }\nmaps: { handlers: [{ call: 'dart:core#List.add', receiver: toy#Map.onTap, handler: arg.0 }] }\n",
    };
    const b = loadRulebook(sources, 'toy', facts(), null);
    const add = (receiver?: Ncm) => inv('dart:core#List.add', {}, receiver ? { receiver } : {});
    const field: Ncm = { t: 'expr', source: 'c.onTap', symbol: 'toy#Map.onTap' };
    expect(matchRules(b, add(field), noTypes).map((r) => r.kind)).toEqual(['maps.handlers']);
    expect(matchRules(b, add({ t: 'expr', source: 'items' }), noTypes)).toEqual([]);
    expect(matchRules(b, add(), noTypes)).toEqual([]);
  });

  it('flattens every section: strings accessors, state, maps and map events', () => {
    const sources = {
      'toy/core.yaml': `detect: { file: pubspec.yaml }
strings: [{ accessors_of: arb }, { call: toy#tr, key: arg.0, table: t }]
state: { emits: [{ call: toy#emit, state: arg.0 }] }
maps:
  widgets: [{ invoke: toy#Map, handle: arg.onCreated }]
  tap_events: toy#Click
  long_press_events: [toy#Hold]
  handlers: [{ call: toy#on, handler: arg.0, layer_param: 3, gesture: long_press }]
`,
    };
    const b = loadRulebook(sources, 'toy', facts(), null);
    expect(b.rules.map((r) => `${r.kind}:${String(r.match)}`)).toEqual([
      'strings:null',
      'strings:call',
      'state.emits:call',
      'maps.widgets:invoke',
      'maps.handlers:call',
    ]);
    expect(b.rules[0]?.attrs).toEqual({ accessors_of: 'arb' });
    expect(b.rules[4]?.attrs).toEqual({
      handler: ['arg.0'],
      layer_param: 3,
      gesture: 'long_press',
    });
    expect(pathsOf(b.rules[4] as Rule, 'handler')).toEqual(['arg.0']);
    expect(() => pathsOf(b.rules[4] as Rule, 'layer_param')).toThrow(/not a path/);
    expect(pathsOf(b.rules[4] as Rule, 'missing')).toEqual([]);
    expect([...b.mapEvents]).toEqual([
      ['toy#Click', 'tap'],
      ['toy#Hold', 'long_press'],
    ]);
  });

  it('annotation rules match no call or constructor', () => {
    const sources = {
      'toy/core.yaml':
        'detect: { file: pubspec.yaml }\nscreens: { routes: [{ annotation: toy#Route }] }\n',
    };
    const b = loadRulebook(sources, 'toy', facts(), null);
    expect(matchRules(b, inv('toy#Route'), noTypes)).toEqual([]);
  });

  it('isA checks the class and its supertypes', () => {
    expect(isA('toy#Page', ['toy#Page'], noTypes)).toBe(true);
    expect(isA('demo#PillButton', ['toy#Button'], types)).toBe(true);
    expect(isA('demo#PillButton', ['toy#Page'], types)).toBe(false);
  });
});

// ── path expressions ────────────────────────────────────────────────────────────────

describe('path expressions', () => {
  const book = loadRulebook(TOY, 'toy', facts(), null);
  const env: PathEnv = { book, types: noTypes };
  const read = (node: Ncm, path: string) => readPath(node, path, env).map((v) => v.node);
  const text = (s: string) => inv('toy#Text', { '0': lit(s) });

  it('reads arguments by name and position', () => {
    const node = inv('toy#Button', { child: text('Save'), '0': lit(1) });
    expect(read(node, 'arg.0')).toEqual([lit(1)]);
    expect(read(node, 'arg.child.arg.0')).toEqual([lit('Save')]);
    expect(read(node, 'arg.missing')).toEqual([]);
    expect(read(lit('x'), 'arg.0')).toEqual([]);
  });

  it('last reads the last item of a list, and nothing from an empty list or a non-list', () => {
    const list: Ncm = { t: 'list', items: [text('A'), text('B')] };
    expect(read(inv('toy#Button', { '0': list }), 'arg.0.last')).toEqual([text('B')]);
    expect(read({ t: 'list', items: [] }, 'last')).toEqual([]);
    expect(read(text('A'), 'last')).toEqual([]);
  });

  it('text goes through the text role, and text values are their own text', () => {
    expect(read(inv('toy#Button', { child: text('Save') }), 'arg.child.text')).toEqual([
      lit('Save'),
    ]);
    expect(read(lit('Hi'), 'text')).toEqual([lit('Hi')]);
    const template: Ncm = { t: 'template', parts: [lit('Hi '), { t: 'expr', source: 'name' }] };
    expect(read(template, 'text')).toEqual([template]);
    const constant: Ncm = { t: 'const', symbol: 'demo#kTitle', value: lit('Notes') };
    expect(read(constant, 'text')).toEqual([constant]);
    const name: Ncm = { t: 'expr', source: 'user.name', type: 'dart:core#String' };
    expect(read(name, 'text')).toEqual([name]);
    // Not text: numbers, untyped runtime values, widgets with no text role.
    expect(read(lit(3), 'text')).toEqual([]);
    expect(read({ t: 'expr', source: 'widget' }, 'text')).toEqual([]);
    expect(read(inv('toy#Icon'), 'text')).toEqual([]);
  });

  it('returns reads every value a closure returns; receiver reads the receiver', () => {
    const node = inv('toy#Route', { builder: closure(inv('demo#A'), inv('demo#B')) });
    expect(read(node, 'arg.builder.returns').map((n) => (n as Invoke).symbol)).toEqual([
      'demo#A',
      'demo#B',
    ]);
    expect(read(inv('ext#tr', {}, { receiver: lit('key') }), 'receiver')).toEqual([lit('key')]);
    expect(read(inv('ext#tr'), 'receiver')).toEqual([]);
    expect(read(lit('x'), 'returns')).toEqual([]);
  });

  it('> keeps only values of that class or a subclass', () => {
    const bar = inv('toy#Bar', { title: text('Notes') });
    const page = inv('toy#Page', { bar });
    expect(read(page, 'arg.bar > toy#Bar.arg.title.text')).toEqual([lit('Notes')]);
    expect(read(page, 'arg.bar > toy#Other.arg.title')).toEqual([]);
    expect(read(page, 'arg.bar > toy#Bar')).toEqual([bar]);
    const sub: PathEnv = { book, types: { supertypes: () => ['toy#Other'] } };
    expect(readPath(page, 'arg.bar > toy#Other', sub).map((v) => v.node)).toEqual([bar]);
  });

  it('splits a conditional into both branches, each with its condition', () => {
    const cond = { op: 'test', value: { t: 'expr', source: 'isEdit' } } as const;
    const node = inv('toy#Button', {
      child: {
        t: 'conditional',
        cond,
        source: 'isEdit',
        then: text('Edit'),
        else: text('New'),
        span,
      },
    });
    expect(readPath(node, 'arg.child.text', env)).toEqual([
      { node: lit('Edit'), when: [{ cond, source: 'isEdit', holds: true, span }] },
      { node: lit('New'), when: [{ cond, source: 'isEdit', holds: false, span }] },
    ]);
    const onlyIf = inv('toy#Button', {
      child: { t: 'conditional', cond, source: 'isEdit', then: text('Edit'), else: null, span },
    });
    expect(readPath(onlyIf, 'arg.child.text', env)).toHaveLength(1);
  });

  it('type_arg reads a type argument as an expression naming the class', () => {
    const on = inv('bloc#on', {}, { type_args: ['app#Submitted', null] });
    expect(read(on, 'type_arg.0')).toEqual([
      { t: 'expr', source: 'app#Submitted', symbol: 'app#Submitted' },
    ]);
    expect(read(on, 'type_arg.1')).toEqual([]);
    expect(read(on, 'type_arg.2')).toEqual([]);
    expect(read(inv('bloc#on'), 'type_arg.0')).toEqual([]);
    expect(read(lit('x'), 'type_arg.0')).toEqual([]);
  });

  it('reads through structured constants', () => {
    const node: Ncm = {
      t: 'const',
      symbol: 'demo#kSave',
      value: inv('toy#Button', { child: text('Save') }),
    };
    expect(read(node, 'arg.child.text')).toEqual([lit('Save')]);
  });

  it('first one found wins', () => {
    const node = inv('toy#Button', { tooltip: lit('Tip'), child: text('Save') });
    expect(
      readFirst(node, ['arg.label.text', 'arg.child.text', 'arg.tooltip'], env).map((v) => v.node),
    ).toEqual([lit('Save')]);
    expect(readFirst(node, ['arg.label', 'arg.tooltip'], env).map((v) => v.node)).toEqual([
      lit('Tip'),
    ]);
    expect(readFirst(node, 'arg.nothing', env)).toEqual([]);
  });

  it('throws on a path that was never validated', () => {
    expect(() => readPath(lit('x'), 'arg', env)).toThrow(/invalid path/);
  });
});
