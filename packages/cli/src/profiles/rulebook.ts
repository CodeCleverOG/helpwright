/**
 * The rulebook one app is scanned with (–): the built-in profile modules
 * of its framework that apply to it, plus the project's own rules from `.helpwright/helpwright.yaml`.
 *
 * - **Activation.** A framework module (`detect`) applies when the file exists in the app and
 *   contains the text. A package module (`activate_when`) applies when any of its packages is in
 *   the app's lock file, transitive ones included: rules match resolved symbols, and a package
 *   reached through another one (`flutter_riverpod` under `hooks_riverpod`) declares the same
 *   symbols. With `direct: true` only the app's own dependencies count (gen-l10n needs `intl` as
 *   one, while many apps get it through other packages).
 * - **Order.** `<framework>/core` first, then the other modules by name. Rules from `helpwright.yaml`
 *   come before all of them, so the project's own rules win.
 * - **helpwright.yaml roles.** A bare name (`AppButton`) is a declaration in the app's own package.
 *   `invoke: [+AppButton]` adds a rule for the role and keeps the profile's rules; a list without
 *   `+` replaces the profile's rules for that role. The project rule's attributes default to the
 *   profile's for that role: a `+` list is added after them, a list without `+` replaces them.
 * - **helpwright.yaml conditions** are added; on the same symbol, the project's meaning wins.
 */
import { matchesGlob } from 'node:path';
import {
  type InputType,
  type HelpwrightConfig,
  type Platform,
  ProfileModule,
  TOOL_NAME,
  formatPath,
} from '@helpwright/core';
import { parse as parseYaml } from 'yaml';
import { CONFIG_FILE } from '../config.ts';
import { HelpwrightError } from '../output.ts';
import type { ProfileSources } from './builtin.ts';

/** How a rule finds its nodes; `null` for a rule matched another way (`accessors_of`). */
export type MatchKind = 'invoke' | 'call' | 'annotation' | null;

/** One rule of any section, flattened so the engine can index and match them the same way. */
export interface Rule {
  /** `roles.button`, `effects.navigate`, `screens.routes`, `repeats`, `strings`, `state.listeners`. */
  kind: string;
  /** Where it comes from (`flutter/core`, `helpwright.yaml`); names the extractor in the artifacts. */
  module: string;
  match: MatchKind;
  symbols: string[];
  /** The rule's other keys. Paths are lists of path expressions, "first one found wins". */
  attrs: Record<string, Attr>;
}

export type Attr = string | string[] | number | boolean;

export type ConditionType = keyof NonNullable<ProfileModule['conditions']>;

export interface ConditionRule {
  type: ConditionType;
  /** The platforms where it's true (`platform`), or what it means when true (the others). */
  value: Platform[] | string;
  module: string;
}

export interface Rulebook {
  framework: string;
  /** Active modules in load order, then `helpwright.yaml` when it adds anything. */
  modules: string[];
  /** In precedence order: `helpwright.yaml` first, then the modules in load order. */
  rules: Rule[];
  /** Screen containers (`flutter#Scaffold`) and title paths, from every module. */
  containers: string[];
  titles: string[];
  /** Condition symbol → its meaning. */
  conditions: Map<string, ConditionRule>;
  /** Keyboard type constant → input type. */
  inputTypes: Map<string, InputType>;
  /** Method symbol → how it changes a text (`dart:core#String.toUpperCase` → `upper`). */
  textChanges: Map<string, 'upper' | 'lower' | 'trim' | 'int'>;
  /** Map event class → the gesture it is (`maps.tap_events`, `maps.long_press_events`). */
  mapEvents: Map<string, 'tap' | 'long_press'>;
  /** Framework packages whose code is never read, and the packages active modules cover. */
  sdk: Set<string>;
  covered: Set<string>;
  /** Calls and widgets where code leaves Dart for the platform. */
  native: Set<string>;
  /** Permission constant → the platform permission names it stands for. */
  permissionNames: Map<string, string[]>;
  /** Framework checks that are never conditions (`mounted`, form validation). */
  guards: Set<string>;
  /** Methods a route guard class overrides, run before its route opens. */
  guardMethods: Set<string>;
  /** What validator checks mean (emptiness checks, length getters), and form-submit calls. */
  validation: { required: Set<string>; length: Set<string>; submit: Set<string> };
  /**
   * Strings that are not UI. A call symbol, and the argument keys that count when
   * the rule names them. `mapKey` / `thrown` / `asserted` are positions, not symbols.
   */
  notUi: {
    rules: { reason: string; symbols: string[]; args?: string[] }[];
    mapKey: boolean;
    thrown: boolean;
    asserted: boolean;
  };
}

/** The project rules' module name, as it appears in `modules` and extractor names. */
export const CONFIG_MODULE = 'helpwright.yaml';

const BUG_FIX = `This is a bug in ${TOOL_NAME}'s built-in profiles. Please report it.`;

/** The framework's modules, parsed and validated, in load order. */
export function frameworkModules(
  sources: ProfileSources,
  framework: string,
): { name: string; module: ProfileModule }[] {
  const prefix = `${framework}/`;
  const paths = Object.keys(sources).filter((p) => p.startsWith(prefix));
  if (paths.length === 0) {
    const known = [...new Set(Object.keys(sources).map((p) => p.split('/')[0]))].sort();
    throw new HelpwrightError(
      'unknown_framework',
      `${CONFIG_FILE} extends "${framework}", which is not a framework ${TOOL_NAME} knows (known: ${known.join(', ')}).`,
      `Set "extends" in ${CONFIG_FILE} to one of: ${known.join(', ')}, or remove it.`,
    );
  }
  const name = (p: string) => p.slice(0, -'.yaml'.length);
  const core = `${framework}/core`;
  return paths
    .map(name)
    .sort((a, b) => (a === core ? -1 : b === core ? 1 : a < b ? -1 : 1))
    .map((n) => ({ name: n, module: parseModule(n, sources[`${n}.yaml`] ?? '') }));
}

function parseModule(name: string, text: string): ProfileModule {
  let raw: unknown;
  try {
    raw = parseYaml(text);
  } catch (err) {
    const reason = err instanceof Error ? err.message.split('\n')[0] : String(err);
    throw new HelpwrightError(
      'invalid_profile',
      `Profile ${name} is not valid YAML: ${reason}`,
      BUG_FIX,
    );
  }
  const result = ProfileModule.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new HelpwrightError(
      'invalid_profile',
      `Profile ${name} is invalid at ${formatPath(issue?.path ?? [])}: ${issue?.message ?? 'unknown problem'}.`,
      BUG_FIX,
    );
  }
  return result.data;
}

/** What activation looks at: files in the app, and the packages it resolves. */
export interface AppFacts {
  /** The app's own package name (bare names in helpwright.yaml are declared there). */
  package: string;
  /** Every package in the lock file (direct and transitive). */
  packages: ReadonlySet<string>;
  /** The packages the app depends on directly (pubspec.yaml). */
  direct: ReadonlySet<string>;
  /** The text of a file relative to the app root, or null when there is none. */
  readFile(path: string): string | null;
}

export function isActive(module: ProfileModule, app: AppFacts): boolean {
  if (module.detect) {
    const text = app.readFile(module.detect.file);
    if (
      text !== null &&
      (module.detect.contains === undefined || text.includes(module.detect.contains))
    )
      return true;
  }
  const when = module.activate_when;
  if (!when) return false;
  const packages = when.direct ? app.direct : app.packages;
  return when.package.some((p) => packages.has(p));
}

/** The rulebook for one app: active built-in modules, then the project's rules. */
export function loadRulebook(
  sources: ProfileSources,
  framework: string,
  app: AppFacts,
  config: HelpwrightConfig | null,
): Rulebook {
  const active = frameworkModules(sources, framework).filter(({ module }) => isActive(module, app));
  const book: Rulebook = {
    framework,
    modules: active.map((m) => m.name),
    rules: [],
    containers: [],
    titles: [],
    conditions: new Map(),
    inputTypes: new Map(),
    textChanges: new Map(),
    mapEvents: new Map(),
    sdk: new Set(),
    covered: new Set(),
    native: new Set(),
    permissionNames: new Map(),
    guards: new Set(),
    guardMethods: new Set(),
    validation: { required: new Set(), length: new Set(), submit: new Set() },
    notUi: { rules: [], mapKey: false, thrown: false, asserted: false },
  };
  for (const { name, module } of active) addModule(book, name, module);
  if (config) applyConfig(book, config, app.package);
  return book;
}

const pushUnique = (list: string[], items: readonly string[]) => {
  for (const i of items) if (!list.includes(i)) list.push(i);
};

function addModule(book: Rulebook, name: string, m: ProfileModule): void {
  const add = (kind: string, rule: object) => book.rules.push(flatten(kind, name, rule));
  for (const [role, rule] of Object.entries(m.roles ?? {})) if (rule) add(`roles.${role}`, rule);
  for (const [effect, rules] of Object.entries(m.effects ?? {}))
    for (const rule of rules ?? []) add(`effects.${effect}`, rule);
  for (const rule of m.screens?.routes ?? []) add('screens.routes', rule);
  for (const rule of m.screens?.drawers ?? []) add('screens.drawers', rule);
  for (const rule of m.screens?.tabs ?? []) add('screens.tabs', rule);
  for (const rule of m.repeats ?? []) add('repeats', rule);
  for (const rule of m.strings ?? []) add('strings', rule);
  for (const [part, rules] of Object.entries(m.state ?? {}))
    for (const rule of rules ?? []) add(`state.${part}`, rule);
  const { tap_events, long_press_events, ...maps } = m.maps ?? {};
  for (const [part, rules] of Object.entries(maps))
    for (const rule of rules ?? []) add(`maps.${part}`, rule);
  for (const symbol of tap_events ?? []) book.mapEvents.set(symbol, 'tap');
  for (const symbol of long_press_events ?? []) book.mapEvents.set(symbol, 'long_press');
  pushUnique(book.containers, m.screens?.containers ?? []);
  pushUnique(book.titles, m.screens?.title ?? []);
  addConditions(book, name, m.conditions);
  for (const [symbol, type] of Object.entries(m.input_types ?? {}))
    book.inputTypes.set(symbol, type);
  for (const [symbol, change] of Object.entries(m.text_changes ?? {}))
    book.textChanges.set(symbol, change);
  for (const p of m.sdk ?? []) book.sdk.add(p);
  for (const p of m.activate_when?.package ?? []) book.covered.add(p);
  for (const symbol of m.native ?? []) book.native.add(symbol);
  for (const rule of m.permissions ?? []) add('permissions', rule);
  for (const [symbol, names] of Object.entries(m.permission_names ?? {}))
    book.permissionNames.set(symbol, names);
  for (const symbol of m.guards ?? []) book.guards.add(symbol);
  for (const rule of m.triggers?.back ?? []) add('triggers.back', rule);
  for (const symbol of m.triggers?.guard_methods ?? []) book.guardMethods.add(symbol);
  for (const symbol of m.validation?.required ?? []) book.validation.required.add(symbol);
  for (const symbol of m.validation?.length ?? []) book.validation.length.add(symbol);
  for (const symbol of m.validation?.submit ?? []) book.validation.submit.add(symbol);
  for (const [reason, entries] of Object.entries(m.not_ui ?? {})) {
    for (const entry of entries) {
      if ('map_key' in entry) book.notUi.mapKey = true;
      else if ('thrown' in entry) book.notUi.thrown = true;
      else if ('asserted' in entry) book.notUi.asserted = true;
      else {
        book.notUi.rules.push({
          reason,
          symbols: entry.call ?? entry.invoke ?? entry.annotation ?? [],
          ...(entry.arg ? { args: entry.arg } : {}),
        });
      }
    }
  }
}

function addConditions(
  book: Rulebook,
  module: string,
  conditions: ProfileModule['conditions'],
  resolve: (symbol: string) => string = (s) => s,
): void {
  for (const [type, map] of Object.entries(conditions ?? {}) as [ConditionType, object][]) {
    for (const [symbol, value] of Object.entries(map) as [string, Platform[] | string][]) {
      book.conditions.set(resolve(symbol), { type, value, module });
    }
  }
}

function flatten(kind: string, module: string, rule: object): Rule {
  const attrs: Record<string, Attr> = {};
  let match: MatchKind = null;
  let symbols: string[] = [];
  for (const [key, value] of Object.entries(rule) as [string, Attr | undefined][]) {
    if (value === undefined) continue;
    if (key === 'invoke' || key === 'call' || key === 'annotation') {
      match = key;
      symbols = value as string[];
    } else {
      attrs[key] = value;
    }
  }
  return { kind, module, match, symbols, attrs };
}

/** A rule's path list for `key` (empty when it has none). Role attributes are all paths. */
export function pathsOf(rule: Rule, key: string): string[] {
  const value = rule.attrs[key];
  if (value === undefined) return [];
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value;
  throw new Error(`${rule.module} ${rule.kind}.${key} is not a path`);
}

const plus = (items: readonly string[]) =>
  items.length > 0 && items.every((i) => i.startsWith('+'));
const strip = (items: readonly string[]) => items.map((i) => i.replace(/^\+/, ''));

/** Adds the project's roles and conditions. */
function applyConfig(book: Rulebook, config: HelpwrightConfig, appPackage: string): void {
  const resolve = (s: string) => (s.includes('#') ? s : `${appPackage}#${s}`);
  const projectRules: Rule[] = [];
  for (const [role, configRule] of Object.entries(config.roles ?? {})) {
    if (!configRule) continue;
    const kind = `roles.${role}`;
    const written = flatten(kind, CONFIG_MODULE, configRule);
    // The profile's attributes for this role, merged across modules in order.
    const inherited: Record<string, string[]> = {};
    for (const r of book.rules.filter((r) => r.kind === kind)) {
      for (const key of Object.keys(r.attrs)) pushUnique((inherited[key] ??= []), pathsOf(r, key));
    }
    const attrs: Record<string, string[]> = { ...inherited };
    for (const key of Object.keys(written.attrs)) {
      const items = pathsOf(written, key);
      attrs[key] = plus(items) ? [...(inherited[key] ?? []), ...strip(items)] : items;
    }
    if (!plus(written.symbols)) book.rules = book.rules.filter((r) => r.kind !== kind);
    projectRules.push({ ...written, symbols: strip(written.symbols).map(resolve), attrs });
  }
  addConditions(book, CONFIG_MODULE, config.conditions, resolve);
  book.rules = [...projectRules, ...book.rules];
  const hasConditions = Object.values(config.conditions ?? {}).some(
    (map) => Object.keys(map ?? {}).length > 0,
  );
  if (projectRules.length > 0 || hasConditions) book.modules.push(CONFIG_MODULE);
}

/**
 * Whether helpwright.yaml leaves a screen out (`exclude.screens`). An entry that is a plain name is a
 * class name (`DevMenuScreen`); anything else is a glob of files relative to the app root.
 */
export function isScreenExcluded(
  config: HelpwrightConfig | null,
  screen: { file: string; className: string },
): boolean {
  return (config?.exclude?.screens ?? []).some((entry) =>
    /^[A-Za-z_$][\w$]*$/.test(entry) ? entry === screen.className : matchesGlob(screen.file, entry),
  );
}
