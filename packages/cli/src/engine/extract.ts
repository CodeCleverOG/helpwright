/**
 * The extraction engine: asks the analyzer questions (Code Query API), looks
 * the answers up in the rulebook (profiles + helpwright.yaml), and builds the artifacts' nodes and edges.
 * It holds no framework knowledge: every symbol it acts on comes from a rule.
 *
 * The passes, in order:
 * 1. **Index** the app's declarations (enclosing symbols, supertypes, parameters).
 * 2. **Routes**: from `main()` → `runApp(…)` → the app widget → route rules.
 * 3. **Screens**: route targets, classes whose root is a screen container, and what
 *    effects open (dialogs, sheets, pushed widgets). A worklist: walking a screen can find more.
 * 4. **Tree walk** (–): each screen's `uiTree`, through the app's own components with
 *    their arguments bound, matching roles → actions and fields with labels, icons and slots.
 * 5. **Effects**: each handler's calls, through the app's code, to effect rules.
 */
import { matchesGlob } from 'node:path';
import {
  Locale,
  type Cond,
  type Declaration,
  type Invoke,
  type HelpwrightConfig,
  type Ncm,
} from '@helpwright/core';
import { TEXT_KEYS, hash8 } from '../artifacts/hash.ts';
import { slug, stringKeyId } from '../artifacts/ids.ts';
import { isA, matchRules, type Types } from '../profiles/match.ts';
import { readFirst, type PathValue, type When } from '../profiles/path.ts';
import { isScreenExcluded, pathsOf, type Rule, type Rulebook } from '../profiles/rulebook.ts';
import {
  tableStrings,
  templateLocale,
  type Fact,
  type StringFact,
  type Translation,
} from '../resources/strings.ts';
import {
  chainConditions,
  condMentions,
  conditionsOf,
  sourceOf,
  stateConditionsOf,
  stateValues,
  type CondFact,
} from './conditions.ts';
import { constIdentity, fieldEquality, settled } from './domains.ts';
import type { Call, CodeQuery } from './query.ts';
import {
  constText,
  finalStringIds,
  keyOf,
  knownText,
  resolveText,
  textId,
  type TextEnv,
  type TextMethod,
} from './text.ts';
import {
  codeIndex,
  functionsReached,
  liveDeclarations,
  type CodeDecl,
  type CodeEdge,
  type CodeIndex,
} from './code-index.ts';
import { inventory, visitAll, type InventoryItem } from './inventory.ts';
import { linkPaths } from './linker.ts';
import { appSymbol, nameOf, ownerSymbol, shortSymbol, symbolPackage } from './symbols.ts';
import {
  NO_BINDINGS,
  bind,
  bindArgs,
  bindCond,
  bindInvoke,
  bindingsOf,
  eachBinding,
  foldUnchanged,
  merge,
  originOf,
  type Bindings,
  type Site,
} from './values.ts';

type Confidence = 'exact' | 'inferred' | 'traced';
/** What starts a navigation that isn't a tap or a screen opening. */
type Via = 'listener' | 'back' | 'redirect' | 'app_event';
type NodeFact = Fact<'screen' | 'action' | 'field' | 'message' | 'condition' | 'validation'>;
export interface EdgeFact {
  from: string;
  type: string;
  to: string;
  mode?: string;
  via?: Via;
  when?: string[];
  source?: {
    file: string;
    line: number;
    symbol?: string;
    extractor: string;
    confidence: Confidence;
  };
}

export interface ExtractInput {
  query: CodeQuery;
  book: Rulebook;
  /** The app's own package: its symbols are app code, followed by the engine. */
  appPackage: string;
  config: HelpwrightConfig | null;
  /** String nodes from the resource files (translations, platform texts). */
  strings: readonly StringFact[];
  defaultLocale: string;
  /**
   * Reads a translation folder the code names (`EasyLocalization(path: 'assets/translations')`,
   * relative to the app root) into string nodes. The engine finds folders; files are read here.
   */
  readFolder?: (folder: string, table: string) => StringFact[];
  /**
   * How many calls into dependency code one handler's trace may follow (a large
   * safety budget, not a small depth). Running out is a reported gap naming the symbol.
   */
  budget?: number;
  /**
   * The app's generated files (`lib/l10n/app_localizations_en.dart`, `*.g.dart`): analyzed like
   * any file, never inventoried, so their strings and declarations are never coverage gaps.
   */
  generated?: readonly string[];
  /** Permissions and deep links from the platform files. */
  permissions?: readonly Fact<'permission'>[];
  deepLinks?: readonly Fact<'deep_link'>[];
}

export interface Gap {
  kind:
    | 'unresolved_effect'
    | 'unresolved_string'
    | 'unreached_widget'
    | 'opaque_ui'
    | 'unknown_route'
    | 'unplaced_page'
    | 'unread_declaration';
  file: string;
  line: number;
  detail: string;
}

/** A form submit (an action whose handler validates a form) and its screen's fields, in UI order. */
export interface Submit {
  action: string;
  screen: string;
  fields: string[];
}

export interface Extraction {
  nodes: (
    | NodeFact
    | StringFact
    | Fact<'nav_section'>
    | Fact<'route_group'>
    | Fact<'permission'>
    | Fact<'deep_link'>
  )[];
  edges: EdgeFact[];
  gaps: Gap[];
  /** Form submits, for the derived flows: not artifact facts themselves. */
  submits: Submit[];
  /** Dependency packages whose code the engine read because no profile module covers them. */
  packagesRead: string[];
  /**
   * Ids Helpwright gave to two different texts or two different conditions: a bug in Helpwright,
   * so one of them is wrong in the artifacts. Every scan checks it; tests require none.
   */
  collisions: string[];
  /** Everything the app's code can show, reached or not: internal, not an artifact. */
  inventory: InventoryItem[];
  /** Every declaration in the app's own code, and the calls between them: internal. */
  codeIndex: CodeIndex;
  /**
   * Declarations the walk entered, with the screen ids it entered them from. A symbol
   * the entry reached before any screen existed has an empty list.
   */
  reached: { symbol: string; screens: string[] }[];
  /** Declarations `helpwright.yaml` leaves out: they are not "not covered" gaps. */
  excluded: string[];
  /** The generated files the input named: their declarations are never gaps. */
  generated?: string[];
  /**
   * Places in code the app can run that create each screen, by screen id, at most
   * five. None: Helpwright found no code that opens the screen. Entry screens are left out.
   */
  openedAt?: Record<string, { symbol: string; file: string; line: number }[]>;
  /**
   * Places the linker attached to a fact the walk recorded elsewhere: a helper's
   * message, sourced at the call, still explains the helper. Empty screens are left out.
   */
  linkedPlaces?: {
    file: string;
    line: number;
    symbol?: string;
    texts: string[];
    screens: string[];
  }[];
}

// ── screens ──────────────────────────────────────────────────────────────────────────────────

type ScreenType = 'page' | 'dialog' | 'sheet' | 'tab' | 'drawer';

interface Screen {
  /** A class symbol, or `inline:<file>:<line>` for a dialog or sheet built in place. */
  key: string;
  className?: string;
  tree: Ncm | null;
  bindings: Bindings;
  source: { file: string; line: number; symbol?: string };
  /** `inferred` for a dialog or sheet a dependency's code builds. */
  confidence?: Confidence;
  routes: Set<string>;
  entry: boolean;
  /** How effects open it (dialog, sheet), how shells show it (tab, drawer). */
  shownAs: Set<ScreenType>;
  gates: CondFact[];
  gateSite?: { file: string; line: number };
  /** The test that makes it the page the app starts on (`home: signedIn ? Home() : Login()`). */
  startGates: CondFact[];
  startSite?: { file: string; line: number };
  id: string;
  walked: boolean;
  /** For a drawer: the screen it slides over, and from which side. */
  drawerOf?: { owner: Screen; side: DrawerSide };
  /** For a tab view built in place: the page it is in, and the tab that shows it. */
  tabOf?: { owner: Screen; tab: Invoke };
  /**
   * For a screen class: the widget fields each place that opens it sets
   * (`showDialog(builder: (_) => ConfirmBox(onOk: …))`), by place.
   */
  openers: Map<string, { fields: ReadonlyMap<string, Ncm>; site: { file: string; line: number } }>;
  /**
   * The widget fields the screen class was walked with, because every place that opened it so
   * far handed the same one: field symbol → that value's key.
   */
  handed?: Map<string, string>;
}

/** A tap on a screen class that calls a function the class was handed, followed after the walk. */
interface HandedIn {
  field: string;
  trace: Trace;
  at: { file: string; line: number };
}

type DrawerSide = 'start' | 'end';

/** A drawer a screen has, and the conditions under which it's that one (`switch (type)`). */
interface Drawer {
  side: DrawerSide;
  target: Screen;
  when: CondFact[];
  /** The tests that pick this drawer (`switch (type)`), so a tap that set the field opens only it. */
  tests: When[];
}

/** Where the tree walk is: what the screen shows around the node being walked. */
interface WalkAt {
  slot: string[];
  gates: Element['gates'];
  bindings: Bindings;
  site: Site | undefined;
  depth: number;
  /** The dependency widget this part of the tree comes from (`FancyButton(…)`). */
  component?: Invoke | undefined;
  /** Values already walked where the app wrote them (a dependency widget's `child:`). */
  skip?: ReadonlySet<Ncm> | undefined;
  /** Inside an action or field: its texts are its own, not messages. */
  inElement?: boolean | undefined;
  /** Inside a loop over known items: where the app writes this copy's item. */
  item?: Site | undefined;
  /**
   * Field equalities that hold here. One means this node is the view for that
   * value (`pages[field]`'s branch).
   */
  values?: { field: string; value: Ncm; when: When }[] | undefined;
}

/** A selector: its choices, each worth a value, and the key it picks views by. */
interface Picker {
  /** `c:<controller>`, `f:<app field>`, `self:<place>` (a widget that is both), or `default`. */
  key: string;
  choices: { tab: Invoke; value: string }[];
  /** A bar the app shows (its choices are `tab` actions); undefined for the app's own taps. */
  bar: Invoke | undefined;
}

/** The pickers a screen has, and the switchers its walk found. */
interface PageTabs {
  pickers: Picker[];
  views: {
    span: { file: string; line: number };
    key: string;
    /** Each view with the value that picks it; `undefined` for the one shown otherwise. */
    views: { value: string | undefined; view: Ncm }[];
    at: WalkAt;
    /** The switcher itself, walked as plain UI when it turns out to pick nothing. */
    node: Ncm;
  }[];
}

const SUFFIX = /(?:Screen|Page|View|Dialog|Sheet|Tab|Drawer)$/;
/** Longest list a loop is walked item by item over (a country list stays one template). */
const MAX_LOOP_ITEMS = 30;

/**
 * The items a loop walks one by one: a list known before the app runs, written or
 * constant, of 1 to MAX_LOOP_ITEMS items, in a loop that names its variable. Else undefined:
 * the loop stays one template.
 */
export function loopList(node: Extract<Ncm, { t: 'repeat' }>): Ncm[] | undefined {
  if (node.each === undefined) return undefined;
  const source = node.source.t === 'const' ? node.source.value : node.source;
  if (source.t !== 'list' || source.items.length === 0) return undefined;
  return source.items.length > MAX_LOOP_ITEMS ? undefined : source.items;
}
const WIDGET = 'flutter#Widget';
/** A call of a function value with no declaration of its own; the value is the receiver. */
const FUNCTION_CALL = 'dart:core#Function.call';

/**
 * Where the app writes a loop copy's item in a list (`PillChoice(label: '1D')`), when in its own
 * code. Not a constant's declaration (`UserRole.values`): the copy stays where it is built.
 */
function itemSite(b: Bindings): Site | undefined {
  const made = [...(b.each?.values() ?? [])][0]?.item;
  const span = made && made.t !== 'const' && 'span' in made ? made.span : undefined;
  if (!span || span.file.startsWith('package:')) return undefined;
  return { file: span.file, line: span.line, inferred: true };
}

/** `ForgotPasswordScreen` → `forgot_password`. */
export function screenSlug(className: string): string {
  const base = className.replace(/^_+/, '').replace(SUFFIX, '') || className;
  return slug(base.replace(/([a-z\d])([A-Z])/g, '$1_$2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2'));
}

/**
 * camelCase or dotted l10n key → its id anchor: the shortest end of the key no other key of the
 * app's tables ends with (`home.forgotPassword` → `forgot_password`; `dialogs.addFile.title`, when
 * other keys end in `title` too, → `add_file_title`). `ends` counts how many keys end with each.
 */
function keyAnchor(key: string, ends: ReadonlyMap<string, number>): string {
  const segments = key.split('.');
  let n = 1;
  while (n < segments.length && (ends.get(segments.slice(-n).join('.')) ?? 0) > 1) n++;
  const end = segments.slice(-n).join('_');
  return slug(end.replace(/([a-z\d])([A-Z])/g, '$1_$2'));
}

/** How many keys end with each run of their last segments (`title`, `addFile.title`, …). */
function keyEnds(keys: Iterable<string>): Map<string, number> {
  const ends = new Map<string, number>();
  for (const key of keys) {
    const segments = key.split('.');
    for (let n = 1; n <= segments.length; n++) {
      const end = segments.slice(-n).join('.');
      ends.set(end, (ends.get(end) ?? 0) + 1);
    }
  }
  return ends;
}

// ── the engine ───────────────────────────────────────────────────────────────────────────────

interface Element {
  /** The dependency widget it was found in, when it came from package code. */
  component?: Invoke | undefined;
  kind: 'action' | 'field';
  role: string;
  rule: Rule;
  node: Invoke;
  screen: Screen;
  site: Site | undefined;
  slot: string | undefined;
  gates: { facts: CondFact[]; file: string; line: number }[];
  bindings: Bindings;
  /** The rule key its handler is read from: `handler`, or a gesture's (`long_press`). */
  handlerKey: string;
  /** When it isn't a tap. */
  gesture?: string | undefined;
}

/** Roles of gestures on a part of the screen: actions with element `area`. */
const AREA_ROLES = ['swipe', 'pull_to_refresh'] as const;

/** Rule keys of the gestures an action role can take besides a tap. */
const GESTURE_KEYS = ['long_press', 'double_tap', 'drag'] as const;

const STATE = 'flutter#State';

/** What a write to a field is: no profile rule says it, the helper reports it. */
const CHANGE_RULE: Rule = {
  kind: 'effects.change',
  module: 'engine',
  match: null,
  symbols: [],
  attrs: {},
};

/** A view a field's value selects. Not a profile rule: the helper built the branches. */
const VALUE_RULE: Rule = {
  kind: 'value.domain',
  module: 'engine',
  match: null,
  symbols: [],
  attrs: {},
};

/** Effects recorded on the action itself, not as edges. */
const OTHER_EFFECTS = ['close', 'open_url', 'share', 'pick_file', 'copy', 'change'] as const;
type OtherEffect = (typeof OTHER_EFFECTS)[number];
const isOther = (kind: string): kind is OtherEffect =>
  (OTHER_EFFECTS as readonly string[]).includes(kind);

interface Effect {
  rule: Rule;
  kind: 'navigate' | 'dialog' | 'sheet' | 'drawer' | 'message' | 'requires' | 'tab' | OtherEffect;
  /** For `open_url`: the link; for `change`: the field. */
  other?: string;
  /** For `change`: the value written. */
  written?: Ncm | undefined;
  /** For `change`: the fields of the app's objects it adds (`Milestone(title: …)`). */
  writes?: { field: string; value: Ncm }[];
  /** For `drawer`: which of the screen's drawers it opens. */
  side?: DrawerSide;
  /** For `requires`: the platform permission names asked for. */
  permissions?: string[];
  mode: string;
  target: Screen | null;
  message?: {
    type: string;
    text: string | null;
    title: string | null;
    anchor: string;
    /** Where the message itself is (`SnackBar(…)`), which can differ from the call that shows it. */
    at: { file: string; line: number };
  };
  when: CondFact[];
  /** Types the effect's state checks require (`state is LoginSuccess`), to narrow by emitted states. */
  stateTypes: string[];
  /** The raw tests around the effect call, and the conditions read with its target. */
  conds: Cond[];
  pathWhen: CondFact[];
  /** Layers a map query before it asked about (the effect acts for those features). */
  queried?: string[];
  /** Found in a dependency's code: the symbols from the app's call to the effect. */
  chain?: string[];
  site: { file: string; line: number };
  confidence: Confidence;
  /** Constants written to app fields before this effect, in this handler. */
  bound?: ReadonlyMap<string, Ncm> | undefined;
  /** What started it, when not a tap or the screen opening. */
  via?: Via;
}

/** Where a handler's trace is: its bindings, the conditions so far, what it has touched. */
interface Trace {
  b: Bindings;
  when: CondFact[];
  stateTypes: string[];
  inCatch: boolean;
  seen: Set<string>;
  out: Effect[];
  depth: number;
  /** Store class → the states the tap made it emit (null: not known, so no narrowing). */
  touched: Map<string, Set<string> | null>;
  /** Tracing a store listener: its checks are state conditions. */
  listener: boolean;
  /** The raw tests around the current call, bound (for map handlers, which filter some out). */
  conds?: Cond[];
  /** Map queries seen so far (`featuresAtPoint(layerIds:)`), with the tests they ran under. */
  queries?: { layers: string[]; conds: string }[];
  /**
   * Constants written to app fields so far in this handler. Shared down the
   * calls that follow, so a write then a call sees the write. A later conditional write
   * drops the field: it may no longer hold.
   */
  bound: Map<string, Ncm>;
  /**
   * Inside a dependency's code: the app's call that entered it (where its results are
   * recorded) and the symbols followed since (`fancy_ui#FancyDialog.confirm`, …).
   */
  entry?: { file: string; line: number; chain: string[] };
  /** The tap being traced, where a gap with no place of its own is reported. */
  tap?: { file: string; line: number };
  /** The tap's action and screen, for a callback its screen class was handed. */
  action?: { id: string; screen: Screen };
  /**
   * Tracing what `main` starts: only the app's own code and the callbacks it hands
   * on; dependency start-up code and platform calls are not a user's doing, so not followed.
   */
  appOnly?: boolean;
  /**
   * Shared by one handler's trace: dependency calls it may still follow, where it ended, and
   * whether it validates a form (a submit).
   */
  limits?: {
    left: number;
    native?: string;
    spent?: string;
    submit?: boolean;
    /**
     * Where the trail was lost: a function value called (`widget.onRelease(id)`,
     * `runtime_value`), else the first call no rule describes and Helpwright can't read (`not_found`).
     */
    lost?: { reason: 'runtime_value' | 'not_found'; symbol: string; file: string; line: number };
    /**
     * The unknown function called by one of several functions handed to a method with no body,
     * which did nothing else: missing even when the others' effects were found.
     */
    silent?: { reason: 'runtime_value' | 'not_found'; symbol: string; file: string; line: number };
  };
}

/** Something put on a map: a value (`Marker(…)`) or a call on the handle. */
interface MapFeature {
  rule: Rule;
  site: { file: string; line: number };
  /** The layer or marker id, when constant. */
  id?: string;
  label?: Ncm;
  icon?: string;
  /** Its own tap handler (`Marker(onTap:)`). */
  handler?: Ncm;
  interactive: boolean;
  /** What it was created through (`manager` in `manager.create(…)`), for annotation handlers. */
  receiver?: string;
}

/** A tap handler registered on a map's handle. */
interface MapHandler {
  closure: Ncm;
  layers?: string[];
  layerParam?: number;
  gesture: 'tap' | 'long_press';
  receiver?: string;
  /** The tests it is registered under: its effects happen only then. */
  conds: Cond[];
}

interface MapCode {
  features: MapFeature[];
  handlers: MapHandler[];
  sites: Set<string>;
}

/** A callback that runs when a store changes, on the screen that registers it. */
interface Listener {
  screen: Screen;
  store: string;
  closure: Ncm;
  bindings: Bindings;
}

class Engine {
  readonly q: CodeQuery;
  readonly budget: number;
  readonly book: Rulebook;
  readonly pkg: string;
  readonly config: HelpwrightConfig | null;
  readonly types: Types;
  readonly text: TextEnv;
  private readonly decls = new Map<string, Declaration>();
  private readonly byFile = new Map<string, Declaration[]>();
  /**
   * Declarations the walk entered, and the screen keys it entered them from. A symbol
   * with no key was read on the way in from `main` (the entry function, the app widget) before a
   * screen existed.
   */
  private readonly reachedOn = new Map<string, Set<string>>();
  /** A handler closure (its handle, or the method it tears off) → the action that calls it. */
  private readonly actions = new Map<string, { id: string; screen: Screen }>();
  /** An action's handler closures, for the functions it reaches. */
  private readonly handlerNodes = new Map<string, Ncm[]>();
  /** Inventory lines the linker attached to a screen. */
  private readonly linked: { file: string; line: number; symbol: string; keys: string[] }[] = [];
  private readonly supertypes = new Map<string, readonly string[]>();
  private readonly screens = new Map<string, Screen>();
  private readonly routes = new Map<string, string>(); // route path → screen key
  private readonly names = new Map<string, string>(); // route name → path
  private readonly used = new Map<string, StringFact>();
  private readonly table: Map<string, StringFact>;
  private readonly readFolder: ExtractInput['readFolder'];
  /** Translation folders found in code, in the order found. */
  readonly folders: string[] = [];
  readonly nodes = new Map<string, NodeFact>();
  edges: EdgeFact[] = [];
  readonly gaps: Gap[] = [];
  /** Callbacks a screen class calls, waiting for every place that opens it. */
  private handedIn: HandedIn[] = [];
  private readonly elements: Element[] = [];
  /** Dependency packages whose code was read: no profile module covers them. */
  private readonly readPackages = new Set<string>();
  /** Generated files: analyzed, never inventoried. */
  private readonly generated: ReadonlySet<string>;
  /** How many translation keys end with each run of segments, for key anchors (by table size). */
  private ends: { size: number; map: Map<string, number> } | undefined;
  private get keyEnds(): ReadonlyMap<string, number> {
    if (this.ends?.size !== this.table.size) {
      const keys = [...this.table.values()].flatMap((s) => (s.key === null ? [] : [s.key]));
      this.ends = { size: this.table.size, map: keyEnds(keys) };
    }
    return this.ends.map;
  }
  /** Actions whose handler validates a form, with their screen. */
  private readonly submitted: { action: string; screen: string }[] = [];

  constructor(input: ExtractInput) {
    const q = input.query;
    this.q = {
      files: () => q.files(),
      declarations: (file) => q.declarations(file),
      resolve: (symbol) => q.resolve(symbol),
      uiTree: async (decl) => {
        const tree = await q.uiTree(decl);
        return tree && this.enumGetters(tree);
      },
      constValue: async (decl) => this.enumGetters(await q.constValue(decl)),
      calls: (handle) => q.calls(handle),
      strings: (decl) => q.strings(decl),
      get unread() {
        return q.unread;
      },
    };
    this.budget = input.budget ?? 5000;
    this.generated = new Set(input.generated ?? []);
    this.book = input.book;
    this.pkg = input.appPackage;
    this.config = input.config;
    this.table = new Map(input.strings.map((s) => [s.id, s]));
    this.readFolder = input.readFolder;
    for (const s of input.strings) this.used.set(s.id, s);
    this.types = { supertypes: (s) => this.supertypes.get(s) ?? [] };
    const arbAccessors = input.book.rules.some(
      (r) => r.kind === 'strings' && r.attrs.accessors_of === 'arb',
    );
    this.text = {
      book: this.book,
      types: this.types,
      defaultLocale: input.defaultLocale,
      table: this.table,
      symbolAt: (file, line) => this.symbolAt(file, line),
      use: (fact) => {
        const seen = this.used.get(fact.id);
        if (seen === undefined || before(fact.source, seen.source)) this.used.set(fact.id, fact);
      },
      missing: (key, at) =>
        this.gaps.push({ kind: 'unresolved_string', file: at.file, line: at.line, detail: key }),
      getters: this.getters,
      methods: this.methods,
      wrappers: this.wrappers,
      accessorKey: (symbol) => {
        const cut = symbol.lastIndexOf('.');
        const member = symbol.slice(cut + 1);
        const below = this.translationPaths.get(symbol.slice(0, cut));
        const key =
          below !== undefined
            ? below === ''
              ? member
              : `${below}.${member}`
            : arbAccessors && this.isL10nClass(symbol)
              ? member
              : undefined;
        return key !== undefined && this.table.has(stringKeyId(key)) ? key : undefined;
      },
    };
  }

  /**
   * Classes below a translations class (a profile's `accessors_of: <supertype>`, slang's
   * `BaseTranslations`), by symbol: the key path their members continue (`''` for the class
   * itself, `home` for the class its `home` member holds). Found from the app's own code: the
   * class with that supertype that extends no other such class (the base locale's), then the
   * class each of its fields and getters creates, and so on down. Names play no part, so a
   * renamed class (`class_name: AppTexts`) or member is found the same way.
   */
  private readonly translationPaths = new Map<string, string>();

  async translationClasses(): Promise<void> {
    const supers = this.book.rules
      .filter((r) => r.kind === 'strings' && typeof r.attrs.accessors_of === 'string')
      .map((r) => r.attrs.accessors_of as string)
      .filter((s) => s.includes('#'));
    if (supers.length === 0) return;
    const classes = [...this.decls.values()].filter(
      (d) =>
        d.kind === 'class' && this.isApp(d.symbol) && supers.some((s) => d.supertypes.includes(s)),
    );
    const named = new Set(classes.map((d) => d.symbol));
    const queue = classes
      .filter((d) => !d.supertypes.some((t) => named.has(t)))
      .map((d) => d.symbol)
      .sort();
    const members = new Map<string, Declaration[]>();
    for (const d of this.decls.values()) {
      if (d.kind !== 'field' && d.kind !== 'getter') continue;
      const owner = d.symbol.slice(0, d.symbol.lastIndexOf('.'));
      const list = members.get(owner);
      if (list) list.push(d);
      else members.set(owner, [d]);
    }
    for (const root of queue) this.translationPaths.set(root, '');
    while (queue.length > 0) {
      const cls = queue.shift() as string;
      const path = this.translationPaths.get(cls) ?? '';
      const list = (members.get(cls) ?? []).sort((a, b) => (a.symbol < b.symbol ? -1 : 1));
      for (const d of list) {
        const raw = await this.q.constValue(d.decl);
        const v = raw.t === 'const' ? raw.value : raw;
        if (v.t !== 'invoke') continue;
        const created =
          this.decls.get(v.symbol)?.kind === 'class' ? v.symbol : ownerSymbol(v.symbol);
        const target = this.decls.get(created);
        if (target?.kind !== 'class' || !this.isApp(created) || this.translationPaths.has(created))
          continue;
        const member = nameOf(d.symbol);
        this.translationPaths.set(created, path === '' ? member : `${path}.${member}`);
        queue.push(created);
      }
    }
  }

  /** Constant text the app's getters return (`AppStrings.of(context).login` → `'Login'`). */
  private readonly getters = new Map<string, Ncm>();
  private readonly gettersRead = new Set<string>();
  /** The app's methods returning a text built from their parameters (`greet(name)`), by handle. */
  private readonly methods = new Map<string, TextMethod>();

  /**
   * Reads the value of an app getter a text may be, or the text an app method returns, so texts
   * read it synchronously; then the getters and methods that value reads in turn (a linked
   * text, `'${_root.home.title} is empty'`).
   */
  private async readGetter(node: Ncm | undefined, depth = 0): Promise<void> {
    if (node === undefined || depth > 4) return;
    if (node.t === 'invoke') return this.readMethod(node, depth);
    if (node.t !== 'expr' || !node.decl || !node.symbol || node.param) return;
    if (!this.isApp(node.symbol) || this.gettersRead.has(node.decl)) return;
    this.gettersRead.add(node.decl);
    if (keyOf(this.text, node) !== undefined) return;
    const v = await this.q.constValue(node.decl);
    const text = v.t === 'const' ? v.value : v;
    if ((text.t === 'literal' && typeof text.value === 'string') || text.t === 'template') {
      this.getters.set(node.decl, v);
      if (text.t === 'template') for (const p of text.parts) await this.readGetter(p, depth + 1);
    }
  }

  /**
   * An app method (or function) whose body returns a text built only from literals, its own
   * parameters and the app's text getters, or a plural of such texts (`Intl.plural(n, one: …,
   * other: …)`): a call of it shows that text, with its arguments in place (`Labels.welcome(user)`
   * → `Welcome back, {name}`). Generated translation methods (`t.home.greeting(name: …)`) are the
   * same shape. Anything else it returns (a field, a computed value) leaves the call a runtime value.
   */
  private async readMethod(node: Invoke, depth: number): Promise<void> {
    if (!node.decl || !this.isApp(node.symbol) || this.gettersRead.has(node.decl)) return;
    const d = this.decls.get(node.symbol);
    if (d?.kind !== 'method' && d?.kind !== 'function') return;
    this.gettersRead.add(node.decl);
    if (keyOf(this.text, node) !== undefined) return;
    const body = await this.q.uiTree(node.decl);
    const textual = (n: Ncm): boolean =>
      (n.t === 'literal' && typeof n.value === 'string') ||
      (n.t === 'template' && n.parts.some((p) => p.t === 'literal'));
    const plural =
      body?.t === 'invoke' && body.args['other'] !== undefined && textual(body.args['other']);
    if (!body || (!textual(body) && !plural)) return;
    this.methods.set(node.decl, { body, params: d.params ?? [] });
    const parts =
      body.t === 'template' ? body.parts : body.t === 'invoke' ? Object.values(body.args) : [];
    for (const p of parts) {
      if (p.t === 'template') for (const q of p.parts) await this.readGetter(q, depth + 1);
      else await this.readGetter(p, depth + 1);
    }
  }

  /** Trees with their enum getter reads replaced, by the tree the helper gave. */
  private readonly withCases = new WeakMap<object, Ncm>();
  /** The bodies of the app's enum getters that switch on `this`, by declaration (null: not one). */
  private readonly caseBodies = new Map<string, Ncm | null>();

  /**
   * [tree] with every read of a getter the app declares on its own enum whose body switches on
   * `this` (`Topic.billing.heading`, `section.widget`) replaced by that body on its receiver
   *: the case's value when the receiver is a known constant, else one branch per case
   * under `receiver == case`. Other reads are left as they are.
   */
  private async enumGetters(tree: Ncm, depth = 0): Promise<Ncm> {
    const done = this.withCases.get(tree);
    if (done) return done;
    const reads = new Map<object, Ncm>();
    for (const read of receiverReads(tree)) {
      const body = read.decl ? await this.caseBody(read.decl, depth) : null;
      if (!body || !read.receiver) continue;
      const named = renameThis(body, sourceOf({ op: 'test', value: read.receiver }));
      const bound = bind(named, { fields: new Map(), params: new Map(), self: read.receiver });
      const only = constIdentity(read.receiver) && this.settled(expandAll(bound));
      reads.set(
        read,
        only && only.length === 1 && only[0]?.when.length === 0 ? only[0].node : bound,
      );
    }
    const out = reads.size ? (replaceNodes(tree, reads) as Ncm) : tree;
    this.withCases.set(tree, out);
    return out;
  }

  private async caseBody(decl: string, depth: number): Promise<Ncm | null> {
    const known = this.caseBodies.get(decl);
    if (known !== undefined || depth > 4) return known ?? null;
    this.caseBodies.set(decl, null); // a getter reading itself
    const raw = await this.q.uiTree(decl);
    const body =
      raw?.t === 'conditional' && condReadsThis(raw.cond)
        ? await this.enumGetters(raw, depth + 1)
        : null;
    this.caseBodies.set(decl, body);
    return body;
  }

  private isL10nClass(symbol: string): boolean {
    const cls = symbol.slice(0, symbol.lastIndexOf('.'));
    return cls.startsWith(`${this.pkg}#`) && /Localizations$/.test(cls);
  }

  // ── index ──────────────────────────────────────────────────────────────────────────────────

  /** The app's own translation calls: function symbol → the path of its key. */
  private readonly wrappers = new Map<string, string>();

  /**
   * The app's functions and extension members whose result is a translation call on their
   * parameter or receiver (`String get t => tr()`, `String translate(String k) => tr(k)`): a call
   * of one is a translation keyed by that argument. Only when the app has a strings rule.
   */
  async findWrappers(): Promise<void> {
    if (!this.book.rules.some((r) => r.kind === 'strings' && r.attrs.key !== undefined)) return;
    for (const d of [...this.decls.values()].sort((a, b) => (a.symbol < b.symbol ? -1 : 1))) {
      if (!['function', 'method', 'getter'].includes(d.kind) || !this.isApp(d.symbol)) continue;
      const owner = d.symbol.slice(0, d.symbol.lastIndexOf('.'));
      const inExtension = d.symbol.includes('.') && this.decls.get(owner)?.kind === 'extension';
      if (!inExtension && (d.kind !== 'function' || !d.params)) continue;
      const result =
        d.kind === 'getter' ? await this.q.constValue(d.decl) : await this.q.uiTree(d.decl);
      if (result?.t !== 'invoke') continue;
      for (const rule of matchRules(this.book, result, this.types, 'strings')) {
        const key = readFirst(result, pathsOf(rule, 'key'), this.text)[0]?.node;
        // Inside an extension, `tr()` with no receiver is called on `this`.
        const onThis =
          inExtension &&
          ((key?.t === 'expr' && key.source === 'this') ||
            (key === undefined && !result.receiver && pathsOf(rule, 'key').includes('receiver')));
        const p =
          key?.t === 'expr' && key.param !== undefined
            ? d.params?.find((x) => x.name === key.param)
            : undefined;
        const path = p ? `arg.${p.index ?? p.name}` : onThis ? 'receiver' : undefined;
        if (path) this.wrappers.set(d.symbol, path);
        break;
      }
    }
  }

  async index(): Promise<void> {
    for (const file of await this.q.files()) {
      const list = await this.q.declarations(file);
      this.byFile.set(file, list);
      for (const d of list) {
        if (!this.decls.has(d.symbol)) this.decls.set(d.symbol, d);
        if (d.supertypes.length) this.supertypes.set(d.symbol, d.supertypes);
      }
    }
  }

  /** `HomeScreen.build`: the innermost declaration around a line, without its package. */
  symbolAt(file: string, line: number): string | undefined {
    let found: Declaration | undefined;
    for (const d of this.byFile.get(file) ?? []) {
      if (d.span.line <= line && (found === undefined || d.span.line >= found.span.line)) found = d;
    }
    return found && shortSymbol(found.symbol);
  }

  private readonly widgetTypes = new Map<string, Promise<boolean>>();

  /** A type that is a widget (`Widget`, `Animate`, `Padding`), from its declaration's supertypes. */
  private isWidgetType(type: string): Promise<boolean> {
    let known = this.widgetTypes.get(type);
    if (known === undefined) {
      known =
        type === WIDGET || type.startsWith('dart:')
          ? Promise.resolve(type === WIDGET)
          : (async () => {
              const d = this.decls.get(type) ?? (await this.q.resolve(type));
              return d?.supertypes.includes(WIDGET) ?? false;
            })();
      this.widgetTypes.set(type, known);
    }
    return known;
  }

  /**
   * The app's `main`: the one in `lib/main.dart` when several files declare one (`main_dev.dart`
   * handing over to it, flavors), else the first by file.
   */
  private entryMain(): Declaration | undefined {
    const mains = this.mains();
    return mains.find((d) => d.span.file === 'lib/main.dart') ?? mains[0];
  }

  /** Every top-level `main` of the app, by file. */
  private mains(): Declaration[] {
    return [...this.decls.values()]
      .filter((d) => d.kind === 'function' && nameOf(d.symbol) === 'main' && this.isApp(d.symbol))
      .sort((a, b) => (a.span.file < b.span.file ? -1 : a.span.file > b.span.file ? 1 : 0));
  }

  isApp(symbol: string): boolean {
    return symbolPackage(symbol) === this.pkg;
  }

  /** The class also declares a named constructor (`AuthDialog.signIn`). */
  private namedConstructor(classSymbol: string): boolean {
    const prefix = `${classSymbol}.`;
    for (const d of this.decls.values()) {
      if (d.kind === 'constructor' && d.symbol.startsWith(prefix)) return true;
    }
    return false;
  }

  /** A call written in a named constructor, which `calls` of the class also returns. */
  private inNamedConstructor(span: { file: string; line: number }): boolean {
    const at = this.symbolAt(span.file, span.line);
    const member = at ? this.decls.get(appSymbol(this.pkg, at)) : undefined;
    return member?.kind === 'constructor';
  }

  /** A symbol of a dependency package the engine may read: not the app, the SDK or a covered package. */
  isDependency(symbol: string): boolean {
    const pkg = symbolPackage(symbol);
    return (
      pkg !== this.pkg &&
      !pkg.startsWith('dart:') &&
      !this.book.sdk.has(pkg) &&
      !this.book.covered.has(pkg)
    );
  }

  async declaration(symbol: string): Promise<Declaration | null> {
    return (
      this.decls.get(symbol) ??
      (this.isApp(symbol) || this.isDependency(symbol) ? await this.q.resolve(symbol) : null)
    );
  }

  private site(span: { file: string; line: number }, inferred = true): Site {
    return { file: span.file, line: span.line, inferred };
  }

  // ── routes and entry ───────────────────────────────────────────────────────────────────────

  async routesAndEntry(): Promise<void> {
    const main = this.entryMain();
    // The walk starts at one `main`; every file's `main` is a way to start the app (flavors), so
    // each is reached even though its body is not a screen.
    for (const m of this.mains()) this.noteSymbol(this.shortName(m.symbol));
    if (main) {
      await this.entryCalls(main.decl, new Set([main.decl]));
    }
    // Route declarations outside the app widget's tree (auto_route's annotated pages).
    for (const d of this.decls.values()) {
      if (d.kind === 'class' && d.annotations?.length) {
        const rules = this.book.rules.filter(
          (r) =>
            r.kind === 'screens.routes' &&
            r.match === 'annotation' &&
            r.symbols.some((s) => d.annotations?.includes(s)),
        );
        if (rules.length) await this.screenOf(d.symbol, d);
      }
    }
  }

  /**
   * What `main()` starts: the arguments of its calls (`runApp(App())`), and the calls of the app
   * functions it hands over to (`bootstrap()`, another entry file's `main()`), so the app widget
   * is found wherever `runApp` is. Breadth first, so `main`'s own calls are all followed before
   * the budget goes to what one of them calls.
   */
  private async entryCalls(decl: string, seen: Set<string>): Promise<void> {
    const queue = [decl];
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
      for (const { call } of await this.q.calls(next)) {
        for (const arg of Object.values(call.args))
          await this.appWidget(arg, NO_BINDINGS, new Set());
        // A function or method, followed by handle: every entry file's `main` has one symbol.
        if (!this.isApp(call.symbol) || !call.decl || seen.has(call.decl) || seen.size > 16)
          continue;
        const followed = await this.declaration(call.symbol);
        if (!followed || (followed.kind !== 'function' && followed.kind !== 'method')) continue;
        this.noteSymbol(this.shortName(followed.symbol));
        seen.add(call.decl);
        queue.push(call.decl);
      }
    }
  }

  /** Walks the app widget's tree (the first thing `runApp` gets) for route rules. */
  private async appWidget(node: Ncm, b: Bindings, seen: Set<string>): Promise<void> {
    // The caller's values in place: a router the app widget hands its own wrapper.
    for (const value of expandAll(bind(node, b))) {
      const n = value.node.t === 'invoke' ? await this.asRoute(value.node) : value.node;
      if (n.t === 'closure') {
        for (const r of n.returns) await this.appWidget(r, b, seen);
        continue;
      }
      // A global the app builds its router in (`routerConfig: router`).
      if (n.t === 'expr' && n.symbol && this.isApp(n.symbol) && !seen.has(n.symbol)) {
        seen.add(n.symbol);
        this.noteSymbol(this.shortName(n.symbol));
        const v = await this.valueOf(n);
        // One set at run time (`late AppRouter _router`, a router delegate): what its class builds.
        const type = v.t === 'expr' && v.type && this.isApp(v.type) ? v.type : undefined;
        const d = type && !seen.has(type) ? await this.declaration(type) : null;
        const tree = d?.kind === 'class' ? await this.q.uiTree(d.decl) : null;
        if (type && tree) {
          seen.add(type);
          this.noteSymbol(this.shortName(type));
          await this.appWidget(tree, NO_BINDINGS, seen);
        } else await this.appWidget(v, b, seen);
        continue;
      }
      if (n.t !== 'invoke') continue;
      for (const rule of matchRules(this.book, n, this.types, 'strings')) {
        const loader = readFirst(n, pathsOf(rule, 'loader'), this.text)[0]?.node;
        if (loader && (await this.loaderStrings(loader, String(rule.attrs.table ?? '')))) continue;
        const folder = readFirst(n, pathsOf(rule, 'folder'), this.text)[0]?.node;
        const path = folder && constText(await this.valueOf(folder));
        if (path !== undefined && !this.folders.includes(path)) {
          this.folders.push(path);
          for (const fact of this.readFolder?.(path, String(rule.attrs.table ?? '')) ?? []) {
            if (!this.table.has(fact.id)) {
              this.table.set(fact.id, fact);
              this.used.set(fact.id, fact);
            }
          }
        }
      }
      const routeRules = matchRules(this.book, n, this.types, 'screens.routes');
      if (routeRules.length) {
        await this.routeTree(n, routeRules, '', value.when, b);
        continue;
      }
      if (this.isApp(n.symbol) && n.decl && !seen.has(n.symbol)) {
        seen.add(n.symbol);
        this.noteSymbol(this.shortName(n.symbol));
        const tree = await this.q.uiTree(n.decl);
        const d = await this.declaration(n.symbol);
        // The caller's values pass on (`_shell(start)` in a widget given `start`).
        if (tree && d) {
          await this.appWidget(tree, bindArgs(bindInvoke(n, b), d, this.site(n.span)), seen);
          continue;
        }
        // An app class with no tree of its own (it inherits a package widget's `build`, as the
        // `TranslationProvider` slang generates does): its arguments, as for a package widget.
      }
      for (const arg of Object.values(n.args)) await this.appWidget(arg, b, seen);
    }
  }

  /**
   * Translations held by one of the app's classes as constant maps, locale → texts (the
   * `CodegenLoader` easy_localization generates): its field that maps locale names to maps of
   * texts becomes the table, nested keys joined with dots. False when the loader isn't such a class.
   */
  private async loaderStrings(loader: Ncm, table: string): Promise<boolean> {
    const v = loader.t === 'const' ? loader.value : loader;
    if (v.t !== 'invoke' || !this.isApp(v.symbol)) return false;
    const d = await this.declaration(v.symbol);
    const members = d
      ? (this.byFile.get(d.span.file) ?? (await this.q.declarations(d.span.file)))
      : [];
    const entries = new Map<string, Map<string, Translation>>();
    const isMap = (n: Ncm) => (n.t === 'const' ? n.value : n).t === 'map';
    for (const m of members) {
      if (m.kind !== 'field' || !m.symbol.startsWith(`${v.symbol}.`)) continue;
      const value = await this.valueOf(await this.q.constValue(m.decl));
      // Locale names → maps of texts; another entry (`"package": …`) is not a translation.
      if (value.t !== 'map' || !value.entries.length || !value.entries.every((e) => isMap(e.value)))
        continue;
      const locales = value.entries
        .map((e) => ({ locale: constText(e.key), texts: e.value }))
        .filter((l) => l.locale !== undefined && Locale.safeParse(l.locale).success);
      for (const { locale, texts } of locales) {
        const walk = (node: Ncm, prefix: string) => {
          const map = node.t === 'const' ? node.value : node;
          if (map.t !== 'map') return;
          for (const e of map.entries) {
            const key = constText(e.key);
            if (key === undefined) continue;
            const inner = e.value.t === 'const' ? e.value.value : e.value;
            if (inner.t === 'map') {
              walk(inner, `${prefix}${key}.`);
              continue;
            }
            const text = constText(inner);
            if (text === undefined) continue;
            let byLocale = entries.get(prefix + key);
            if (!byLocale) entries.set(prefix + key, (byLocale = new Map<string, Translation>()));
            byLocale.set(locale ?? '', { text, file: e.span.file, line: e.span.line });
          }
        };
        walk(texts, '');
      }
    }
    if (entries.size === 0) return false;
    const template = templateLocale(
      [...new Set([...entries.values()].flatMap((m) => [...m.keys()]))],
      this.text.defaultLocale,
    );
    const extractor = `resources:${table || 'loader'}`;
    for (const fact of tableStrings({ extractor, template, entries })) {
      if (!this.table.has(fact.id)) {
        this.table.set(fact.id, fact);
        this.used.set(fact.id, fact);
      }
    }
    return true;
  }

  private async valueOf(n: Ncm): Promise<Ncm> {
    // A global (`routerConfig: router`): its value.
    if (n.t === 'expr' && n.decl && n.symbol && this.isApp(n.symbol)) {
      const v = await this.q.constValue(n.decl);
      return v.t === 'const' ? v.value : v;
    }
    if (n.t === 'const') return n.value;
    return n;
  }

  /**
   * Reads one route declaration and its children. Returns the screens a tab branch starts on:
   * this route's own target, or for a route without one (a branch), its children's targets.
   */
  private async routeTree(
    node: Invoke,
    rules: Rule[],
    prefix: string,
    when: When[],
    b: Bindings,
  ): Promise<Screen[]> {
    const rule = rules[0];
    if (!rule) return [];
    this.routeSeen.add(`${node.span.file}:${node.span.line}`);
    const read = (key: string) => readFirst(node, pathsOf(rule, key), this.text);
    const pathValue = read('path')[0]?.node;
    // A constant, or a field no app code changes (`static String home = '/home'`).
    const own = pathValue && (constText(pathValue) ?? constText(await this.valueOf(pathValue)));
    const path =
      own === undefined
        ? prefix
        : own.startsWith('/')
          ? own
          : `${prefix.replace(/\/$/, '')}/${own}`;
    const targets: Screen[] = [];
    for (const v of read('target')) {
      const screen = await this.targetScreen(v.node);
      if (!screen) continue;
      this.markRouteTarget(v.node);
      targets.push(screen);
      if (own !== undefined) {
        screen.routes.add(path);
        this.routes.set(path, screen.key);
        const at = pathValue?.t === 'literal' && pathValue.span ? pathValue.span : node.span;
        if (!this.routeSites.has(path)) this.routeSites.set(path, at);
        const name = read('name')[0]?.node;
        const text = name && constText(name);
        if (text !== undefined) this.names.set(text, path);
      }
    }
    // An entry with a path whose page Helpwright couldn't read (an unknown route class or builder):
    // the app's widgets it creates are pages Helpwright found but couldn't place.
    // A route entry (one with a path or name of its own), not an app-level table (MaterialApp).
    const entry = pathsOf(rule, 'path').length > 0 || pathsOf(rule, 'name').length > 0;
    if (targets.length === 0 && entry && pathsOf(rule, 'target').length) {
      // Its child routes are read on their own.
      const nested = new Set(
        [...pathsOf(rule, 'children'), ...pathsOf(rule, 'branches')].map((p) => p.slice(4)),
      );
      const own = Object.entries(node.args).filter(([name]) => !nested.has(name));
      const classes = [...new Set(own.flatMap(([, a]) => this.widgetsMade(a)))].sort();
      if (classes.length) this.unreadRoutes.push({ classes, at: node.span });
    }
    // Where a redirect or guard sends the user, from the screen it guards; a router-wide one
    // (no path, no screen of its own) from the screens the app starts on.
    const guarded = own === undefined && targets.length === 0 ? null : targets;
    for (const r of read('redirect'))
      this.redirects.push({ rule, from: guarded, value: r.node, b, guard: false, at: node.span });
    for (const g of read('guarded_by'))
      this.redirects.push({ rule, from: guarded, value: g.node, b, guard: true, at: node.span });
    // A guard (`redirect: (c, s) => signedIn ? null : '/login'`): the screen is shown only
    // under the conditions where it lets the user stay (returns null).
    for (const r of read('redirect')) {
      if (r.node.t !== 'closure') continue;
      for (const ret of r.node.returns) {
        for (const { node: leaf, when: stay } of expandAll(ret)) {
          if (leaf.t !== 'literal' || leaf.value !== null) continue;
          for (const screen of targets) {
            for (const w of stay) {
              screen.gates.push(...conditionsOf(this.book, w.cond, w.holds, w.source));
              screen.gateSite ??= w.span;
            }
          }
        }
      }
    }
    // MaterialApp(routes: {'/x': (c) => X()}): each entry is a route.
    for (const t of read('table')) {
      const table = await this.valueOf(t.node);
      if (table.t !== 'map') continue;
      for (const entry of table.entries) {
        const key = constText(entry.key);
        if (key === undefined) continue;
        for (const v of readFirst(entry.value, pathsOf(rule, 'target'), this.text)) {
          const screen = await this.targetScreen(v.node);
          if (!screen) continue;
          this.markRouteTarget(v.node);
          screen.routes.add(key);
          this.routes.set(key, screen.key);
          if (!this.routeSites.has(key)) this.routeSites.set(key, entry.span);
        }
      }
    }
    // The start page, also one handed in (`home: start`) or chosen by an app function
    // (`GardenApp(start: await _firstPage())`): every page it can be, under its conditions.
    // A Navigator's pages (`pages: [if (ready) HomePage.page()]`) are each a start, under its own
    // tests. A start that is no page but a frame around a Navigator of the app's own (`home:
    // Guard(child: Navigator(onGenerateRoute: …))`) starts on that Navigator's pages instead.
    for (const h of read('home')) {
      for (const v of await this.startValues(bind(h.node, b), h.when)) {
        const at = [...when, ...v.when];
        if (await this.nestedStart(v.node, b, at)) continue;
        const screen = await this.targetScreen(v.node);
        if (screen) this.markEntry(screen, at);
      }
    }
    for (const p of read('pages')) await this.pageStack(rule, p, when, b);
    for (const i of read('initial')) {
      const v = await this.valueOf(i.node);
      // A route marked as the first one (`AutoRoute(initial: true)`), or a start path. A
      // marked route without a path of its own starts on its target.
      if (v.t === 'literal' && v.value === true && own === undefined) {
        for (const screen of targets) this.markEntry(screen, [...when, ...i.when]);
        continue;
      }
      const initial = v.t === 'literal' && v.value === true ? path : constText(v);
      if (initial !== undefined) this.initialRoutes.push(initial);
    }
    // A shell wraps its child routes and is not a screen (`ShellRoute`, `StatefulShellRoute`).
    const shells: Invoke[] = [];
    for (const v of read('shell')) {
      for (const { node: n } of expandAll(v.node)) {
        if (n.t === 'invoke' && this.isApp(n.symbol)) {
          this.shells.add(n.symbol);
          shells.push(n);
        }
      }
    }
    const children: Screen[] = [];
    for (const c of read('children')) {
      for (const item of await this.items(c.node)) {
        const childRules =
          item.t === 'invoke' ? matchRules(this.book, item, this.types, 'screens.routes') : [];
        if (item.t === 'invoke' && childRules.length)
          children.push(...(await this.routeTree(item, childRules, path, when, b)));
      }
    }
    // Tab branches, in tab order: each one's first screen is a tab, reached via its section.
    const branches: { node: Invoke; roots: Screen[] }[] = [];
    for (const c of read('branches')) {
      for (const item of await this.items(c.node)) {
        const childRules =
          item.t === 'invoke' ? matchRules(this.book, item, this.types, 'screens.routes') : [];
        if (item.t === 'invoke' && childRules.length) {
          branches.push({
            node: item,
            roots: await this.routeTree(item, childRules, path, when, b),
          });
        }
      }
    }
    if (branches.length) await this.tabShell(shells, branches);
    return targets.length ? targets : children;
  }

  /**
   * A page stack built from state (`Navigator(pages: [if (manager.showStats) StatsPage.page()])`):
   * each page is shown while its own test holds. One whose test is false with every field it
   * reads at its starting value (`bool _stats = false`) is not where the app starts; the others
   * are starts under their tests. A tap that writes a value making the test hold opens the page
   * (`via: listener`), recorded when the tap's writes are traced.
   */
  private async pageStack(rule: Rule, p: PathValue, when: When[], b: Bindings): Promise<void> {
    const list = await this.valueOf(bind(p.node, b));
    for (const item of list.t === 'list' ? list.items : [list]) {
      for (const iv of expandAll(item, p.when)) {
        for (const v of await this.startValues(iv.node, iv.when)) {
          const screen = await this.targetScreen(v.node);
          if (!screen) continue;
          // The page's own tests: those between the list and the page.
          const own = v.when.slice(p.when.length);
          const at = [...when, ...v.when];
          // False at the start: a start only when no tap opens it (start-up code may set the
          // field before the first frame: `_ready = true` once loaded).
          if ((await this.testsAtStart(own)) !== false) this.markEntry(screen, at);
          else this.laterStarts.push({ screen, at });
          const [test, ...more] = own;
          if (!test || more.length) continue;
          for (const t of await this.writesShowing(test.cond, test.holds))
            this.stackPages.push({ ...t, page: screen, rule });
        }
      }
    }
  }

  /** Stack pages whose test is false before any code runs: starts unless a tap opens them. */
  private readonly laterStarts: { screen: Screen; at: When[] }[] = [];

  /** Runs once the navigate edges exist (the screens are written: their nodes are updated). */
  stackStarts(): void {
    const opened = new Set(
      this.edges.filter((e) => e.type === 'navigates_to' && e.from !== e.to).map((e) => e.to),
    );
    for (const { screen, at } of this.laterStarts) {
      if (opened.has(screen.id)) continue;
      this.markEntry(screen, at);
      const node = this.nodes.get(screen.id);
      if (node?.kind === 'screen') node.entry = true;
    }
  }

  /** Pages of a stack built from state, each with a field write that shows it. */
  private readonly stackPages: {
    page: Screen;
    rule: Rule;
    field: string;
    value: Ncm;
    /** True: a write of `value` shows it. False: a write of anything else does. */
    equal: boolean;
  }[] = [];

  /**
   * The field a value reads, directly or through the app's getter that returns it
   * (`manager.showStats` → `Manager._stats`).
   */
  private async fieldRead(n: Ncm): Promise<string | undefined> {
    if (n.t !== 'expr' || !n.symbol) return undefined;
    const d = this.decls.get(n.symbol);
    if (d?.kind === 'field' || d?.kind === 'variable') {
      this.noteSymbol(this.shortName(d.symbol));
      return d.symbol;
    }
    if (d?.kind !== 'getter') return undefined;
    const r = await this.q.uiTree(d.decl);
    const read = r?.t === 'expr' && r.symbol ? this.decls.get(r.symbol) : undefined;
    if (read?.kind !== 'field' && read?.kind !== 'variable') return undefined;
    this.noteSymbol(this.shortName(d.symbol));
    this.noteSymbol(this.shortName(read.symbol));
    return read.symbol;
  }

  /** A value before any code sets a field: a literal, or a field's starting value. */
  private async startValue(n: Ncm): Promise<Ncm | undefined> {
    if (n.t === 'literal') return n;
    const field = await this.fieldRead(n);
    return field ? this.decls.get(field)?.initial : undefined;
  }

  /** Whether a test holds before any code sets the fields it reads; undefined when unknown. */
  private async testAtStart(c: Cond): Promise<boolean | undefined> {
    switch (c.op) {
      case 'not': {
        const k = await this.testAtStart(c.arg);
        return k === undefined ? undefined : !k;
      }
      case 'and':
      case 'or': {
        const all = await Promise.all(c.args.map((a) => this.testAtStart(a)));
        const stop = c.op === 'or';
        if (all.includes(stop)) return stop;
        return all.includes(undefined) ? undefined : !stop;
      }
      case 'test': {
        const v = await this.startValue(c.value);
        return v?.t === 'literal' && typeof v.value === 'boolean' ? v.value : undefined;
      }
      case 'eq':
      case 'ne': {
        const [l, r] = [await this.startValue(c.left), await this.startValue(c.right)];
        if (l?.t !== 'literal' || r?.t !== 'literal') return undefined;
        return (l.value === r.value) === (c.op === 'eq');
      }
      default:
        return undefined;
    }
  }

  private async testsAtStart(tests: When[]): Promise<boolean | undefined> {
    let unknown = false;
    for (const w of tests) {
      const k = await this.testAtStart(w.cond);
      if (k === undefined) unknown = true;
      else if (k !== w.holds) return false;
    }
    return unknown ? undefined : true;
  }

  /**
   * The field writes that make a test hold (on its [holds] side): `showStats` wants `true`,
   * `!showStats` `false`, `picked != null` anything but `null`; either side of an `or` will do.
   */
  private async writesShowing(
    c: Cond,
    holds: boolean,
  ): Promise<{ field: string; value: Ncm; equal: boolean }[]> {
    switch (c.op) {
      case 'not':
        return this.writesShowing(c.arg, !holds);
      case 'or':
      case 'and': {
        // An `or` holds when one side does; an `and` fails when one side does.
        if ((c.op === 'or') !== holds) return [];
        const out = [];
        for (const a of c.args) out.push(...(await this.writesShowing(a, holds)));
        return out;
      }
      case 'test': {
        const field = await this.fieldRead(c.value);
        return field ? [{ field, value: { t: 'literal', value: holds }, equal: true }] : [];
      }
      case 'eq':
      case 'ne': {
        const equal = (c.op === 'eq') === holds;
        for (const [f, v] of [
          [c.left, c.right],
          [c.right, c.left],
        ] as const) {
          const field = await this.fieldRead(f);
          if (field && constIdentity(v) !== undefined) return [{ field, value: v, equal }];
        }
        return [];
      }
      default:
        return [];
    }
  }

  /** The tap wrote [value] to [field]: the stack pages that write shows (via the router). */
  private openStackPages(
    field: string,
    value: Ncm,
    t: Trace,
    site: { file: string; line: number },
  ): void {
    const id = constIdentity(value);
    for (const s of this.stackPages) {
      if (s.field !== field || this.excluded(s.page)) continue;
      const same = id !== undefined && id === constIdentity(s.value);
      // Anything but the value: a known other constant, or a value Helpwright can't read (an object).
      const other = id === undefined ? value.t !== 'literal' : !same;
      if (s.equal ? !same : !other) continue;
      t.out.push({
        rule: s.rule,
        kind: 'navigate',
        mode: 'push',
        target: s.page,
        when: t.when,
        stateTypes: t.stateTypes,
        conds: t.conds ?? [],
        pathWhen: [],
        site: { file: site.file, line: site.line },
        confidence: 'traced',
        via: 'listener',
      });
    }
  }

  /**
   * Every page a start value can be, with the tests it is shown under: its results, each item of
   * a list of pages, and the page a route object names (`PageRouteBuilder(pageBuilder: (…) =>
   * seen ? NotesPage() : IntroPage())` is both pages).
   */
  private async startValues(node: Ncm, when: When[], depth = 0): Promise<PathValue[]> {
    const out: PathValue[] = [];
    for (const v of await this.results(node, when)) {
      if (depth < 4 && v.node.t === 'list') {
        for (const item of v.node.items)
          out.push(...(await this.startValues(item, v.when, depth + 1)));
        continue;
      }
      const route = v.node.t === 'invoke' ? await this.asRoute(v.node) : v.node;
      const rule =
        route.t === 'invoke' && !this.isApp(route.symbol)
          ? matchRules(this.book, route, this.types, 'screens.routes').find((r) => r.attrs.target)
          : undefined;
      if (depth < 4 && rule) {
        for (const t of readFirst(route, pathsOf(rule, 'target'), this.text, v.when)) {
          this.markRouteTarget(t.node);
          out.push(...(await this.startValues(t.node, t.when, depth + 1)));
        }
        continue;
      }
      out.push(v);
    }
    return out;
  }

  /**
   * A start that is no page but a frame holding a Navigator of its own, through the app's widgets
   * (with the caller's values in place), framework wrappers and builders (`home: BackGuard(child:
   * Builder(builder: (c) => Stack(children: [StartNavigator(), StatusStrip()])))`): that
   * Navigator's start pages are the app's, under the tests on the way to it. True when one was
   * found. A page (a frame users see) or a route object is a start of its own.
   */
  private async nestedStart(node: Ncm, b: Bindings, when: When[]): Promise<boolean> {
    if (node.t === 'invoke' && matchRules(this.book, node, this.types, 'screens.routes').length)
      return false;
    if (await this.rootContainer(node)) return false;
    // Each Navigator with the tests of every way to it: a frame built both ways (`isDesktop ?
    // ClipRRect(child: side) : side`) reaches it under neither test.
    const found = new Map<string, { node: Invoke; rules: Rule[]; ways: When[][] }>();
    const onPath = new Set<string>();
    const walk = async (n: Ncm, at: When[], depth: number): Promise<boolean> => {
      if (depth > 40) return false;
      let any = false;
      for (const v of expandAll(n, at)) {
        const x = v.node;
        if (x.t === 'closure' || x.t === 'list') {
          for (const r of x.t === 'closure' ? x.returns : x.items)
            if (await walk(r, v.when, depth)) any = true;
          continue;
        }
        if (x.t !== 'invoke' || x.type !== undefined) continue;
        let below = false;
        const rules = matchRules(this.book, x, this.types, 'screens.routes');
        if (rules.length) {
          const starts = rules.filter((r) => r.attrs.home || r.attrs.pages);
          if (starts.length) {
            const key = `${x.span.file}:${x.span.line}`;
            const hit = found.get(key) ?? { node: x, rules: starts, ways: [] };
            hit.ways.push(v.when);
            found.set(key, hit);
            below = true;
          }
        } else if (this.isApp(x.symbol) && x.decl) {
          if (onPath.has(x.symbol)) continue;
          const tree = await this.q.uiTree(x.decl);
          const d = await this.declaration(x.symbol);
          if (tree && d) {
            onPath.add(x.symbol);
            below = await walk(bind(tree, bindArgs(x, d, this.site(x.span))), v.when, depth + 1);
            onPath.delete(x.symbol);
            if (below) this.noteSymbol(this.shortName(x.symbol));
          }
        } else {
          for (const arg of Object.values(x.args))
            if (await walk(arg, v.when, depth + 1)) below = true;
        }
        // Only the code on the way to the Navigator is explained by it: the frame's other UI (a
        // sidebar beside it) stays unreached.
        if (below) {
          const symbol = this.symbolAt(x.span.file, x.span.line);
          if (symbol) this.noteSymbol(symbol);
          any = true;
        }
      }
      return any;
    };
    await walk(bind(node, b), when, 0);
    const key = (w: When) => `${w.span.file}:${w.span.line}:${w.source}:${w.holds}`;
    for (const [, hit] of [...found].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      const [first = [], ...rest] = hit.ways;
      const shared = first.filter((w) => rest.every((way) => way.some((x) => key(x) === key(w))));
      await this.routeTree(hit.node, hit.rules, '', shared, NO_BINDINGS);
    }
    return found.size > 0;
  }

  /**
   * Every value `node` can be: its branches, and for a call of the app's own function or method,
   * each value that function returns, with the caller's arguments in place.
   */
  private async results(node: Ncm, when: When[], depth = 0): Promise<PathValue[]> {
    const out: PathValue[] = [];
    for (const v of expandAll(node, when)) {
      const n = v.node;
      const d =
        n.t === 'invoke' && n.type !== undefined && n.decl && this.isApp(n.symbol) && depth < 8
          ? await this.declaration(n.symbol)
          : null;
      const result = d && n.t === 'invoke' && n.decl ? await this.q.uiTree(n.decl) : null;
      if (!d || !result || n.t !== 'invoke' || (d.kind !== 'function' && d.kind !== 'method')) {
        out.push(v);
        continue;
      }
      this.noteSymbol(this.shortName(d.symbol));
      out.push(
        ...(await this.results(bind(result, bindArgs(n, d, this.site(n.span))), v.when, depth + 1)),
      );
    }
    return out;
  }

  private async items(node: Ncm): Promise<Ncm[]> {
    const value = await this.valueOf(node);
    const list = value.t === 'list' ? value.items : [value];
    return Promise.all(
      list.map(async (i) => {
        const v = await this.valueOf(i);
        return v.t === 'invoke' ? this.asRoute(v) : v;
      }),
    );
  }

  private readonly routeSites = new Map<string, { file: string; line: number }>();
  /** Route entries whose page Helpwright couldn't read, with the app's widgets they create. */
  private readonly unreadRoutes: { classes: string[]; at: { file: string; line: number } }[] = [];

  /** The app's widget classes a value creates anywhere inside it, sorted. */
  private widgetsMade(node: Ncm): string[] {
    const found = new Set<string>();
    visitAll(node, (n) => {
      if (n.t !== 'invoke' || n.type !== undefined || !this.isApp(n.symbol)) return;
      const d = this.decls.get(n.symbol);
      if (d?.kind === 'class' && d.supertypes.includes(WIDGET)) found.add(n.symbol);
    });
    return [...found].sort();
  }

  /**
   * The pages route entries create that Helpwright couldn't read, when no screen is that class and no
   * screen shows it: one `unplaced_page` gap each, at the entry.
   */
  noteUnplacedPages(): void {
    const stateOf = new Map<string, string[]>();
    for (const e of this.code.edges) {
      if (e.kind !== 'construct' || !e.from.endsWith('.createState')) continue;
      const widget = e.from.slice(0, -'.createState'.length);
      stateOf.set(widget, [...(stateOf.get(widget) ?? []), e.to]);
    }
    const reached = [...this.reachedOn.keys()];
    const shown = (cls: string) =>
      [cls, ...(stateOf.get(cls) ?? [])].some((c) =>
        reached.some((r) => r === c || r.startsWith(`${c}.`)),
      );
    const seen = new Set<string>();
    for (const { classes, at } of this.unreadRoutes) {
      for (const symbol of classes) {
        const cls = this.shortName(symbol);
        if (this.screens.has(symbol) || this.aliases.has(symbol) || shown(cls)) continue;
        if (seen.has(`${cls}@${at.file}:${at.line}`)) continue;
        seen.add(`${cls}@${at.file}:${at.line}`);
        this.gaps.push({ kind: 'unplaced_page', file: at.file, line: at.line, detail: cls });
      }
    }
  }
  /** Route classes that stand for a screen (`NoteRoute` → `NoteScreen`). */
  private readonly aliases = new Map<string, string>();
  /** Route declarations already read (by position), so none is read twice. */
  private readonly routeSeen = new Set<string>();
  /**
   * Where a route table creates its screen (`builder: (_, __) => const NoteScreen()`), by
   * position. Registering a screen under a route doesn't open it.
   */
  private readonly routeTargets = new Set<string>();

  private markRouteTarget(n: Ncm): void {
    for (const node of [n, n.t === 'const' ? n.value : n]) {
      const span = (node as { span?: { file: string; line: number } }).span;
      if (span) this.routeTargets.add(`${span.file}:${span.line}`);
    }
  }

  /**
   * Route lists declared outside the app widget's tree (auto_route's `routes` getter): any app
   * getter or variable whose value is a router or a list of routes.
   */
  async routeDeclarations(): Promise<void> {
    for (const d of [...this.decls.values()].sort((a, b) => (a.symbol < b.symbol ? -1 : 1))) {
      if (d.kind !== 'getter' && d.kind !== 'variable' && d.kind !== 'field') continue;
      const value =
        d.kind === 'getter' ? await this.q.uiTree(d.decl) : await this.q.constValue(d.decl);
      if (!value) continue;
      const v = await this.valueOf(value);
      for (const raw of v.t === 'list' ? v.items : [v]) {
        const item = raw.t === 'invoke' ? await this.asRoute(raw) : raw;
        if (item.t !== 'invoke' || this.routeSeen.has(`${item.span.file}:${item.span.line}`))
          continue;
        const rules = matchRules(this.book, item, this.types, 'screens.routes').filter(
          (r) => r.attrs.path || r.attrs.children,
        );
        if (rules.length) await this.routeTree(item, rules, '', [], NO_BINDINGS);
      }
    }
  }

  /** A shell's tab destinations, paired in order with its branches. */
  private async tabShell(
    shells: Invoke[],
    branches: { node: Invoke; roots: Screen[] }[],
  ): Promise<void> {
    const tabs: Invoke[] = [];
    for (const shell of shells) {
      const tree = shell.decl ? await this.q.uiTree(shell.decl) : null;
      if (tree) await this.collectTabs(tree, tabs, 0);
    }
    branches.forEach(({ node, roots }, i) => {
      const tab = tabs[i];
      for (const screen of roots) {
        screen.shownAs.add('tab');
        if (tab) this.sections.push({ tab, screen, site: node.span });
      }
    });
  }

  /**
   * A screen that switches tabs without a router (`NavigationBar` + `IndexedStack(children:
   * [A(), B()])`, pages shown by a state index): its destinations, and a list of exactly as many
   * of the app's widgets, in order. Each body is a tab screen reached via its section; the shell
   * stays a page, with its own buttons and one `tab` action per destination (such shells
   * may be opened mid-flow, like a screen per user role). A bar that
   * builds each destination from its position (a profile `screens.tabs` rule with `item`) has one
   * destination per page of the list it shares its index with.
   */
  private async tabBodies(d: Declaration, tree: Ncm): Promise<boolean> {
    // Lists of 2+ of the app's widgets, each item one page (a decided flag leaves one branch),
    // with the value that picks the page when one is read (`IndexedStack(index:)`, `elementAt`).
    const lists: { items: Invoke[]; by: string | undefined }[] = [];
    const built: { bar: Invoke; rule: Rule; by: string | undefined }[] = [];
    const find = (n: Ncm, depth: number, by?: string) => {
      if (depth > 32) return;
      for (const { node } of this.settled(expandAll(n))) {
        if (node.t === 'list') {
          const items = node.items.map((i) => {
            const shown = this.settled(expandAll(i));
            return shown.length === 1 ? shown[0]?.node : undefined;
          });
          if (items.length >= 2 && items.every((i) => i?.t === 'invoke' && this.isApp(i.symbol)))
            lists.push({ items: items as Invoke[], by });
          else for (const i of node.items) find(i, depth + 1);
        } else if (node.t === 'invoke' && node.type === undefined) {
          const rules = matchRules(this.book, node, this.types, 'screens.tabs');
          const bar = rules.find((r) => pathsOf(r, 'item').length > 0);
          if (bar) built.push({ bar: node, rule: bar, by: this.indexKey(node, bar) });
          // Views a switcher shows by a controller or by itself (`TabBarView`, `PageView`) are
          // tabs inside the page, not the app's shell.
          if (rules.some((r) => pathsOf(r, 'views').length && !pathsOf(r, 'index').length))
            continue;
          const stack = rules.find((r) => pathsOf(r, 'views').length && pathsOf(r, 'index').length);
          const views = stack ? pathsOf(stack, 'views') : [];
          for (const [name, a] of Object.entries(node.args))
            find(
              a,
              depth + 1,
              views.includes(`arg.${name}`) ? this.indexKey(node, stack) : undefined,
            );
        } else if (node.t === 'invoke' && node.receiver) {
          // A page looked up by position (`_pages.elementAt(_index)`).
          const at = node.args['0'];
          find(node.receiver, depth + 1, at?.t === 'expr' ? exprKey(at) : undefined);
        } else if (node.t === 'closure') {
          // A builder's widget (`Obx(() => IndexedStack(…))`, `StreamBuilder(builder:)`).
          for (const r of node.returns) find(r, depth + 1);
        } else if (node.t === 'repeat') {
          // `for (var i = 0; i < _pages.length; i++) Offstage(child: _pages[i])`: the list.
          const list = this.knownList(node);
          if (list) find({ t: 'list', items: list }, depth + 1);
          find(node.item, depth + 1);
        }
      }
    };
    find(tree, 0);
    // Pages are widgets, or route objects that stand for a screen (auto_route's generated
    // `ShelfRoute()` in `AutoTabsRouter(routes:)`): a list of the app's data objects
    // (`NavItem(…)`) is not one.
    const pages: { items: Invoke[]; by: string | undefined }[] = [];
    for (const list of lists) {
      const widgets = await Promise.all(list.items.map((i) => this.isWidgetType(i.symbol)));
      if (widgets.every(Boolean) || list.items.every((i) => this.aliases.has(i.symbol)))
        pages.push(list);
    }
    // A bar that builds its destinations but shares its index with no page list: a gap.
    const unpaired = (): false => {
      for (const { bar } of built)
        this.gaps.push({
          kind: 'opaque_ui',
          file: bar.span.file,
          line: bar.span.line,
          detail: 'destinations built from their position pick no pages found',
        });
      return false;
    };
    if (pages.length === 0) return built.length ? unpaired() : false;
    // The bar's destinations, not looking inside the pages (a page's own `TabBar`).
    let tabs: Invoke[] = [];
    const inPages = new Set(
      pages.flatMap((p) => p.items.map((i) => this.aliases.get(i.symbol) ?? i.symbol)),
    );
    await this.collectTabs(tree, tabs, 0, undefined, inPages);
    // An adaptive layout shows the same destinations in several bars (a `NavigationRail` when
    // wide, a `NavigationBar` when narrow): when every bar lists as many as one page list has
    // pages, one bar's destinations stand for them all: the one with the most labels Helpwright reads,
    // the first of those.
    const bars = new Map<Invoke | undefined, Invoke[]>();
    for (const t of tabs) {
      const bar = this.tabBars.get(t);
      bars.set(bar, [...(bars.get(bar) ?? []), t]);
    }
    const groups = [...bars.values()];
    if (
      groups.length >= 2 &&
      pages.filter((p) => groups.every((g) => g.length === p.items.length)).length === 1
    ) {
      const read = (g: Invoke[]) => g.filter((t) => this.labelText(t) !== undefined).length;
      tabs = groups.reduce((best, g) => (read(g) > read(best) ? g : best));
    }
    const matching = pages.filter((p) => p.items.length === tabs.length);
    let bodies = tabs.length >= 2 && matching.length === 1 ? matching[0]?.items : undefined;
    // Else a bar building its destinations from their position, paired by the shared index.
    if (!bodies && built.length === 1 && built[0]?.by !== undefined) {
      const { bar, rule, by } = built[0];
      const shared = pages.filter((p) => p.by === by);
      bodies = shared.length === 1 ? shared[0]?.items : undefined;
      tabs = (bodies ?? []).map((_, i) => {
        const tab: Invoke = { ...bar, args: { ...bar.args } };
        this.builtTabs.set(tab, { rule, index: i });
        return tab;
      });
    }
    if (!bodies) return built.length ? unpaired() : false;
    for (const [i, body] of bodies.entries()) {
      const alias = this.aliases.get(body.symbol);
      const bd = await this.declaration(alias ?? body.symbol);
      if (!bd) continue;
      const screen = await this.screenOf(bd.symbol, bd);
      this.noteOpener(screen, body, bd, body.span);
      screen.shownAs.add('tab');
      const tab = tabs[i];
      if (tab) this.sections.push({ tab, screen, site: body.span, shell: d.symbol });
    }
    return true;
  }

  /** What a bar or switcher's `index` reads, as a key two of them share (`_index`). */
  private indexKey(node: Invoke, rule: Rule | undefined): string | undefined {
    const i = rule && readFirst(node, pathsOf(rule, 'index'), this.text)[0]?.node;
    return i?.t === 'expr' ? exprKey(i) : undefined;
  }

  /**
   * Destinations a bar builds from their position: the bar's rule and the position.
   * What each shows is read at run time, so they have no label of their own.
   */
  private readonly builtTabs = new WeakMap<Invoke, { rule: Rule; index: number }>();

  /** The items a loop walks, its list picked by a decided test (`enablePostM1 ? [A()] : […]`). */
  private knownList(node: Extract<Ncm, { t: 'repeat' }>): Ncm[] | undefined {
    const shown = this.settled(expandAll(node.source));
    const only = shown.length === 1 && shown[0]?.when.length === 0 ? shown[0].node : node.source;
    return loopList({ ...node, source: only });
  }

  /**
   * A loop's items, as bindings for its variable, when it walks a list known before the app
   * runs (`for (final o in SortOrder.values)`, `_topics.map((t) => …)`, a list passed into a
   * component): each item, and the fields its constructor sets (`NavItem(label: 'Feed')` →
   * `item.label` is 'Feed'). Undefined for runtime lists and lists over the cap (one template).
   */
  private async loopItems(node: Extract<Ncm, { t: 'repeat' }>): Promise<Bindings[] | undefined> {
    // A list the app keeps in a field no code sets (`controller.items`): its value.
    const s = node.source;
    const kept =
      s.t === 'expr' && s.param === undefined && s.each === undefined ? await this.valueOf(s) : s;
    const list = this.knownList(kept === s ? node : { ...node, source: kept });
    if (!list || node.each === undefined) return undefined;
    const out: Bindings[] = [];
    for (const item of list) {
      const made = item.t === 'const' ? item.value : item;
      const fields = new Map<string, Ncm>();
      const d = made.t === 'invoke' ? await this.declaration(made.symbol) : undefined;
      if (made.t === 'invoke' && d)
        for (const p of d.params ?? []) {
          const arg = made.args[p.index === undefined ? p.name : String(p.index)] ?? p.default;
          if (p.field && arg) fields.set(p.field, arg);
        }
      // The app's getters read on the item (`tier.label`, a `switch (this)`): their value for it.
      for (const read of eachReads(node.item, node.each)) {
        if (fields.has(read)) continue;
        const g = await this.declaration(read);
        const body = g?.kind === 'getter' && this.isApp(read) && (await this.q.uiTree(g.decl));
        if (!body) continue;
        const only = this.settled(expandAll(bind(body, { fields, params: new Map(), self: item })));
        if (only.length === 1 && only[0]?.when.length === 0) fields.set(read, only[0].node);
      }
      out.push(eachBinding(node.each, { item, fields }));
    }
    return out;
  }

  /**
   * The tab destinations a tree shows, in order: through loops over known lists (one per item)
   * and through the app's own components, with their arguments in place (`AppBottomNav(items:)`).
   */
  private async collectTabs(
    node: Ncm,
    out: Invoke[],
    depth: number,
    item?: { file: string; line: number },
    skip?: ReadonlySet<string>,
    bar?: Invoke,
  ): Promise<void> {
    if (depth > 32) return;
    for (const { node: n } of this.settled(expandAll(node))) {
      if (n.t === 'list')
        for (const i of n.items) await this.collectTabs(i, out, depth + 1, item, skip, bar);
      if (n.t === 'closure')
        for (const r of n.returns) await this.collectTabs(r, out, depth + 1, item, skip, bar);
      if (n.t === 'repeat') {
        for (const b of (await this.loopItems(n)) ?? [NO_BINDINGS]) {
          const made = [...(b.each?.values() ?? [])][0]?.item;
          const at = made?.t === 'const' ? made.value : made;
          const span = at?.t === 'invoke' ? at.span : made?.t === 'const' ? made.span : undefined;
          await this.collectTabs(bind(n.item, b), out, depth + 1, span ?? item, skip, bar);
        }
      }
      if (n.t !== 'invoke' || n.type !== undefined) continue;
      if (matchRules(this.book, n, this.types, 'roles.tab').length) {
        // A tab built from a list item is recorded where the item is written.
        if (item) this.tabItems.set(n, item);
        if (bar) this.tabBars.set(n, bar);
        out.push(n);
        continue;
      }
      if (this.isApp(n.symbol) && n.decl) {
        if (this.screens.has(n.symbol) || skip?.has(n.symbol)) continue;
        const d = await this.declaration(n.symbol);
        const tree = d && (await this.q.uiTree(n.decl));
        if (d && tree) {
          await this.collectTabs(bind(tree, bindArgs(n, d)), out, depth + 1, item, skip, bar);
          continue;
        }
      }
      // The framework widget whose arguments hold a destination is its bar.
      for (const arg of Object.values(n.args))
        await this.collectTabs(arg, out, depth + 1, item, skip, n);
    }
  }

  /** Tab destinations built from a list item: where that item is written. */
  private readonly tabItems = new WeakMap<Invoke, { file: string; line: number }>();
  /** The bar a tab destination is in (`NavigationBar`, `NavigationRail`). */
  private readonly tabBars = new WeakMap<Invoke, Invoke>();

  private readonly sections: {
    tab: Invoke;
    screen: Screen;
    site: { file: string; line: number };
    /** The screen whose bar shows the tab, for shells without a router (`tabBodies`). */
    shell?: string;
    /** For tabs inside a page: that page. Its tabs are no nav sections of the app. */
    owner?: Screen;
  }[] = [];

  /**
   * What a choice shows as its name: a tab's or button's label, or a text it is (a segment's
   * `Text('Metric')`), with its icon. Undefined parts when it shows none.
   */
  private tabLabel(tab: Invoke): {
    label: PathValue | undefined;
    icon: string | undefined;
    rule: Rule | undefined;
  } {
    const built = this.builtTabs.get(tab);
    if (built) return { label: undefined, icon: undefined, rule: built.rule };
    const rules = matchRules(this.book, tab, this.types, 'roles.');
    const rule =
      rules.find((r) => r.kind === 'roles.tab') ??
      rules.find((r) => pathsOf(r, 'label').length || pathsOf(r, 'text').length);
    if (!rule) return { label: undefined, icon: undefined, rule };
    const label = readFirst(
      tab,
      pathsOf(rule, rule.kind === 'roles.text' ? 'text' : 'label'),
      this.text,
    )[0];
    const icon = iconName(readFirst(tab, pathsOf(rule, 'icon'), this.text)[0]?.node);
    return { label, icon, rule };
  }

  /** A tab's label as text (a translation key's anchor), or undefined when Helpwright can't read it. */
  private labelText(tab: Invoke): string | undefined {
    const { label } = this.tabLabel(tab);
    const key = label && keyOf(this.text, label.node);
    const text = key
      ? keyAnchor(key, this.keyEnds)
      : label && textOf(resolveText(this.text, label.node));
    return text || undefined;
  }

  /** The name a tab gives what it shows: its label's text, else its icon (`tab` if neither). */
  private tabName(tab: Invoke): string {
    return slug(this.labelText(tab) || this.tabLabel(tab).icon || 'tab');
  }

  /** Nav sections: one per tab destination, and the screens reached through it. */
  emitSections(): void {
    for (const { tab, screen, site, shell, owner: page } of this.sections) {
      const { label, icon, rule } = this.tabLabel(tab);
      if (!rule) continue;
      // A destination built from its position is named after the page it shows.
      const built = this.builtTabs.has(tab);
      const name = built ? screen.id.slice('screen.'.length) : this.tabName(tab);
      const id = `nav_section.${name}`;
      const item = this.tabItems.get(tab);
      const at = item ?? tab.span;
      const symbol = this.symbolAt(at.file, at.line);
      if (!page)
        this.sectionNodes.set(id, {
          id,
          kind: 'nav_section',
          source: {
            file: at.file,
            line: at.line,
            ...(symbol ? { symbol } : {}),
            extractor: `dart/${rule.module}:${rule.kind}`,
            confidence: item ? 'inferred' : 'exact',
          },
          type: 'tab',
          label: label ? textId(this.text, label.node, tab.span) : null,
          ...(icon ? { icon } : {}),
        });
      if (!page)
        this.edges.push({
          from: screen.id,
          type: 'reached_via',
          to: id,
          source: this.edgeSource(site, 'dart/screens.routes', 'exact'),
        });
      // A shell without a router, or a page's own tab bar: the destination is also a tab action
      // on it.
      const owner = page ?? (shell === undefined ? undefined : this.screens.get(shell));
      if (!owner || this.excluded(owner) || this.excluded(screen)) continue;
      const actionId = this.uniqueId(
        `action.${owner.id.slice('screen.'.length)}.${name}`,
        `${at.file}:${at.line}`,
      );
      if (this.nodes.has(actionId)) continue;
      const source = this.edgeSource(
        at,
        `dart/${rule.module}:${rule.kind}`,
        item ? 'inferred' : 'exact',
      );
      const missing = label
        ? undefined
        : built
          ? ({ part: 'label', reason: 'runtime_value' } as const)
          : unlabeled(this.text, undefined, icon);
      this.nodes.set(actionId, {
        id: actionId,
        kind: 'action',
        source,
        element: 'tab',
        label: label ? textId(this.text, label.node, tab.span) : null,
        ...(icon ? { icon } : {}),
        ...(missing ? { unresolved: [missing] } : {}),
      });
      this.edges.push({ from: owner.id, type: 'contains', to: actionId });
      this.edges.push({ from: actionId, type: 'navigates_to', to: screen.id, mode: 'tab', source });
    }
  }

  readonly sectionNodes = new Map<
    string,
    Fact<'nav_section'> | Fact<'route_group'> | Fact<'permission'> | Fact<'deep_link'>
  >();

  /**
   * Permissions and deep links. A link whose path is exactly a screen's route opens
   * it (a `*` segment stands for one `:param`); a link to any path (`notes://*`) opens nothing.
   */
  emitPlatform(
    permissions: readonly Fact<'permission'>[],
    links: readonly Fact<'deep_link'>[],
  ): void {
    for (const p of permissions) this.sectionNodes.set(p.id, p);
    for (const link of links) {
      this.sectionNodes.set(link.id, link);
      const path = link.pattern.replace(/^[a-z][\w+.-]*:\/\/[^/]*/i, '') || '/';
      if (path === '/*' || path === '/') continue;
      const parts = path.split('/');
      for (const [route, key] of [...this.routes].sort(([a], [b]) => (a < b ? -1 : 1))) {
        const r = route.split('/');
        const fits =
          r.length === parts.length &&
          r.every((seg, i) => (parts[i] === '*' ? seg.startsWith(':') : seg === parts[i]));
        const screen = this.screens.get(key);
        if (fits && screen && !(screen.className && this.excluded(screen)))
          this.edges.push({ from: link.id, type: 'opens', to: screen.id });
      }
    }
  }

  /** Route groups: a route path that other routes extend (`/settings`, `/settings/account`). */
  emitRouteGroups(): void {
    const paths = [...this.routes.keys()].sort();
    for (const prefix of paths) {
      if (prefix === '/') continue;
      const members = paths.filter((p) => p === prefix || p.startsWith(`${prefix}/`));
      if (members.length < 2) continue;
      const id = `route_group.${slug(prefix)}`;
      const at = this.routeSites.get(prefix) ?? { file: '', line: 1 };
      const symbol = this.symbolAt(at.file, at.line);
      this.sectionNodes.set(id, {
        id,
        kind: 'route_group',
        source: {
          file: at.file,
          line: at.line,
          ...(symbol ? { symbol } : {}),
          extractor: 'dart/screens.routes',
          confidence: 'exact',
        },
        prefix,
      });
      for (const p of members) {
        const screen = this.screens.get(this.routes.get(p) ?? '');
        if (screen && !(screen.className && this.excluded(screen)))
          this.edges.push({ from: screen.id, type: 'in_group', to: id });
      }
    }
  }

  private readonly initialRoutes: string[] = [];

  private markEntry(screen: Screen, when: When[]): void {
    screen.entry = true;
    for (const w of when) {
      screen.startGates.push(...conditionsOf(this.book, w.cond, w.holds, w.source));
      screen.startSite ??= w.span;
    }
  }

  /**
   * The test that picks the start page gates that page only when nothing else opens it: a page
   * a tap also opens is shown without it. Runs once the navigate edges exist.
   */
  emitStartGates(): void {
    const opened = new Set(
      this.edges.filter((e) => e.type === 'navigates_to' && e.from !== e.to).map((e) => e.to),
    );
    for (const s of this.screens.values()) {
      if (!s.startGates.length || !s.startSite || !this.nodes.has(s.id) || opened.has(s.id))
        continue;
      this.gate(s.id, [{ facts: s.startGates, ...s.startSite }], s);
    }
  }

  // ── screens ────────────────────────────────────────────────────────────────────────────────

  /** The screen a target value stands for: an app class, or an inline dialog/sheet tree. */
  // ── drawers ─────────────────────────────────────────────────────────────────────

  private readonly drawers = new Map<string, Drawer[]>();
  /**
   * A screen shown for one value of a field: `pages[field]`'s branch is that
   * screen. The tap that writes the value navigates to it.
   */
  private readonly shownScreens: {
    parent: Screen;
    child: Screen;
    field: string;
    value: Ncm;
    when: When;
  }[] = [];
  private readonly shownScreenKeys = new Set<string>();
  /** App bars that show a drawer button of their own (Flutter adds it when nothing replaces it). */
  private readonly drawerButtons: {
    screen: Screen;
    side: DrawerSide;
    at: { file: string; line: number };
    gates: Element['gates'];
  }[] = [];

  /**
   * Records the drawers a frame widget gives its screen (`Scaffold(drawer:, endDrawer:)`), and
   * returns the arguments that hold them: they are walked as screens of their own.
   */
  private async drawersOf(
    node: Invoke,
    screen: Screen,
    gates: Element['gates'],
  ): Promise<Set<string>> {
    const args = new Set<string>();
    for (const rule of matchRules(this.book, node, this.types, 'screens.drawers')) {
      for (const side of ['start', 'end'] as const) {
        for (const path of pathsOf(rule, side)) {
          const name = /^arg\.(\w+)$/.exec(path)?.[1];
          const value = name === undefined ? undefined : node.args[name];
          if (name === undefined || !value) continue;
          args.add(name);
          const owner = screen.drawerOf?.owner ?? screen;
          for (const v of this.shownWidgets(value, [], 0)) {
            const target = await this.targetScreen(v.node);
            if (!target || target === owner) continue;
            target.shownAs.add('drawer');
            target.drawerOf ??= { owner, side };
            const when = v.when.flatMap((w) => conditionsOf(this.book, w.cond, w.holds, w.source));
            const list = this.drawers.get(owner.key) ?? [];
            if (!list.some((d) => d.side === side && d.target === target))
              list.push({ side, target, when, tests: v.when });
            this.drawers.set(owner.key, list);
          }
          const bar = this.drawerButtonBar(node, side);
          if (bar) this.drawerButtons.push({ screen: owner, side, at: bar.span, gates });
        }
      }
    }
    return args;
  }

  /**
   * The widgets a slot shows, through conditionals, builders (`Obx(() => switch …)`) and
   * framework wrappers: each app widget it holds, or the slot's own widget when it holds none
   * (a drawer built in place).
   */
  private shownWidgets(node: Ncm, when: When[], depth: number): PathValue[] {
    if (depth > 8) return [];
    const out: PathValue[] = [];
    for (const v of expandAll(node, when)) {
      const n = v.node;
      if (n.t === 'closure') {
        for (const r of n.returns) out.push(...this.shownWidgets(r, v.when, depth + 1));
      } else if (n.t === 'invoke' && n.type === undefined) {
        if (this.isApp(n.symbol)) {
          out.push(v);
          continue;
        }
        const inner = Object.values(n.args).flatMap((a) =>
          a.t === 'invoke' || a.t === 'closure' || a.t === 'conditional'
            ? this.shownWidgets(a, v.when, depth + 1)
            : [],
        );
        out.push(
          ...(inner.some((i) => i.node.t === 'invoke' && this.isApp(i.node.symbol)) ? inner : [v]),
        );
      }
    }
    return out;
  }

  /**
   * The frame's app bar when it shows the drawer button Flutter adds: the menu button for the
   * start drawer unless it has a `leading` or turns it off, the end one unless it has `actions`.
   */
  private drawerButtonBar(frame: Invoke, side: DrawerSide): Invoke | undefined {
    const bar = frame.args.appBar;
    if (bar?.t !== 'invoke' || bar.symbol !== 'flutter#AppBar') return undefined;
    if (side === 'end') return bar.args.actions === undefined ? bar : undefined;
    const imply = bar.args.automaticallyImplyLeading;
    const off = imply?.t === 'literal' && imply.value === false;
    return bar.args.leading === undefined && !off ? bar : undefined;
  }

  /**
   * [child] is the view [parent] shows when [at] names one field value (`pages[_page]`'s
   * branch). Recorded once per value. A tap that writes that value navigates there.
   */
  private noteValueScreen(parent: Screen, child: Screen, at: WalkAt): void {
    const values = at.values ?? [];
    if (values.length !== 1) return;
    const v = values[0];
    if (!v) return;
    const id = constIdentity(v.value);
    if (id === undefined) return;
    const key = `${parent.key}\0${child.key}\0${v.field}\0${id}`;
    if (this.shownScreenKeys.has(key)) return;
    this.shownScreenKeys.add(key);
    this.shownScreens.push({ parent, child, field: v.field, value: v.value, when: v.when });
  }

  /** The tap wrote [value] to [field]: it shows the view that value selects. */
  private openValue(
    field: string,
    value: Ncm,
    t: Trace,
    site: { file: string; line: number },
  ): void {
    const id = constIdentity(value);
    if (id === undefined) return;
    for (const s of this.shownScreens) {
      if (s.field !== field || constIdentity(s.value) !== id || this.excluded(s.child)) continue;
      const picked = conditionsOf(this.book, s.when.cond, s.when.holds, s.when.source).map((f) => ({
        ...f,
        at: { file: s.when.span.file, line: s.when.span.line },
      }));
      t.out.push({
        rule: VALUE_RULE,
        kind: 'navigate',
        mode: 'tab',
        target: s.child,
        when: [...t.when, ...picked],
        stateTypes: t.stateTypes,
        conds: t.conds ?? [],
        pathWhen: [],
        site,
        confidence: t.entry ? 'inferred' : 'exact',
      });
    }
  }

  /** The drawers on a side of a screen, or of the screen a drawer slides over. */
  private drawersFor(screen: Screen, side: DrawerSide): Drawer[] {
    const owner = screen.drawerOf?.owner ?? screen;
    return (this.drawers.get(owner.key) ?? []).filter((d) => d.side === side);
  }

  /** The app bar's drawer buttons: icon-only actions that open the drawer. */
  emitDrawerButtons(): void {
    for (const b of this.drawerButtons) {
      if (this.excluded(b.screen)) continue;
      const anchor = b.side === 'end' ? 'open_end_drawer' : 'open_drawer';
      const id = this.uniqueId(
        `action.${b.screen.id.slice('screen.'.length)}.${anchor}`,
        `${b.at.file}:${b.at.line}`,
      );
      if (this.nodes.has(id)) continue;
      const source = this.edgeSource(b.at, 'dart/flutter/core:screens.drawers', 'exact');
      this.nodes.set(id, {
        id,
        kind: 'action',
        source,
        element: 'icon_button',
        label: null,
        icon: 'menu',
        slot: b.side === 'end' ? 'appBar.actions' : 'appBar.leading',
      });
      this.edges.push({ from: b.screen.id, type: 'contains', to: id });
      this.gate(id, b.gates, b.screen);
      for (const d of this.drawersFor(b.screen, b.side)) {
        if (this.excluded(d.target)) continue;
        const when = [
          ...new Set(d.when.map((c) => this.conditionId(c, b.screen, c.at ?? b.at))),
        ].sort();
        this.edges.push({
          from: id,
          type: 'navigates_to',
          to: d.target.id,
          mode: 'drawer',
          ...(when.length ? { when } : {}),
          source,
        });
      }
    }
  }

  private async targetScreen(
    node: Ncm,
    where?: { file: string; line: number },
    depth = 0,
  ): Promise<Screen | null> {
    const raw = await this.valueOf(node);
    const v = raw.t === 'invoke' ? await this.asRoute(raw) : raw;
    // A route object that names its page (`PageInfo(builder: …)`): its target. The class whose
    // member it is (`HomeRoute.page`) then stands for that screen (`push(HomeRoute())`).
    if (v.t === 'invoke' && !this.isApp(v.symbol)) {
      const rule = matchRules(this.book, v, this.types, 'screens.routes').find(
        (r) => r.attrs.target,
      );
      if (rule) {
        for (const t of readFirst(v, pathsOf(rule, 'target'), this.text)) {
          const screen = await this.targetScreen(t.node, where);
          if (!screen) continue;
          this.markRouteTarget(t.node);
          const owner =
            node.t === 'expr' && node.symbol?.includes('.')
              ? node.symbol.slice(0, node.symbol.lastIndexOf('.'))
              : undefined;
          if (owner && this.isApp(owner)) this.aliases.set(owner, screen.key);
          return screen;
        }
        return null;
      }
    }
    if (v.t === 'closure') {
      for (const r of v.returns) {
        const s = await this.targetScreen(r, where);
        if (s) return s;
      }
      return null;
    }
    if (v.t !== 'invoke') return null;
    // The app's function or method that builds the route (`push(EditPage.route())`): its result.
    if (v.type !== undefined && this.isApp(v.symbol) && v.decl) {
      const d = depth < 8 ? await this.declaration(v.symbol) : null;
      const result = d && (await this.q.uiTree(v.decl));
      if (!d || !result) return null;
      return this.targetScreen(bind(result, bindArgs(v, d, this.site(v.span))), where, depth + 1);
    }
    const alias = this.aliases.get(v.symbol);
    if (alias) return this.screens.get(alias) ?? null;
    if (this.isApp(v.symbol)) {
      const d = await this.declaration(v.symbol);
      if (!d || d.kind !== 'class') return null;
      const screen = await this.screenOf(v.symbol, d);
      this.noteOpener(screen, v, d, where ?? v.span);
      return screen;
    }
    // A framework wrapper around one of the app's widgets (`BlocProvider(child: LoginScreen())`).
    if (!isA(v.symbol, this.book.containers, this.types)) {
      const inner = this.wrapped(v, 0);
      if (inner) return this.targetScreen(inner, where);
    } else if (depth < 8) {
      // A page frame that shows nothing of its own (`Scaffold(body: page)`, added by the app's
      // own route class): its content is the target, as if the route had returned it, when
      // the frame was written elsewhere than the content. A page the app builds in place
      // (`Scaffold(body: ListSection(…))`) stays one screen: a component inside it is no screen.
      const content = this.onlyContent(v);
      const at = (n: Invoke) => this.symbolAt(n.span.file, n.span.line);
      if (content && at(content) !== at(v)) return this.targetScreen(content, where, depth + 1);
    }
    // Built in place: `showDialog(builder: (_) => AlertDialog(…))`. One built by a dependency
    // helper is recorded at the app's call that entered it (`where`), one per title it is given.
    // The getters its texts read, first: the title and the words below read them.
    const reads: Ncm[] = [];
    literalTexts(v, (n) => void reads.push(n));
    for (const n of reads) await this.readGetter(n);
    const title = readFirst(v, this.book.titles, this.text)[0]?.node;
    const titleText =
      (title && (keyOf(this.text, title) ?? textOf(resolveText(this.text, title)))) ?? '';
    // The texts this call bound (`heading: 'Leave?'` against `heading: 'Delete account?'`, or
    // `t.backup.title` against `t.home.title`). The same words are one screen; different words
    // are not merged.
    const words = (n: Ncm) => keyOf(this.text, n) ?? textOf(resolveText(this.text, n));
    const key = `inline:${v.span.file}:${v.span.line}:${titleText}:${hash8(literalTexts(v, words))}`;
    let screen = this.screens.get(key);
    if (!screen) {
      const at = where ?? v.span;
      const symbol = this.symbolAt(at.file, at.line);
      screen = this.newScreen(key, v, NO_BINDINGS, {
        file: at.file,
        line: at.line,
        ...(symbol ? { symbol } : {}),
      });
      if (where) screen.confidence = 'inferred';
      this.screens.set(key, screen);
    }
    return screen;
  }

  /**
   * The one widget a frame shows when all its other arguments are plain values (`Scaffold(body:
   * page, resizeToAvoidBottomInset: false)`): it adds no title, bar, button or text of its own.
   * A function put in place of a call to it is what it returns. Undefined otherwise.
   */
  private onlyContent(node: Invoke): Invoke | undefined {
    if (readFirst(node, this.book.titles, this.text).length) return undefined;
    const plain = (n: Ncm): boolean =>
      n.t === 'literal' || (n.t === 'const' && plain(n.value)) || (n.t === 'expr' && !n.param);
    const [only, ...more] = Object.values(node.args).filter((a) => !plain(a));
    if (!only || more.length) return undefined;
    const shown = (n: Ncm): Ncm =>
      n.t === 'closure' && n.returns.length === 1 && n.returns[0] ? shown(n.returns[0]) : n;
    // One widget, never a list (`SimpleDialog(children: […])` is the dialog itself).
    const content = shown(only);
    return content.t === 'invoke' && content.type === undefined ? content : undefined;
  }

  /**
   * A call of the app's own subclass of a router or route class, read as the call it hands up to
   * its superclass, with its arguments in place: `AppRoute('/', (s) => Home())` whose
   * constructor calls `super(path: path, pageBuilder: …)` is that `GoRoute`. Other calls (widget
   * subclasses among them, which the walk reads as their superclass already), and a subclass whose
   * constructor does more than hand up, are returned as they are.
   */
  private async asRoute(n: Invoke): Promise<Invoke> {
    let at = n;
    for (let depth = 0; depth < 4; depth++) {
      if (at.type !== undefined || !at.decl || !this.isApp(at.symbol)) break;
      const d = await this.declaration(at.symbol);
      if (!d || d.kind !== 'class') break;
      const up = await this.q.uiTree(at.decl);
      if (up?.t !== 'invoke' || !this.types.supertypes(at.symbol).includes(up.symbol)) break;
      // Where the app wrote the call, not the subclass's constructor (every entry shares that).
      at = { ...bindInvoke(up, bindArgs(at, d, this.site(at.span))), span: at.span };
    }
    if (at === n || !matchRules(this.book, at, this.types, 'screens.routes').length) return n;
    this.noteSymbol(this.shortName(n.symbol));
    return at;
  }

  /**
   * The one app widget a framework widget wraps through its widget arguments (not lists, not
   * callbacks), or undefined when there is none or more than one.
   */
  private wrapped(node: Invoke, depth: number): Invoke | undefined {
    if (depth > 8) return undefined;
    const found: Invoke[] = [];
    // A function put in place of a call to it (`child: builder(context)` with the caller's
    // `builder: (_) => RateSheet()`) shows what it returns.
    const shown = (n: Ncm): Ncm =>
      n.t === 'const'
        ? n.value
        : n.t === 'closure' && n.returns.length === 1 && n.returns[0]
          ? shown(n.returns[0])
          : n;
    for (const value of Object.values(node.args)) {
      const arg = shown(value);
      if (arg.t !== 'invoke' || arg.type !== undefined) continue;
      // The app's widgets only: `BlocProvider(create: (_) => LoginBloc())` wraps no screen.
      if (this.isApp(arg.symbol)) {
        if (this.decls.get(arg.symbol)?.supertypes.includes(WIDGET)) found.push(arg);
      } else if (!isA(arg.symbol, this.book.containers, this.types)) {
        const inner = this.wrapped(arg, depth + 1);
        if (inner) found.push(inner);
      }
    }
    return found.length === 1 ? found[0] : undefined;
  }

  private newScreen(
    key: string,
    tree: Ncm | null,
    bindings: Bindings,
    source: Screen['source'],
    className?: string,
  ): Screen {
    return {
      key,
      ...(className ? { className } : {}),
      tree,
      bindings,
      source,
      routes: new Set(),
      entry: false,
      shownAs: new Set(),
      gates: [],
      startGates: [],
      id: '',
      walked: false,
      openers: new Map(),
    };
  }

  /**
   * The screen of an app class. A class whose tree is only another app class that is a screen
   * itself, passed nothing, through framework wrappers (`HomePage` → `BlocProvider(child:
   * HomeView())`), is that class's screen: a page and its view are one screen, found at the view.
   */
  private async screenOf(symbol: string, d: Declaration): Promise<Screen> {
    const seen = new Set([symbol]);
    for (;;) {
      const inner = await this.wrappedClass(d);
      if (!inner || seen.has(inner.symbol) || seen.size > 8) break;
      seen.add(inner.symbol);
      symbol = inner.symbol;
      d = inner.d;
    }
    return this.classScreen(symbol, d);
  }

  /** The one app widget a tree only wraps (through framework wrappers), if any. */
  private rootAppCall(tree: Ncm | null): Invoke | undefined {
    const values = tree ? expandAll(tree) : [];
    const root = values.length === 1 ? values[0]?.node : undefined;
    if (root?.t !== 'invoke' || root.type !== undefined) return undefined;
    if (this.isApp(root.symbol)) return root;
    if (isA(root.symbol, this.book.containers, this.types)) return undefined;
    if (matchRules(this.book, root, this.types, 'screens.routes').length) return undefined;
    return this.wrapped(root, 0);
  }

  /** The one app class a class's tree only wraps, when that class is a screen itself. */
  private async wrappedClass(d: Declaration): Promise<{ symbol: string; d: Declaration } | null> {
    const inner = this.rootAppCall(await this.q.uiTree(d.decl));
    // Only a view it passes nothing to: one it configures (`TitledPage(title: …)`) is a
    // layout several screens share, so it stays a component of each.
    if (!inner?.decl || Object.keys(inner.args).some((name) => name !== 'key')) return null;
    const id = await this.declaration(inner.symbol);
    const sub = id?.kind === 'class' ? await this.q.uiTree(inner.decl) : null;
    return id && sub && (await this.rootContainer(sub)) ? { symbol: inner.symbol, d: id } : null;
  }

  private classScreen(symbol: string, d: Declaration): Screen {
    let screen = this.screens.get(symbol);
    if (!screen) {
      const className = symbol.slice(symbol.indexOf('#') + 1);
      screen = this.newScreen(
        symbol,
        null,
        NO_BINDINGS,
        { file: d.span.file, line: d.span.line, symbol: className },
        className,
      );
      this.screens.set(symbol, screen);
    }
    return screen;
  }

  /** Classes whose tree's root is a screen container are screens even if nothing opens them. */
  async containerScreens(): Promise<void> {
    const candidates: Declaration[] = [];
    // A widget's State builds the widget's tree: the widget is the screen, not its State.
    const states = new Set<string>();
    for (const d of [...this.decls.values()].sort((a, b) => (a.symbol < b.symbol ? -1 : 1))) {
      if (d.kind !== 'class') continue;
      const tree = await this.q.uiTree(d.decl);
      if (tree && !this.isShell(d.symbol)) await this.tabBodies(d, tree);
      if (!tree || !(await this.rootContainer(tree)) || this.isShell(d.symbol)) continue;
      // A State builds its widget's tree whatever shape its build returns: never a screen.
      if (d.supertypes.includes(STATE)) continue;
      candidates.push(d);
      const owner = tree.t === 'invoke' ? this.symbolAt(tree.span.file, tree.span.line) : undefined;
      const state = owner && appSymbol(this.pkg, ownerSymbol(owner));
      if (state && state !== d.symbol) states.add(state);
    }
    // A layout another screen class configures (`TitledPage(title: 'Help')`) is its component.
    const layouts = new Set<string>();
    for (const d of candidates) {
      const inner = this.rootAppCall(await this.q.uiTree(d.decl));
      if (inner && Object.keys(inner.args).some((name) => name !== 'key'))
        layouts.add(inner.symbol);
    }
    for (const d of candidates) {
      if (!states.has(d.symbol) && !layouts.has(d.symbol) && !this.screens.has(d.symbol))
        await this.screenOf(d.symbol, d);
    }
  }

  private readonly isEnum = (symbol: string) => this.decls.get(symbol)?.kind === 'enum';

  /**
   * A test whose answer is known before the app runs: on a constant (the app's `static const
   * bool` switch), or on a constant the app passed (`switch (role)` with `UserRole.parent`).
   * Undefined when it depends on the run, or when a profile or helpwright.yaml names it (a condition
   * the user wants to see).
   */
  private decided(cond: Cond): boolean | undefined {
    const k = constantCond(cond, this.isEnum);
    if (k === undefined) return undefined;
    const named = conditionsOf(this.book, cond, true, '').some((f) => f.type !== 'opaque');
    return named ? undefined : k;
  }

  /** The values a node can be, after the tests already decided. */
  settledValues(n: Ncm): Ncm[] {
    return this.settled(expandAll(n)).map((v) => v.node);
  }

  /** The values that can be shown, without the tests already decided. */
  private settled(values: PathValue[]): PathValue[] {
    return values.flatMap((v) => {
      const decided = v.when.map((w) => {
        const k = this.decided(w.cond);
        return k === undefined ? undefined : k === w.holds;
      });
      if (decided.includes(false)) return [];
      return [{ ...v, when: v.when.filter((_, i) => decided[i] === undefined) }];
    });
  }
  private readonly shells = new Set<string>();
  private isShell(symbol: string): boolean {
    return this.shells.has(symbol);
  }

  /**
   * The screen container at a tree's root: through conditionals, the app's own components and
   * framework wrappers (`BlocListener(child: Scaffold(…))`), but never into an app or router
   * widget (`MaterialApp(home: …)`), whose screens are its routes.
   */
  private async rootContainer(tree: Ncm, depth = 0): Promise<Invoke | null> {
    if (depth > 8) return null;
    for (const { node } of expandAll(tree)) {
      if (node.t !== 'invoke' || node.type !== undefined) continue;
      if (isA(node.symbol, this.book.containers, this.types)) return node;
      if (this.isApp(node.symbol) && node.decl) {
        const sub = await this.q.uiTree(node.decl);
        const d = sub && (await this.declaration(node.symbol));
        const bound = sub && d ? bind(sub, bindArgs(node, d, this.site(node.span))) : sub;
        const found = bound && (await this.rootContainer(bound, depth + 1));
        if (found) return found;
        continue;
      }
      if (matchRules(this.book, node, this.types, 'screens.routes').length) continue;
      for (const arg of Object.values(node.args)) {
        const found =
          arg.t === 'list'
            ? await this.onlyContainer(arg.items, depth + 1)
            : arg.t === 'invoke' || arg.t === 'conditional'
              ? await this.rootContainer(arg, depth + 1)
              : null;
        if (found) return found;
      }
    }
    return null;
  }

  /**
   * The screen container among a list of children, when exactly one child holds one
   * (`Stack(children: [backdrop, Scaffold(…), edge])`): the others only decorate it. Several
   * (`IndexedStack(children: [PageA(), PageB()])`) are pages of a shell, not one screen.
   */
  private async onlyContainer(items: Ncm[], depth: number): Promise<Invoke | null> {
    let only: Invoke | null = null;
    for (const item of items) {
      if (item.t !== 'invoke' && item.t !== 'conditional') continue;
      const found = await this.rootContainer(item, depth);
      if (!found) continue;
      if (only) return null;
      only = found;
    }
    return only;
  }

  // ── tree walk ──────────────────────────────────────────────────────────────────────────────

  /** Walks every screen not walked yet; false when there was none. */
  async walkScreens(): Promise<boolean> {
    let any = false;
    for (;;) {
      const next = [...this.screens.values()].filter((s) => !s.walked).sort(byKey)[0];
      if (!next) return any;
      any = true;
      next.walked = true;
      if (next.className && this.excluded(next)) continue;
      if (next.className) this.noteSymbol(next.className, next.key);
      if (next.tree === null && next.className) {
        const d = this.decls.get(next.key);
        next.tree = d ? await this.q.uiTree(d.decl) : null;
      }
      // What its openers hand it to show (`Session(builder: (c, s) => Shell())`), when they
      // all hand the same: walked as part of it, where the app wrote the value.
      const handed = next.className && next.tree ? await this.handedWidgets(next) : undefined;
      if (handed) {
        next.bindings = merge(next.bindings, { fields: handed.fields, params: new Map() });
        next.handed = handed.keys;
      }
      const pickers = await this.findPickers(next);
      if (pickers.length) this.pageTabs.set(next, { pickers, views: [] });
      if (next.tree)
        await this.walk(handed ? bind(next.tree, next.bindings) : next.tree, next, {
          slot: [],
          gates: [],
          bindings: next.bindings,
          site: undefined,
          depth: 0,
        });
      await this.pairPageTabs(next);
    }
  }

  /** A key for a handed value: the same function or widget written at the same place. */
  private handedKey(v: Ncm): string | undefined {
    if (v.t === 'closure') return `closure:${v.handle}`;
    if (v.t === 'invoke' && v.type === undefined)
      return `${v.symbol}@${v.span.file}:${v.span.line}`;
    return undefined;
  }

  /** Whether a call hands a widget, or a function building one, to any of its parameters. */
  private async handsWidgets(node: Invoke): Promise<boolean> {
    for (const [name, v] of Object.entries(node.args))
      if (name !== 'key' && (await this.buildsWidget(v))) return true;
    return false;
  }

  /** A value that builds a widget: a widget's constructor, or a function returning one. */
  private async buildsWidget(v: Ncm, depth = 0): Promise<boolean> {
    if (depth > 4) return false;
    if (v.t === 'const') return this.buildsWidget(v.value, depth + 1);
    if (v.t === 'invoke') return v.type === undefined && (await this.isWidgetType(v.symbol));
    if (v.t === 'closure') {
      for (const r of v.returns) if (await this.buildsWidget(r, depth + 1)) return true;
      return false;
    }
    if (v.t === 'conditional')
      return (
        (await this.buildsWidget(v.then, depth + 1)) ||
        (v.else !== null && (await this.buildsWidget(v.else, depth + 1)))
      );
    return false;
  }

  /**
   * The widget fields every place that opened a screen class so far hands the same value
   * (`child:`, `builder:`), so the screen is walked showing it. Callbacks a tap calls are
   * not among them: those are followed after the walk. Undefined when there are none.
   */
  private async handedWidgets(
    screen: Screen,
  ): Promise<{ fields: Map<string, Ncm>; keys: Map<string, string> } | undefined> {
    const openers = [...screen.openers.values()];
    const [first] = openers;
    if (!first) return undefined;
    const fields = new Map<string, Ncm>();
    const keys = new Map<string, string>();
    for (const [field, value] of [...first.fields].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const key = this.handedKey(value);
      if (key === undefined || !(await this.buildsWidget(value))) continue;
      const same = openers.every((o) => {
        const v = o.fields.get(field);
        return v !== undefined && this.handedKey(v) === key;
      });
      if (!same) continue;
      fields.set(field, value);
      keys.set(field, key);
    }
    return fields.size ? { fields, keys } : undefined;
  }

  /**
   * A screen class walked with what its openers handed it, then opened by a place that hands
   * something else: what it shows depends on who opened it, so a gap says so.
   */
  noteHandedChanges(): void {
    for (const screen of [...this.screens.values()].sort(byKey)) {
      if (!screen.handed) continue;
      for (const [field, key] of screen.handed) {
        const differs = [...screen.openers.values()].some((o) => {
          const v = o.fields.get(field);
          return v === undefined || this.handedKey(v) !== key;
        });
        if (!differs) continue;
        this.gaps.push({
          kind: 'opaque_ui',
          file: screen.source.file,
          line: screen.source.line,
          detail: `${this.shortName(field)}: places that open ${screen.className ?? screen.key} hand it different widgets; shown as the first place hands it`,
        });
      }
    }
  }

  /**
   * What picks views on a screen, found before it is walked: its bars (a
   * profile's `screens.tabs` rule with `tabs`) and the taps that set a field or a controller to a
   * constant (`setState(() => _i = 1)`, `_pages.animateToPage(1)`), through the app's components.
   * A field counts once two taps set it to different values: one button setting `_loading` is a
   * condition, not a picker.
   */
  private async findPickers(screen: Screen): Promise<Picker[]> {
    const bars: Picker[] = [];
    const taps: { key: string; value: string; tab: Invoke }[] = [];
    const seen = new Set<string>();
    const visit = async (node: Ncm, depth: number): Promise<void> => {
      if (depth > 32) return;
      for (const { node: n } of this.settled(expandAll(node))) {
        if (n.t === 'list') for (const i of n.items) await visit(i, depth + 1);
        if (n.t === 'closure') for (const r of n.returns) await visit(r, depth + 1);
        if (n.t === 'repeat') await visit(n.item, depth + 1);
        if (n.t !== 'invoke') continue;
        // A call that returns no widget (`Navigator.push(…)`) shows nothing here.
        if (n.type !== undefined) {
          if (!(await this.isWidgetType(n.type))) continue;
          if (n.receiver) await visit(n.receiver, depth + 1);
          for (const a of Object.values(n.args)) await visit(a, depth + 1);
          continue;
        }
        const place = `${n.span.file}:${n.span.line}`;
        const rule = matchRules(this.book, n, this.types, 'screens.tabs').find(
          (r) => pathsOf(r, 'tabs').length > 0,
        );
        if (rule) {
          if (!seen.has(place)) {
            seen.add(place);
            const bar = await this.barOf(rule, n);
            if (bar) bars.push(bar);
          }
          continue;
        }
        const role = matchRules(this.book, n, this.types, 'roles.').find(
          (r) => pathsOf(r, 'handler').length > 0,
        );
        const handler = role && readFirst(n, pathsOf(role, 'handler'), this.text)[0]?.node;
        if (handler?.t === 'closure' && !seen.has(place)) {
          seen.add(place);
          for (const p of await this.picks(handler, bindingsOf(handler), 0))
            if (p.value !== undefined) taps.push({ key: p.key, value: p.value, tab: n });
        }
        // Not into another screen (a tab body): its pickers are its own.
        const other = this.screens.get(n.symbol);
        const d =
          this.isApp(n.symbol) && n.decl && (other === undefined || other === screen)
            ? await this.declaration(n.symbol)
            : undefined;
        const tree = d && n.decl ? await this.q.uiTree(n.decl) : null;
        if (d && tree) await visit(bind(tree, bindArgs(n, d)), depth + 1);
        // Not into what a tap runs: the screens it opens have pickers of their own.
        else for (const a of Object.values(n.args)) if (a !== handler) await visit(a, depth + 1);
      }
    };
    if (screen.tree) await visit(bind(screen.tree, screen.bindings), 0);
    const byKey = new Map<string, { tab: Invoke; value: string }[]>();
    for (const t of taps) byKey.set(t.key, [...(byKey.get(t.key) ?? []), t]);
    const tapPickers: Picker[] = [...byKey]
      .filter(([key, list]) => key.startsWith('c:') || new Set(list.map((t) => t.value)).size > 1)
      .map(([key, choices]) => ({ key, choices, bar: undefined }));
    return [...bars, ...tapPickers];
  }

  /** A bar's choices, each worth its value or position, and the key it picks views by. */
  private async barOf(rule: Rule, node: Invoke): Promise<Picker | undefined> {
    const tabs = readFirst(node, pathsOf(rule, 'tabs'), this.text)[0]?.node;
    if (!tabs) return undefined;
    const choices: Picker['choices'] = [];
    const shown = this.settled(expandAll(tabs));
    const map = shown.length === 1 && shown[0]?.node.t === 'map' ? shown[0].node : undefined;
    if (map) {
      for (const e of map.entries) {
        const value = valueKey(e.key);
        if (e.value.t === 'invoke' && value !== undefined) choices.push({ tab: e.value, value });
      }
    } else {
      const list: Invoke[] = [];
      await this.collectTabs(tabs, list, 0);
      for (const [i, tab] of list.entries()) {
        // A choice's own argument, as written: a constant keeps its name (`Layout.list`).
        const arg = pathsOf(rule, 'value')[0]?.match(/^arg\.(\w+)$/)?.[1];
        const v = arg === undefined ? undefined : tab.args[arg];
        choices.push({ tab, value: (v && valueKey(v)) ?? `v:${i}` });
      }
    }
    let key: string | undefined;
    const c = readFirst(node, pathsOf(rule, 'controller'), this.text)[0]?.node;
    if (c?.t === 'expr') key = `c:${c.symbol ?? c.source}`;
    const h = readFirst(node, pathsOf(rule, 'handler'), this.text)[0]?.node;
    if (!key && h?.t === 'closure')
      key = (await this.picks(h, bindingsOf(h), 0)).find((p) => p.key.startsWith('f:'))?.key;
    if (!key && pathsOf(rule, 'views').length) key = `self:${node.span.file}:${node.span.line}`;
    // A bar with no handler, controller or views (`DefaultTabController`): its views by order.
    return { key: key ?? 'default', choices, bar: node };
  }

  /**
   * What a handler sets that can pick a view: app fields it writes (`f:<field>`) and controllers
   * it moves (`c:<controller>`), each with the value when it is a constant. Through closures it
   * runs (`setState(() => …)`) and the app's own methods, with their arguments in place.
   */
  private async picks(
    handler: Ncm,
    b: Bindings,
    depth: number,
  ): Promise<{ key: string; value: string | undefined }[]> {
    const handle = handler.t === 'closure' ? handler.handle : undefined;
    if (!handle || depth > 3) return [];
    const out: { key: string; value: string | undefined }[] = [];
    for (const c of await this.q.calls(handle)) {
      const call = bindInvoke(c.call, b);
      if (c.set) {
        if (this.isApp(call.symbol) && call.args.value)
          out.push({ key: `f:${call.symbol}`, value: onlyValueKey(this, call.args.value) });
        continue;
      }
      const rule = matchRules(this.book, call, this.types, 'effects.tab')[0];
      if (rule) {
        const r = readFirst(call, pathsOf(rule, 'controller'), this.text)[0]?.node;
        const i = readFirst(call, pathsOf(rule, 'index'), this.text)[0]?.node;
        if (r?.t === 'expr')
          out.push({ key: `c:${r.symbol ?? r.source}`, value: i && onlyValueKey(this, i) });
        continue;
      }
      for (const a of Object.values(call.args))
        if (a.t === 'closure')
          out.push(...(await this.picks(a, merge(b, bindingsOf(a)), depth + 1)));
      const d =
        this.isApp(call.symbol) && call.decl ? await this.declaration(call.symbol) : undefined;
      if (d && (d.kind === 'method' || d.kind === 'function')) {
        const params = bindArgs(call, d).params;
        const inner = { fields: b.fields, params };
        for (const sub of await this.q.calls(d.decl)) {
          const sc = bindInvoke(sub.call, inner);
          const tab = matchRules(this.book, sc, this.types, 'effects.tab')[0];
          if (sub.set && this.isApp(sc.symbol) && sc.args.value)
            out.push({ key: `f:${sc.symbol}`, value: onlyValueKey(this, sc.args.value) });
          else if (tab) {
            const r = readFirst(sc, pathsOf(tab, 'controller'), this.text)[0]?.node;
            const i = readFirst(sc, pathsOf(tab, 'index'), this.text)[0]?.node;
            if (r?.t === 'expr')
              out.push({ key: `c:${r.symbol ?? r.source}`, value: i && onlyValueKey(this, i) });
          }
        }
      }
    }
    return out;
  }

  private readonly pageTabs = new Map<Screen, PageTabs>();

  /** Where each picked view is, by the key that picks it and its value (for taps' effects). */
  private readonly pickTargets = new Map<string, Map<string, Screen>>();

  /**
   * A switcher on the screen being walked: a profile view widget (`TabBarView`, `PageView`,
   * `IndexedStack`, `CupertinoTabScaffold`), or a test on a field a picker sets (`switch
   * (_layout) {…}`). Noted once per place (a phone and a wide layout build the same one, keeping
   * the conditions both share); its views are walked as tab screens once paired. False when it
   * is no switcher here: walked as usual.
   */
  private noteSwitcher(node: Ncm, screen: Screen, at: WalkAt): boolean {
    const found = this.pageTabs.get(screen);
    if (!found) return false;
    let key: string | undefined;
    let views: { value: string | undefined; view: Ncm }[] | undefined;
    let ownBar: Picker | undefined;
    if (node.t === 'conditional') {
      const chain = switchChain(node);
      if (!chain || !found.pickers.some((p) => p.key === chain.key)) return false;
      ({ key, views } = chain);
    } else if (node.t === 'invoke') {
      const rule = matchRules(this.book, node, this.types, 'screens.tabs').find(
        (r) => pathsOf(r, 'views').length > 0,
      );
      if (!rule) return false;
      let raw = readFirst(node, pathsOf(rule, 'views'), this.text)[0]?.node;
      // A builder of views (`tabBuilder: (context, index) => …`): what it returns.
      if (raw?.t === 'closure' && raw.returns.length === 1) raw = raw.returns[0];
      if (!raw) return false;
      // Views picked by a test on the index (`switch (index) { 0 => …, _ => … }`), else a list.
      const chain = raw.t === 'conditional' ? switchChain(raw, true) : undefined;
      views =
        chain?.views ??
        this.settled(expandAll(raw))
          .flatMap(({ node: n }) => (n.t === 'list' ? n.items : [n]))
          .map((view, i) => ({ value: `v:${i}`, view }));
      const c = readFirst(node, pathsOf(rule, 'controller'), this.text)[0]?.node;
      const i = readFirst(node, pathsOf(rule, 'index'), this.text)[0]?.node;
      if (c?.t === 'expr') key = `c:${c.symbol ?? c.source}`;
      else if (i?.t === 'expr' && i.symbol) key = `f:${i.symbol}`;
      else if (pathsOf(rule, 'tabs').length) {
        key = `self:${node.span.file}:${node.span.line}`;
        ownBar = found.pickers.find((p) => p.key === key);
      } else key = 'default';
      if (!ownBar && !found.pickers.some((p) => p.key === key)) return false;
    } else return false;
    const span = node.span;
    const same = found.views.find(
      (v) => v.span.file === span.file && v.span.line === span.line && v.key === key,
    );
    if (same) {
      const k = (g: WalkAt['gates'][number]) => JSON.stringify(g);
      const here = new Set(at.gates.map(k));
      same.at = { ...same.at, gates: same.at.gates.filter((g) => here.has(k(g))) };
      return true;
    }
    found.views.push({ span, key, views, at, node });
    return true;
  }

  /**
   * Pairs a screen's switchers with what picks them: each view a `tab` screen, each
   * choice of a bar a `tab` action on the page leading to it; a tap that picks a view leads there
   * through its effects. A bar no switcher shows, or whose choices and views don't match, is a
   * gap, its views part of the page.
   */
  private async pairPageTabs(screen: Screen): Promise<void> {
    const found = this.pageTabs.get(screen);
    if (!found) return;
    this.pageTabs.delete(screen);
    const used = new Set<Picker>();
    for (const view of found.views) {
      const picker = found.pickers.find((p) => p.key === view.key && !used.has(p));
      if (!picker) continue;
      used.add(picker);
      const fallback = view.views.find((v) => v.value === undefined);
      const pairs = picker.choices.map((c) => ({
        choice: c,
        view: view.views.find((v) => v.value === c.value) ?? fallback,
      }));
      const unpicked = view.views.filter(
        (v) => v.value !== undefined && !picker.choices.some((c) => c.value === v.value),
      );
      // Taps whose values all show the same view pick nothing (`_files == null ? loading :
      // List(…)` with taps setting `true` and `false`): the views are part of the page.
      // The switcher is walked as it is, each side under its test (this screen's pickers are
      // done, so it is not taken for a switcher again).
      if (!picker.bar && new Set(pairs.map((p) => p.view)).size < 2) {
        await this.walk(view.node, screen, view.at);
        continue;
      }
      if (picker.bar && (pairs.some((p) => !p.view) || unpicked.length)) {
        this.gaps.push({
          kind: 'opaque_ui',
          file: picker.bar.span.file,
          line: picker.bar.span.line,
          detail: `${picker.choices.length} tabs for ${view.views.length} views`,
        });
        for (const v of view.views) await this.walk(v.view, screen, view.at);
        continue;
      }
      const targets = this.pickTargets.get(view.key) ?? new Map<string, Screen>();
      this.pickTargets.set(view.key, targets);
      for (const { choice, view: v } of pairs) {
        if (!v) continue;
        const target = this.tabView(
          v.view,
          view.views.indexOf(v),
          choice.tab,
          screen,
          view.at.bindings,
        );
        targets.set(choice.value, target);
        if (picker.bar)
          this.sections.push({
            tab: choice.tab,
            screen: target,
            site: choice.tab.span,
            owner: screen,
          });
      }
      // A view no tap reaches (a page only swiped to) is still part of the page.
      for (const v of unpicked) await this.walk(v.view, screen, view.at);
    }
    for (const p of found.pickers)
      if (p.bar && !used.has(p))
        this.gaps.push({
          kind: 'opaque_ui',
          file: p.bar.span.file,
          line: p.bar.span.line,
          detail: `${p.choices.length} choices that pick no views found`,
        });
  }

  /**
   * The tab screen a tab view is: the app's widget class it shows (`_ReleaseQueue(…)`, with the
   * page's arguments in place), else the UI built in place, named after its page and tab.
   */
  private tabView(
    view: Ncm,
    index: number,
    tab: Invoke,
    owner: Screen,
    bindings: Bindings,
  ): Screen {
    const shown = this.settled(expandAll(view));
    const only = shown.length === 1 && shown[0] ? shown[0].node : view;
    const d =
      only.t === 'invoke' && only.type === undefined ? this.decls.get(only.symbol) : undefined;
    if (d && only.t === 'invoke' && d.kind === 'class' && d.supertypes.includes(WIDGET)) {
      const known = this.screens.get(d.symbol);
      if (known) {
        known.shownAs.add('tab');
        return known;
      }
      const className = d.symbol.slice(d.symbol.indexOf('#') + 1);
      const s = this.newScreen(
        d.symbol,
        only,
        bindings,
        { file: d.span.file, line: d.span.line, symbol: className },
        className,
      );
      s.shownAs.add('tab');
      this.screens.set(d.symbol, s);
      return s;
    }
    const span = 'span' in only && only.span ? only.span : tab.span;
    const key = `tabview:${span.file}:${span.line}:${index}`;
    let s = this.screens.get(key);
    if (!s) {
      const symbol = this.symbolAt(span.file, span.line);
      s = this.newScreen(key, only, bindings, {
        file: span.file,
        line: span.line,
        ...(symbol ? { symbol } : {}),
      });
      s.tabOf = { owner, tab };
      s.shownAs.add('tab');
      this.screens.set(key, s);
    }
    return s;
  }

  private inventoryItems: InventoryItem[] = [];
  private code: CodeIndex = { declarations: [], edges: [] };

  /** Everything the app's code can show, reached or not. */
  async takeInventory(): Promise<void> {
    this.inventoryItems = await inventory({
      query: this.q,
      book: this.book,
      types: this.types,
      text: this.text,
      files: new Map([...this.byFile].filter(([file]) => !this.generated.has(file))),
      symbolAt: (file, line) => this.symbolAt(file, line),
      shownFacts: new Set(
        [...this.used.values()]
          .filter((s) => s.source.file.endsWith('.dart'))
          .map((s) => `${s.source.file}:${s.source.line}`),
      ),
    });
  }

  /**
   * Taps on a screen class that call a function the class was handed (`onOk()` in a dialog
   * class), now that every place that opens the class is known. When every place
   * hands the same function, its effects are the tap's; when every place hands none, the call
   * does nothing. Otherwise which one runs depends on where the screen was opened from: a
   * missing effect and a gap naming each place, never an effect from each. True when there was
   * something to follow (it may open screens still to walk).
   */
  async followHandedIn(): Promise<boolean> {
    const items = this.handedIn.splice(0);
    for (const item of items) {
      const action = item.trace.action;
      if (!action) continue;
      const values = this.handedValues(item.field, new Set());
      const first = values[0]?.value;
      const isNull = (v: Ncm | undefined) =>
        v === undefined || (v.t === 'literal' && v.value === null);
      if (
        first?.t === 'closure' &&
        values.every(({ value: v }) => v?.t === 'closure' && v.handle === first.handle)
      ) {
        const out: Effect[] = [];
        await this.traceHanded(first, {
          ...item.trace,
          out,
          seen: new Set(),
          bound: new Map(item.trace.bound),
          limits: { left: this.budget },
          depth: item.trace.depth + 1,
        });
        for (const e of out) this.emitEffect(action.id, e, action.screen);
        continue;
      }
      if (values.length > 0 && values.every(({ value }) => isNull(value))) continue;
      const node = this.nodes.get(action.id) as Fact<'action'> | undefined;
      if (!node || node.unresolved?.some((u) => u.part === 'effect')) continue;
      node.unresolved = sortParts([
        ...(node.unresolved ?? []),
        { part: 'effect', reason: 'runtime_value', symbol: item.field },
      ]);
      // Where each function was written: a method by name, a closure by its place.
      const places = [
        ...new Set(
          values.map(({ value: v, site }) => {
            if (v?.t !== 'closure') return `${site.file}:${site.line}`;
            if (v.symbol) return this.shortName(v.symbol);
            return v.handle.replace(/^closure:/, '').replace(/:\d+$/, '');
          }),
        ),
      ].sort();
      this.gaps.push({
        kind: 'unresolved_effect',
        file: item.at.file,
        line: item.at.line,
        detail:
          `handed-in function: ${item.field}` +
          (places.length ? `; handed in: ${places.join(', ')}` : ''),
      });
    }
    return items.length > 0;
  }

  /**
   * What a place that creates a screen class hands it (`ConfirmBox(onOk: …)` in a dialog, a tab
   * page in a shell's list), for the callbacks its taps call. One helper may open it
   * with different functions (`_pick(onPick)`), so places are kept by place and values.
   */
  private noteOpener(
    screen: Screen,
    v: Invoke,
    d: Declaration,
    at: { file: string; line: number },
  ): void {
    if (screen.key !== v.symbol) return;
    const fields = bindArgs(v, d).fields;
    const values = [...fields].map(([k, f]) => `${k}=${f.t === 'closure' ? f.handle : f.t}`);
    screen.openers.set(`${at.file}:${at.line}|${values.sort().join(',')}`, {
      fields,
      site: { file: at.file, line: at.line },
    });
  }

  /**
   * Traces a function handed in. A method torn off (`onClear: _reset`) is entered by the walk:
   * the code index can't see what a field holds, so it says so here.
   */
  private async traceHanded(closure: Extract<Ncm, { t: 'closure' }>, t: Trace): Promise<void> {
    if (closure.symbol && t.action)
      this.noteSymbol(this.shortName(closure.symbol), t.action.screen.key);
    // What the caller handed is the tap's handler too, for the functions it reaches (a
    // component's button calling `widget.onPressed!()` has no other).
    if (t.action) this.rememberHandler(t.action.id, closure);
    await this.trace(closure, t);
  }

  /** A field of the screen class itself (`ConfirmBox.onOk` on `ConfirmBox`). */
  private screenField(symbol: string | undefined, screen: Screen | undefined): boolean {
    return (
      symbol !== undefined &&
      screen?.key === symbol.slice(0, symbol.lastIndexOf('.')) &&
      this.decls.get(symbol)?.kind === 'field'
    );
  }

  /**
   * What each place that opens a screen class hands one of its fields, in place order. A place
   * that hands on a field its own screen class was handed (`goToPage: widget.goToPage`) stands
   * for what that screen's openers hand it, when it has any.
   */
  private handedValues(
    field: string,
    seen: Set<string>,
  ): { value: Ncm | undefined; site: { file: string; line: number } }[] {
    const screen = this.screens.get(field.slice(0, field.lastIndexOf('.')));
    const openers = [...(screen?.openers.values() ?? [])].sort((a, b) =>
      a.site.file === b.site.file ? a.site.line - b.site.line : a.site.file < b.site.file ? -1 : 1,
    );
    return openers.flatMap(({ fields, site }) => {
      const value = fields.get(field);
      const next = value?.t === 'expr' ? value.symbol : undefined;
      const onward =
        next &&
        !seen.has(next) &&
        this.decls.get(next)?.kind === 'field' &&
        (this.screens.get(next.slice(0, next.lastIndexOf('.')))?.openers.size ?? 0) > 0;
      return onward ? this.handedValues(next, new Set(seen).add(field)) : [{ value, site }];
    });
  }

  /**
   * Inventory items the walk didn't explain, linked backwards to a tap, a lifecycle method or a
   * build. A proven call is traced with the walk's own effect rules. The place is what
   * makes the helper's line explained when the fact was recorded at the call.
   */
  async linkUnreached(): Promise<void> {
    const reached = new Map<string, string[]>();
    for (const [symbol, keys] of this.reachedOn) reached.set(symbol, [...keys]);
    const linked = new Set<string>();
    for (const item of this.inventoryItems) {
      if (!['dialog', 'sheet', 'drawer', 'message', 'navigate'].includes(item.kind)) continue;
      if (this.hit(item.file, item.line)) continue;
      const steps = linkPaths(item.symbol, this.code.edges, reached);
      const keys = new Set<string>();
      for (const step of steps) {
        const grew = await this.traceLink(step);
        if (!grew) continue;
        for (const key of step.screens) keys.add(key);
        const key = [...step.screens].sort()[0];
        if (key) this.noteSymbol(step.entry, key);
      }
      if (keys.size === 0) continue;
      const place = `${item.file}:${item.line}:${item.symbol}`;
      if (linked.has(place)) continue;
      linked.add(place);
      const sorted = [...keys].sort();
      const key = sorted[0];
      if (key) this.noteSymbol(item.symbol, key);
      this.linked.push({
        file: item.file,
        line: item.line,
        symbol: item.symbol,
        keys: sorted,
      });
    }
  }

  /** A fact or an effect already recorded at this line. */
  private hit(file: string, line: number): boolean {
    for (const screen of this.screens.values()) {
      if (screen.source.file === file && screen.source.line === line) return true;
    }
    for (const node of this.nodes.values()) {
      if (node.source.file === file && node.source.line === line) return true;
    }
    for (const pending of this.pendingEffects) {
      const at = pending.effect.message?.at ?? pending.effect.site;
      if (at.file === file && at.line === line) return true;
    }
    return false;
  }

  /** Traces one proven step. True when it recorded an effect. */
  private async traceLink(step: {
    entry: string;
    at?: { file: string; line: number };
    screens: readonly string[];
  }): Promise<boolean> {
    const decl = this.declNamed(step.entry);
    if (!decl) return false;
    const calls = await this.callsIn(decl);
    const at = step.at;
    const chosen = at
      ? calls.filter(
          (found) => found.call.call.span.file === at.file && found.call.call.span.line === at.line,
        )
      : calls;
    const action = chosen
      .map((found) => this.actions.get(found.handle) ?? this.actions.get(step.entry))
      .find((found) => found !== undefined);
    // No action called it. Attaching the effect to the screen would name a screen as a tap.
    if (!action) return false;
    // The walk already followed this handler. The fact is at the call; the place explains the
    // helper. Tracing it again would record a second screen.
    if (this.pendingEffects.some((pending) => pending.actionId === action.id)) return true;
    const before = this.pendingEffects.length;
    for (const found of chosen) {
      const out: Effect[] = [];
      await this.call(found.call, {
        b: NO_BINDINGS,
        when: [],
        stateTypes: [],
        inCatch: found.call.in_catch === true,
        seen: new Set(),
        out,
        depth: 0,
        touched: new Map(),
        listener: false,
        bound: new Map(),
      });
      for (const effect of out) this.emitEffect(action.id, effect, action.screen);
    }
    return this.pendingEffects.length > before;
  }

  private declNamed(symbol: string): Declaration | undefined {
    return (
      this.decls.get(appSymbol(this.pkg, symbol)) ??
      [...this.decls.values()].find((d) => this.shortName(d.symbol) === symbol)
    );
  }

  /** The calls a declaration makes, including the closures in its tree. Cached. */
  private callsIn(decl: Declaration): Promise<{ call: Call; handle: string }[]> {
    const cached = this.callsCache.get(decl.decl);
    if (cached) return cached;
    const pending = this.collectCalls(decl);
    this.callsCache.set(decl.decl, pending);
    return pending;
  }

  private readonly callsCache = new Map<string, Promise<{ call: Call; handle: string }[]>>();

  private async collectCalls(decl: Declaration): Promise<{ call: Call; handle: string }[]> {
    const out: { call: Call; handle: string }[] = [];
    const seen = new Set<string>();
    const add = async (handle: string): Promise<void> => {
      if (seen.has(handle)) return;
      seen.add(handle);
      for (const call of await this.q.calls(handle)) out.push({ call, handle });
    };
    await add(decl.decl);
    const tree = decl.kind === 'constructor' ? null : await this.q.uiTree(decl.decl);
    const walk = async (node: Ncm): Promise<void> => {
      switch (node.t) {
        case 'closure':
          await add(node.handle);
          for (const value of node.returns) await walk(value);
          return;
        case 'invoke':
          if (node.receiver) await walk(node.receiver);
          for (const arg of Object.values(node.args)) await walk(arg);
          return;
        case 'conditional':
          await walk(node.then);
          if (node.else) await walk(node.else);
          return;
        case 'list':
          for (const item of node.items) await walk(item);
          return;
        case 'const':
          await walk(node.value);
          return;
        default:
          return;
      }
    };
    if (tree) await walk(tree);
    return out;
  }

  /** Places in code that runs that create each screen, by screen id. */
  private readonly openedAt = new Map<string, { symbol: string; file: string; line: number }[]>();

  /**
   * Where code the app can run creates each screen, so an orphan's gap tells "no opener found"
   * from "Helpwright lost the trail". A place is a creation of the screen's class, or of a
   * route class that stands for it, in a live declaration, but not the route table entry that
   * registers it. A screen registered under a route is opened by a live navigate call that
   * names the route; when a live call's route can't be read, the registration is kept as the
   * place, since that call may open it.
   */
  async noteOpenedAt(): Promise<void> {
    const supertypes = new Map<string, string[]>();
    for (const d of this.decls.values()) {
      const sups = d.supertypes.filter((s) => this.isApp(s)).map((s) => this.shortName(s));
      if (sups.length > 0) supertypes.set(this.shortName(d.symbol), sups);
    }
    const live = liveDeclarations(this.code, supertypes);
    const kinds = new Map(this.code.declarations.map((d) => [d.symbol, d.kind]));

    const named = new Map<string, { symbol: string; file: string; line: number }[]>();
    let unread = false;
    for (const item of this.inventoryItems) {
      if (item.kind !== 'navigate' || !live.has(item.symbol)) continue;
      const decl = this.declNamed(item.symbol);
      if (!decl) continue;
      for (const { call } of await this.callsIn(decl)) {
        const span = call.call.span;
        if (span.file !== item.file || span.line !== item.line) continue;
        for (const rule of matchRules(this.book, call.call, this.types, 'effects.navigate')) {
          for (const key of ['route', 'name']) {
            for (const v of readFirst(call.call, pathsOf(rule, key), this.text)) {
              const screen =
                key === 'route' ? await this.routeScreen(v.node) : await this.namedScreen(v.node);
              if (!screen) {
                unread = true;
                continue;
              }
              const list = named.get(screen.key) ?? [];
              list.push({ symbol: item.symbol, file: item.file, line: item.line });
              named.set(screen.key, list);
            }
          }
        }
      }
    }

    const byTarget = new Map<string, CodeEdge[]>();
    for (const e of this.code.edges) {
      if (e.kind !== 'construct' && e.kind !== 'tear_off') continue;
      if (!live.has(e.from) || this.routeTargets.has(`${e.file}:${e.line}`)) continue;
      byTarget.set(e.to, [...(byTarget.get(e.to) ?? []), e]);
    }
    const standsFor = new Map<string, string[]>();
    for (const [route, key] of this.aliases) {
      standsFor.set(key, [...(standsFor.get(key) ?? []), this.shortName(route)]);
    }
    for (const screen of this.screens.values()) {
      if (screen.entry || !screen.id) continue;
      const places: { symbol: string; file: string; line: number }[] = [];
      if (screen.key.includes('#')) {
        const classes = new Set([this.shortName(screen.key), ...(standsFor.get(screen.key) ?? [])]);
        for (const [to, edges] of byTarget) {
          const dot = to.indexOf('.');
          const made =
            classes.has(to) ||
            (dot > 0 && classes.has(to.slice(0, dot)) && kinds.get(to) === 'constructor');
          if (!made) continue;
          for (const e of edges) places.push({ symbol: e.from, file: e.file, line: e.line });
        }
      } else if (screen.source.symbol && live.has(screen.source.symbol)) {
        // Built in place (a dialog, a tab view): where it is built.
        places.push({ symbol: screen.source.symbol, ...screen.source });
      }
      places.push(...(named.get(screen.key) ?? []));
      // An effect the walk recorded in code that runs (a tap on another orphan screen).
      for (const edge of this.edges) {
        const at = edge.source;
        if (edge.to !== screen.id || !at?.symbol || !live.has(at.symbol)) continue;
        places.push({ symbol: at.symbol, file: at.file, line: at.line });
      }
      if (places.length === 0 && unread && screen.routes.size > 0) {
        for (const route of [...screen.routes].sort()) {
          const at = this.routeSites.get(route);
          const symbol = at && this.symbolAt(at.file, at.line);
          if (at && symbol) places.push({ symbol, file: at.file, line: at.line });
        }
      }
      const unique = [
        ...new Map(places.map((p) => [`${p.file}\0${p.line}\0${p.symbol}`, p])).values(),
      ].sort(
        (a, b) =>
          (a.file < b.file ? -1 : a.file > b.file ? 1 : 0) ||
          a.line - b.line ||
          (a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0),
      );
      if (unique.length > 0) this.openedAt.set(screen.id, unique.slice(0, 5));
    }
  }

  /** Declarations and calls in the app's own code. Not facts. */
  async takeCodeIndex(): Promise<void> {
    this.code = await codeIndex({
      query: this.q,
      files: this.byFile,
      symbolAt: (file, line) => this.symbolAt(file, line),
    });
  }

  /** One of an action's handlers. A value known only at runtime has no body to follow. */
  private rememberHandler(actionId: string, handler: Ncm): void {
    if (handler.t !== 'closure') return;
    const list = this.handlerNodes.get(actionId) ?? [];
    const key = handler.symbol ?? handler.handle;
    if (list.some((h) => h.t === 'closure' && (h.symbol ?? h.handle) === key)) return;
    list.push(handler);
    this.handlerNodes.set(actionId, list);
  }

  /**
   * The app functions a handler reaches. A tear-off starts at that function.
   * An inline closure starts at the app functions its body calls: the index attributes
   * those calls to the enclosing method, which every button on the screen shares.
   */
  private async handlerSeeds(handler: Ncm): Promise<string[]> {
    if (handler.t !== 'closure') return [];
    if (handler.symbol && this.isApp(handler.symbol)) return [this.shortName(handler.symbol)];
    const seeds: string[] = [];
    for (const call of await this.q.calls(handler.decl ?? handler.handle)) {
      if (call.set || !this.isApp(call.call.symbol)) continue;
      seeds.push(this.shortName(call.call.symbol));
    }
    return seeds;
  }

  /**
   * Writes `reaches` on each action. Widget classes, their constructors and `build` are
   * left out: they are the screen, and the dialog a handler opens is already a screen.
   */
  async noteReaches(): Promise<void> {
    const byShort = new Map<string, Declaration>();
    for (const decl of this.decls.values()) {
      const name = this.shortName(decl.symbol);
      if (!byShort.has(name)) byShort.set(name, decl);
    }
    const widgetOwners = new Set<string>();
    for (const decl of this.code.declarations) {
      if (decl.kind !== 'class' && decl.kind !== 'mixin') continue;
      const full = byShort.get(decl.symbol);
      if (full && (await this.isWidgetType(full.symbol))) widgetOwners.add(decl.symbol);
    }
    const hidden = new Set<string>();
    for (const decl of this.code.declarations) {
      if (decl.symbol === 'build' || decl.symbol.endsWith('.build')) {
        hidden.add(decl.symbol);
        continue;
      }
      const dot = decl.symbol.lastIndexOf('.');
      const owner = dot < 0 ? decl.symbol : decl.symbol.slice(0, dot);
      if (!widgetOwners.has(owner)) continue;
      if (decl.kind === 'class' || decl.kind === 'constructor') hidden.add(decl.symbol);
    }
    const skip = (decl: CodeDecl) => hidden.has(decl.symbol);
    for (const id of [...this.handlerNodes.keys()].sort()) {
      const node = this.nodes.get(id);
      if (node?.kind !== 'action') continue;
      const seeds: string[] = [];
      for (const handler of this.handlerNodes.get(id) ?? [])
        seeds.push(...(await this.handlerSeeds(handler)));
      const reaches = functionsReached(seeds, this.code, skip);
      if (reaches.length > 0) node.reaches = reaches;
    }
  }

  /** A declaration the walk entered. `screenKey` is omitted on the way in from `main`. */
  private noteSymbol(symbol: string, screenKey?: string): void {
    const keys = this.reachedOn.get(symbol) ?? new Set<string>();
    if (screenKey) keys.add(screenKey);
    this.reachedOn.set(symbol, keys);
  }

  private noteWalked(node: Ncm, screen: Screen): void {
    if (!('span' in node) || !node.span) return;
    const symbol = this.symbolAt(node.span.file, node.span.line);
    if (symbol) this.noteSymbol(symbol, screen.key);
  }

  private shortName(symbol: string): string {
    return shortSymbol(symbol);
  }

  /** Declarations in a screen or folder `helpwright.yaml` leaves out. */
  private leftOut(): string[] {
    const out = new Set<string>();
    for (const list of this.byFile.values()) {
      for (const d of list) {
        const symbol = this.shortName(d.symbol);
        const owner = nameOf(ownerSymbol(symbol));
        const file = d.span.file;
        if (
          (this.config?.exclude?.paths ?? []).some((glob) => matchesGlob(file, glob)) ||
          isScreenExcluded(this.config, { file, className: owner })
        )
          out.add(symbol);
      }
    }
    return [...out].sort();
  }

  /** A screen helpwright.yaml leaves out: by class or file (`exclude.screens`), or in an excluded folder. */
  private excluded(screen: Screen): boolean {
    const file = screen.source.file;
    return (
      isScreenExcluded(this.config, { file, className: screen.className ?? '' }) ||
      (this.config?.exclude?.paths ?? []).some((glob) => matchesGlob(file, glob))
    );
  }

  private async walk(node: Ncm, screen: Screen, at: WalkAt): Promise<void> {
    if (at.depth > 64 || at.skip?.has(node)) return;
    this.noteWalked(node, screen);
    switch (node.t) {
      case 'conditional': {
        // A test known before the app runs shows only its side (`if (!Flags.beta) return …`).
        const k = this.decided(node.cond);
        if (k !== undefined) {
          const side = k ? node.then : node.else;
          if (side) await this.walk(side, screen, at);
          return;
        }
        // A test on a field the screen's picker sets: the views it picks.
        if (this.noteSwitcher(node, screen, at)) return;
        const facts = (holds: boolean) => conditionsOf(this.book, node.cond, holds, node.source);
        const gate = (holds: boolean) => [
          ...at.gates,
          { facts: facts(holds), file: node.span.file, line: node.span.line },
        ];
        // `field == value` on this side: the view a map lookup or switch shows for it.
        const valuesFor = (holds: boolean): WalkAt['values'] => {
          const eq = fieldEquality(node.cond, holds);
          if (!eq) return at.values;
          const when: When = { cond: node.cond, source: node.source, holds, span: node.span };
          return [...(at.values ?? []), { ...eq, when }];
        };
        await this.walk(node.then, screen, {
          ...at,
          gates: gate(true),
          values: valuesFor(true),
        });
        if (node.else)
          await this.walk(node.else, screen, {
            ...at,
            gates: gate(false),
            values: valuesFor(false),
          });
        return;
      }
      case 'repeat': {
        // A loop over a list known before the app runs is one copy per item. Over a
        // list the app passed into a component, each copy is where its item is written.
        const items = await this.loopItems(node);
        if (!items) return this.walk(node.item, screen, at);
        const passed = originOf(node.source) !== undefined;
        for (const b of items)
          await this.walk(bind(node.item, b), screen, {
            ...at,
            bindings: merge(at.bindings, b),
            item: (passed && itemSite(b)) || at.item,
          });
        return;
      }
      case 'list':
        for (const item of node.items) await this.walk(item, screen, at);
        return;
      case 'closure':
        // A builder (`builder: (context) => …`). Handlers are read by their role, not walked.
        for (const r of node.returns) await this.walk(r, screen, at);
        return;
      case 'opaque':
        this.gaps.push({
          kind: 'opaque_ui',
          file: node.span.file,
          line: node.span.line,
          detail: node.source,
        });
        return;
      case 'invoke':
        await this.readGetter(node);
        await this.walkInvoke(node, screen, at);
        return;
      case 'expr':
        await this.readGetter(node);
        return;
      default:
    }
  }

  private async walkInvoke(node: Invoke, screen: Screen, at: WalkAt): Promise<void> {
    const next = { ...at, depth: at.depth + 1 };
    // A method or function call in a tree is a value, not UI, unless it returns a widget: a
    // wrapper call (`Column(…).animate()`, `w.paddingOnly()`, `buildCard(context)`) shows the
    // widgets it is given and, for the app's own functions, the UI it builds.
    if (node.type !== undefined) {
      if (!(await this.isWidgetType(node.type))) return;
      // The widget it's called on (`this` inside an extension) is shown where the app wrote it.
      if (node.receiver) await this.walk(node.receiver, screen, next);
      if (this.isApp(node.symbol) && node.decl) {
        const d = await this.declaration(node.symbol);
        const tree = d && (await this.q.uiTree(node.decl));
        if (d && tree) {
          const site = this.site({ file: node.span.file, line: node.span.line });
          await this.walk(bind(tree, bindArgs(node, d, site)), screen, {
            ...next,
            site: at.site ?? site,
          });
          return;
        }
      }
      for (const value of Object.values(node.args)) await this.walk(value, screen, next);
      return;
    }

    // The app's own component: walk its tree with the arguments in place.
    if (this.isApp(node.symbol) && node.decl) {
      // Another screen shown inside (a tab body). A screen class this call hands widgets to
      // (`ModalContainer(title:, body: …)`, also opened directly elsewhere) frames this screen's
      // own content: walked here as a component, so the content stays this screen's.
      const target = this.screens.get(node.symbol);
      if (target && target !== screen && !(await this.handsWidgets(node))) {
        this.noteValueScreen(screen, target, at);
        return;
      }
      const d = await this.declaration(node.symbol);
      const tree = d && (await this.q.uiTree(node.decl));
      if (d && tree) {
        // A subclass that only passes arguments up *is* its superclass: exact, not inferred.
        const isSuper =
          tree.t === 'invoke' && this.types.supertypes(node.symbol).includes(tree.symbol);
        const site = this.site({ file: node.span.file, line: node.span.line }, !isSuper);
        const bindings = bindArgs(node, d, site);
        this.noteComponent(screen, node.symbol, tree);
        await this.walk(bind(tree, bindings), screen, { ...next, site: at.site ?? site });
        return;
      }
    }

    // Tabs inside a page: a bar is walked on; a view's children wait for their tabs.
    if (this.noteSwitcher(node, screen, at)) return;
    // A bar's choices are read before the walk; nothing in it is UI of its own.
    if (
      matchRules(this.book, node, this.types, 'screens.tabs').some(
        (r) => pathsOf(r, 'tabs').length || pathsOf(r, 'item').length,
      )
    )
      return;

    // A map: its features and taps are read by the map rules, not walked as widgets.
    const map = matchRules(this.book, node, this.types, 'maps.widgets')[0];
    if (map) {
      this.mapUses.push({ screen, widget: node, rule: map, done: false });
      return;
    }

    for (const r of matchRules(this.book, node, this.types, 'repeats')) {
      for (const v of readFirst(node, pathsOf(r, 'item'), this.text))
        await this.walk(v.node, screen, next);
      return;
    }

    for (const rule of matchRules(this.book, node, this.types, 'state.listeners'))
      await this.addListener(rule, node, screen, at.bindings);

    // A back handler (`PopScope(onPopInvokedWithResult:)`): what it does is the screen's.
    for (const rule of matchRules(this.book, node, this.types, 'triggers.back'))
      for (const h of readFirst(node, pathsOf(rule, 'handler'), this.text))
        this.backHandlers.push({
          screen,
          handler: h.node,
          b: at.bindings,
          ...(typeof rule.attrs.popped === 'number' ? { popped: rule.attrs.popped } : {}),
        });

    const textRule = matchRules(this.book, node, this.types, 'roles.text')[0];
    if (textRule) {
      // Texts shown by a test on one of the app's fields, or a field's own value.
      if (!at.inElement) for (const v of Object.values(node.args)) this.noteShown(v, screen, []);
      // The getters and methods its text reads, before the text is taken (the walk reaches the
      // text's own value only after this widget).
      for (const v of readFirst(node, pathsOf(textRule, 'text'), this.text))
        await this.readGetter(v.node);
      this.noteText(textRule, node, screen, at.gates);
    }

    const role = matchRules(this.book, node, this.types, 'roles.').find(
      (r) => r.kind !== 'roles.text',
    );
    if (role) {
      const kind = role.kind === 'roles.field' ? 'field' : 'action';
      const area = AREA_ROLES.find((r) => role.kind === `roles.${r}`);
      const handlers: [string, string | undefined][] = [
        ['handler', area],
        ...GESTURE_KEYS.map((k): [string, string] => [k, k]),
      ];
      for (const [handlerKey, gesture] of handlers) {
        const handler = readFirst(node, pathsOf(role, handlerKey), this.text)[0]?.node;
        // A button whose handler is null is disabled: still shown, but it does nothing. Another
        // gesture with a null handler isn't there at all.
        if (handlerKey === 'handler' ? kind !== 'field' && handler === undefined : !handler)
          continue;
        if (handlerKey !== 'handler' && handler?.t === 'literal' && handler.value === null)
          continue;
        // Where the app wrote the handler: a test's branches (`on ? f : null`) have no origin of
        // their own, so the whole argument's.
        const arg = pathsOf(role, handlerKey)
          .map((p) => /^arg\.(\w+)$/.exec(p)?.[1])
          .find((a) => a !== undefined && node.args[a] !== undefined);
        const origin =
          handler === undefined
            ? undefined
            : (originOf(handler) ?? (arg ? originOf(node.args[arg] as Ncm) : undefined));
        this.elements.push({
          kind,
          role: area ? 'area' : role.kind.slice('roles.'.length),
          rule: role,
          node,
          screen,
          // Built per item of a known list: where that item is written. Else where the app
          // uses the component it is in: two uses are two elements.
          site: at.item ?? origin ?? at.site,
          slot: slotOf(at.slot),
          gates: at.gates,
          bindings: at.bindings,
          component: at.component,
          handlerKey,
          gesture,
        });
        if (kind === 'field') break;
      }
    }

    // A dependency's widget no rule describes: read its code, with the arguments in
    // place, like the app's own components. What it proves is recorded at the app's call site.
    if (!role && node.decl && this.isDependency(node.symbol)) {
      const d = await this.declaration(node.symbol);
      const tree = d && (await this.q.uiTree(node.decl));
      if (d && tree) {
        this.readPackages.add(packageOf(node.symbol));
        // What the app passes in (`child:`) is walked where the app wrote it; the package's
        // tree then adds only its own UI, with the app's values in place.
        for (const [name, value] of Object.entries(node.args)) {
          await this.walk(value, screen, {
            ...next,
            slot: /^\d+$/.test(name) ? at.slot : [...at.slot, name],
          });
        }
        const site = this.site({ file: node.span.file, line: node.span.line });
        await this.walk(bind(tree, bindArgs(node, d, site)), screen, {
          ...next,
          site: at.site ?? site,
          component: at.component ?? node,
          skip: new Set([...(at.skip ?? []), ...Object.values(node.args)]),
        });
        return;
      }
    }

    // Side drawers: screens of their own, not part of this one.
    const drawerArgs = await this.drawersOf(node, screen, at.gates);

    // Keep walking: frame slots, children, builders.
    for (const [name, value] of Object.entries(node.args)) {
      if (
        role &&
        ['handler', ...GESTURE_KEYS].some((k) => pathsOf(role, k).includes(`arg.${name}`))
      )
        continue;
      if (drawerArgs.has(name)) continue;
      await this.walk(value, screen, {
        ...next,
        slot: /^\d+$/.test(name) ? at.slot : [...at.slot, name],
        ...(role ? { inElement: true } : {}),
      });
    }
  }

  // ── elements → nodes ───────────────────────────────────────────────────────────────────────

  private emitted = 0;

  async emitElements(): Promise<void> {
    for (; this.emitted < this.elements.length; this.emitted++) {
      const el = this.elements[this.emitted];
      if (!el) continue;
      const { node, rule, screen } = el;
      const src = el.site ?? { file: node.span.file, line: node.span.line, inferred: false };
      const read = (key: string) =>
        readFirst(node, pathsOf(rule, key === 'handler' ? el.handlerKey : key), this.text);
      const labels = this.settled(read('label'));
      const read0 = labels[0];
      const labelValue = read0 && { ...read0, node: resolveText(this.text, read0.node) };
      const label = labelValue ? textId(this.text, labelValue.node, src) : null;
      const variants = this.labelVariants(labels, src, screen);
      // The handler that does something, when a test picks it (`busy ? null : _send`).
      const firstHandler = read('handler').find(
        (v) => !(v.node.t === 'literal' && v.node.value === null),
      )?.node;
      const icon = iconName(read('icon')[0]?.node);
      // A pulled list or a swiped row needs no name of its own: its screen says where it is.
      const missingLabel =
        label === null && el.role !== 'area'
          ? ((labelValue ? undefined : await this.missingLabel(el)) ??
            unlabeled(this.text, labelValue?.node, icon))
          : undefined;
      const anchor =
        (variants && handlerName(firstHandler, (x) => this.isApp(x))) ||
        (labelValue &&
          keyOf(this.text, labelValue.node) &&
          keyAnchor(keyOf(this.text, labelValue.node) ?? '', this.keyEnds)) ||
        (labelValue && knownText(this.text, labelValue.node)) ||
        widgetKey(node) ||
        handlerName(firstHandler, (x) => this.isApp(x)) ||
        icon ||
        el.role;
      const screenPart = screen.id.slice('screen.'.length);
      const gestureSuffix = el.gesture && el.role !== 'area' ? `_${el.gesture}` : '';
      // One place: where it is recorded and the widget's own code. Two widgets a component
      // builds are recorded at its one use site, but they are two elements.
      const id = this.uniqueId(
        `${el.kind}.${screenPart}.${slug(anchor)}${gestureSuffix}`,
        `${src.file}:${src.line}|${node.span.file}:${node.span.line}`,
      );
      const symbol = this.symbolAt(src.file, src.line);
      const source = {
        file: src.file,
        line: src.line,
        ...(symbol ? { symbol } : {}),
        extractor: `dart/${rule.module}:${rule.kind}`,
        confidence: (el.site?.inferred ? 'inferred' : 'exact') as Confidence,
      };
      if (el.kind === 'field') {
        const rules = await this.validations(id, read('validator')[0]?.node);
        const hint = read('hint')[0];
        const secure = read('secure')[0]?.node;
        const inputType = read('input_type')[0]?.node;
        this.nodes.set(id, {
          id,
          kind: 'field',
          source,
          label,
          ...(hint ? { hint: textId(this.text, hint.node, src) } : {}),
          input_type:
            (inputType &&
              symbolOfNode(inputType) &&
              this.book.inputTypes.get(symbolOfNode(inputType) ?? '')) ||
            'text',
          required: rules.some((r) => r === 'required' || r.startsWith('min_length')),
          secure:
            secure?.t === 'literal'
              ? secure.value === true
              : secure?.t === 'const'
                ? constBool(secure)
                : false,
          ...(el.slot ? { slot: el.slot } : {}),
        });
      } else {
        this.nodes.set(id, {
          id,
          kind: 'action',
          source,
          element: el.role as 'button',
          ...(el.gesture ? { gesture: el.gesture as 'swipe' } : {}),
          label,
          ...(variants ? { label_variants: variants } : {}),
          ...(missingLabel ? { unresolved: [missingLabel] } : {}),
          ...(icon ? { icon } : {}),
          ...(el.slot ? { slot: el.slot } : {}),
          ...(el.role === 'slider' ? this.rangeOf(read) : {}),
        });
      }
      this.edges.push({ from: screen.id, type: 'contains', to: id });
      this.gate(id, el.gates, screen);
      const copies = this.copies.get(id);
      if (copies) copies.push(el);
      else this.copies.set(id, [el]);
      if (el.kind === 'action') {
        // A handler picked by a test (`busy ? null : _send`) is each of its versions, under its
        // test; `null` is the button disabled.
        const handlers = this.settled(read('handler')).filter(
          (v) => !(v.node.t === 'literal' && v.node.value === null),
        );
        const handler = handlers.find((v) => v.node.t === 'expr')?.node;
        // A tap proven, its effect not: the handler is only known at runtime. One
        // the screen class was handed is followed once its openers are known.
        if (handler?.t === 'expr' && !this.screenField(handler.symbol, screen)) {
          const node = this.nodes.get(id) as Fact<'action'>;
          node.unresolved = sortParts([
            ...(node.unresolved ?? []),
            {
              part: 'effect',
              reason: 'runtime_value',
              ...(handler.symbol ? { symbol: handler.symbol } : {}),
            },
          ]);
        }
        if (handlers.length) await this.effectsOf(id, handlers, el.bindings, screen);
      }
    }
  }

  /** A slider's numbers that are constant; none known, no `range`. */
  private rangeOf(read: (key: string) => PathValue[]): { range?: Fact<'action'>['range'] } {
    const range: Record<string, number> = {};
    for (const key of ['min', 'max', 'divisions', 'value'] as const) {
      const values = this.settled(read(key));
      const n = values.length === 1 ? constNumber(values[0]?.node) : undefined;
      if (n !== undefined && (key !== 'divisions' || (Number.isInteger(n) && n > 0)))
        range[key] = n;
    }
    return Object.keys(range).length ? { range } : {};
  }

  /** Each element id → the walks that built it, in walk order. */
  private readonly copies = new Map<string, Element[]>();

  /**
   * One control built more than once: in a phone and a wide layout (`isPhone ? … : …`),
   * or per item of a runtime list. Copies are the same id (one place in code walked twice), or the
   * same widget in code on the same screen with everything but its place equal (label, element,
   * effects, edges). They are one element when the tests they are shown under add up to one set
   * (`mergeShown`: a test with the copy on both sides drops out, a copy needing more tests than
   * another is covered by it); the first id stays. Otherwise each id keeps the tests all its copies
   * share (true of every copy) and the ids stay apart. Runs once effects are final.
   */
  mergeCopies(): void {
    const out = new Map<string, EdgeFact[]>();
    for (const e of this.edges) {
      if (e.type === 'gated_by') continue;
      const list = out.get(e.from);
      if (list) list.push(e);
      else out.set(e.from, [e]);
    }
    const groups = new Map<string, string[]>();
    for (const [id, els] of this.copies) {
      const node = this.nodes.get(id);
      const el = els[0];
      if (!node || !el) continue;
      // Everything but where: ids and sources left out.
      const where = (k: string, v: unknown) =>
        k === 'id' || k === 'from' || k === 'source' ? undefined : v;
      const rest = JSON.stringify(node, where);
      const edges = [...new Set((out.get(id) ?? []).map((e) => JSON.stringify(e, where)))].sort();
      const key = JSON.stringify([
        el.screen.id,
        el.node.span.file,
        el.node.span.line,
        el.handlerKey,
        rest,
        edges,
      ]);
      const ids = groups.get(key);
      if (ids) ids.push(id);
      else groups.set(key, [id]);
    }
    const gatesOf = (ids: string[]) =>
      ids.flatMap((id) => (this.copies.get(id) ?? []).map((el) => ({ id: '', gates: el.gates })));
    const drop = new Set<string>();
    const ungated = new Set<string>();
    const regate = new Map<string, Gate[]>();
    for (const ids of groups.values()) {
      const [first] = ids;
      if (first === undefined) continue;
      const merged = mergeShown(gatesOf(ids));
      const one = merged.length === 1 ? merged[0]?.gates : undefined;
      if (one) {
        regate.set(first, one);
        for (const id of ids.slice(1)) drop.add(id);
        continue;
      }
      for (const id of ids) {
        const own = mergeShown(gatesOf([id]));
        regate.set(id, own.length === 1 ? (own[0]?.gates ?? []) : sharedGates(own));
      }
    }
    const kept = new Map<string, Set<string>>();
    for (const [id, gates] of regate) {
      const el = this.copies.get(id)?.[0];
      if (!el) continue;
      kept.set(
        id,
        new Set(gates.flatMap((g) => g.facts.map((f) => this.conditionId(f, el.screen, g)))),
      );
    }
    this.edges = this.edges.filter((e) => {
      const gone =
        drop.has(e.from) ||
        drop.has(e.to) ||
        (e.type === 'gated_by' && kept.has(e.from) && !kept.get(e.from)?.has(e.to));
      if (gone && e.type === 'gated_by') ungated.add(e.to);
      return !gone;
    });
    for (const id of drop) {
      this.nodes.delete(id);
      this.copies.delete(id);
    }
    // Conditions only the dropped tests used are gone too.
    if (!ungated.size) return;
    const refs = new Set<string>();
    for (const e of this.edges) {
      if (e.type === 'gated_by') refs.add(e.to);
      for (const w of e.when ?? []) refs.add(w);
    }
    const inNodes = JSON.stringify([...this.nodes.values(), ...this.sectionNodes.values()]);
    const unused = [...ungated].filter((c) => !refs.has(c) && !inNodes.includes(`"${c}"`));
    if (!unused.length) return;
    for (const [key, o] of this.opaque) if (unused.includes(o.id)) this.opaque.delete(key);
    this.conditionNodes = this.conditionNodes.filter((c) => !unused.includes(c.id));
  }

  /**
   * A label Helpwright couldn't find: an action inside a dependency's widget whose text
   * the app passes in but which never reaches a text, because it goes to native code. The
   * texts the app passed are kept as candidates, in parameter order; they never become the label.
   */
  private async missingLabel(el: Element): Promise<ActionMissing | undefined> {
    if (!el.component) return undefined;
    const native = findNative(el.node, this.book.native);
    if (!native) return undefined;
    const d = await this.declaration(el.component.symbol);
    const candidates: string[] = [];
    for (const p of d?.params ?? []) {
      const arg = el.component.args[p.index === undefined ? p.name : String(p.index)];
      const text =
        arg && constText(arg) !== undefined ? textId(this.text, arg, el.component.span) : null;
      if (text) candidates.push(text);
    }
    if (candidates.length === 0) return undefined;
    return { part: 'label', reason: 'native_code', symbol: native, candidates };
  }

  // ── forms ──────────────────────────────────────────────────────────────────────────────────

  /**
   * A field's validator: every message it can return is a validation node, with the
   * rule its test means (`fixtures/README.md` § Validation rules). Returns the rules.
   */
  private async validations(fieldId: string, validator: Ncm | undefined): Promise<string[]> {
    if (validator?.t !== 'closure') return [];
    let returns = validator.returns;
    if (returns.length === 0 && validator.decl) {
      const tree = await this.q.uiTree(validator.decl); // a tear-off: the function's result
      returns = tree ? [tree] : [];
    }
    const [, screenPart, anchor] = fieldId.split('.');
    const rules: string[] = [];
    for (const r of returns) {
      for (const { node, when } of expandAll(r)) {
        const text = constText(node);
        if (!text) continue;
        const span =
          (node.t === 'literal' || node.t === 'const' ? node.span : undefined) ?? when.at(-1)?.span;
        if (!span) continue;
        const rule = this.validationRule(when);
        rules.push(rule);
        const id = `validation.${screenPart}.${anchor}_${rule.split(':')[0]}`;
        const symbol = this.symbolAt(span.file, span.line);
        this.nodes.set(id, {
          id,
          kind: 'validation',
          source: {
            file: span.file,
            line: span.line,
            ...(symbol ? { symbol } : {}),
            extractor: 'dart/flutter/core:validation',
            confidence: 'exact',
          },
          rule,
          message: textId(this.text, node, span),
        });
        this.edges.push({ from: fieldId, type: 'validates', to: id });
      }
    }
    return rules;
  }

  /**
   * The rule a validator branch means, from the test that decides it (the innermost one): the
   * outer tests it is on the `else` side of only say that those checks passed.
   */
  private validationRule(when: When[]): string {
    const { required, length } = this.book.validation;
    for (const w of when.slice(-1)) {
      if (condMentions(w.cond, required)) return 'required';
      const c = w.holds ? w.cond : negate(w.cond);
      if (c.op === 'lt' || c.op === 'le' || c.op === 'gt' || c.op === 'ge') {
        const n =
          c.right.t === 'literal' && typeof c.right.value === 'number' ? c.right.value : undefined;
        if (n !== undefined && condMentions({ op: 'test', value: c.left }, length)) {
          if (c.op === 'lt') return `min_length:${n}`;
          if (c.op === 'le') return `min_length:${n + 1}`;
          if (c.op === 'gt') return `max_length:${n}`;
          return `max_length:${n - 1}`;
        }
      }
    }
    return 'custom';
  }

  /**
   * A label picked by a test (`busy ? 'Sending…' : 'Send'`): every version with the
   * conditions it shows under, when there are two or more texts; else undefined.
   */
  private labelVariants(
    labels: PathValue[],
    src: { file: string; line: number },
    screen: Screen,
  ): { label: string; when?: string[] }[] | undefined {
    const out: { label: string; when?: string[] }[] = [];
    for (const v of labels) {
      const id = textId(this.text, resolveText(this.text, v.node), src);
      if (!id) continue;
      const when = [
        ...new Set(
          v.when.flatMap((w) =>
            conditionsOf(this.book, w.cond, w.holds, w.source).map((f) =>
              this.conditionId(f, screen, w.span),
            ),
          ),
        ),
      ].sort();
      const variant = { label: id, ...(when.length ? { when } : {}) };
      if (!out.some((o) => JSON.stringify(o) === JSON.stringify(variant))) out.push(variant);
    }
    return new Set(out.map((o) => o.label)).size > 1 ? out : undefined;
  }

  private readonly takenAt = new Map<string, string>();
  private uniqueId(id: string, at: string): string {
    for (let n = 1; ; n++) {
      const candidate = n === 1 ? id : `${id}_${n}`;
      const seen = this.takenAt.get(candidate);
      if (seen === undefined) {
        this.takenAt.set(candidate, at);
        return candidate;
      }
      if (seen === at) return candidate;
    }
  }

  // ── conditions ─────────────────────────────────────────────────────────────────────────────

  private conditionNodes: {
    fact: CondFact;
    screen: Screen;
    file: string;
    line: number;
    id: string;
  }[] = [];
  /** State checks by value and expression → a placeholder id, made final in `emitConditions`. */
  private readonly stateChecks = new Map<string, string>();

  private conditionId(fact: CondFact, screen: Screen, at: { file: string; line: number }): string {
    if (fact.type === 'state') {
      // Named after what they check (`failed`), two different checks can share a name
      // (`_payment.failed`, `_shipping.failed`): their ids are decided once all are known.
      const key = JSON.stringify([fact.value, fact.expression]);
      let id = this.stateChecks.get(key);
      if (id === undefined) {
        id = `condition.state.__${this.stateChecks.size}`;
        this.claim(id, key);
        this.stateChecks.set(key, id);
      }
      this.conditionNodes.push({ fact, screen, file: at.file, line: at.line, id });
      return id;
    }
    if (fact.type !== 'opaque') {
      const id = `condition.${fact.type}.${fact.value}`;
      this.conditionNodes.push({ fact, screen, file: at.file, line: at.line, id });
      return id;
    }
    // Opaque ones are named per screen later; the same test at the same place is one node.
    const key = `opaque:${screen.key}:${at.file}:${at.line}:${fact.expression}`;
    let entry = this.opaque.get(key);
    if (!entry) {
      // Numbered by a counter, not the map's size: dropped tests shrink the map, and a number
      // still held by a dropped test's users would send them to the next test.
      entry = { id: `condition.opaque.__${this.opaqueCount++}`, fact, screen, at };
      this.claim(entry.id, key);
      this.opaque.set(key, entry);
    }
    return entry.id;
  }

  private opaqueCount = 0;
  private readonly collisions = new Set<string>();
  private readonly claimed = new Map<string, string>();

  /** Gives `id` to `content`; an id given to other content before is a collision. */
  private claim(id: string, content: string): void {
    const seen = this.claimed.get(id);
    if (seen !== undefined && seen !== content) this.collisions.add(id);
    this.claimed.set(id, content);
  }
  private readonly opaque = new Map<
    string,
    { id: string; fact: CondFact; screen: Screen; at: { file: string; line: number } }
  >();

  private gate(id: string, gates: Element['gates'], screen: Screen): void {
    for (const g of gates) {
      for (const fact of g.facts) {
        const cid = this.conditionId(fact, screen, g);
        this.edges.push({
          from: id,
          type: 'gated_by',
          to: cid,
          source: this.edgeSource(g, 'dart/conditions', 'exact'),
        });
      }
    }
  }

  private edgeSource(
    at: { file: string; line: number },
    extractor: string,
    confidence: Confidence,
  ) {
    const symbol = this.symbolAt(at.file, at.line);
    return { file: at.file, line: at.line, ...(symbol ? { symbol } : {}), extractor, confidence };
  }

  // ── effects ────────────────────────────────────────────────────────────────────────────────

  private readonly started = new Set<Screen>();

  /**
   * Screens that move on by themselves: what a stateful screen's `initState` and
   * `didChangeDependencies` do (also through timers and callbacks they set up) is an effect of
   * the screen itself: a `navigates_to` edge from the screen, dialogs and sheets too.
   */
  async screenStarts(): Promise<void> {
    for (const screen of [...this.screens.values()].sort(byKey)) {
      if (this.started.has(screen) || !screen.walked || !screen.className) continue;
      this.started.add(screen);
      const create = this.decls.get(`${screen.key}.createState`);
      if (!create) continue;
      const made = (await this.q.calls(create.decl)).find(
        (c) => this.isApp(c.call.symbol) && this.types.supertypes(c.call.symbol).includes(STATE),
      );
      if (!made) continue;
      const out: Effect[] = [];
      for (const method of ['initState', 'didChangeDependencies']) {
        const d = this.decls.get(`${made.call.symbol}.${method}`);
        if (!d) continue;
        const t: Trace = {
          b: NO_BINDINGS,
          when: [],
          stateTypes: [],
          inCatch: false,
          seen: new Set([d.decl]),
          out,
          depth: 1,
          touched: new Map(),
          listener: false,
          bound: new Map(),
        };
        for (const c of await this.q.calls(d.decl)) await this.call(c, t);
      }
      for (const e of out)
        if (e.target && ['navigate', 'dialog', 'sheet'].includes(e.kind))
          this.emitEffect(screen.id, e, screen);
    }
  }

  /** Back handlers met on each screen's tree, traced once the screen has its id. */
  private readonly backHandlers: {
    screen: Screen;
    handler: Ncm;
    b: Bindings;
    popped?: number;
  }[] = [];
  /** Route redirects and guards, read with the route table; `from: null` is router-wide. */
  private readonly redirects: {
    rule: Rule;
    from: Screen[] | null;
    value: Ncm;
    b: Bindings;
    guard: boolean;
    at: { file: string; line: number };
  }[] = [];
  private appEventsDone = false;

  private freshTrace(out: Effect[], b: Bindings, seen: Set<string>): Trace {
    return {
      b,
      when: [],
      stateTypes: [],
      inCatch: false,
      seen,
      out,
      depth: 1,
      touched: new Map(),
      listener: false,
      bound: new Map(),
    };
  }

  /**
   * The screens the app starts on, in key order: those marked, and the start routes' screens.
   * With no start route given, Flutter's routers start at `/` (`Navigator.defaultRouteName`).
   */
  private entryScreens(): Screen[] {
    const found = new Set([...this.screens.values()].filter((s) => s.entry));
    const started = found.size > 0 || this.initialRoutes.length > 0;
    const initial = started ? this.initialRoutes : this.routes.has('/') ? ['/'] : [];
    for (const route of initial) {
      const key = this.routes.get(route);
      const screen = key ? this.screens.get(key) : undefined;
      if (screen) found.add(screen);
    }
    return [...found].sort(byKey);
  }

  /**
   * A navigation found in a trigger's code, recorded from each screen it starts from. An app
   * event's handler is the app's link or message parsing, a guard's its session checks: every way
   * one reaches a screen is one edge, under only the tests all of them share (their branches and
   * `catch` blocks are no conditions users meet).
   */
  private emitTriggered(from: Screen[], out: Effect[], via: Via): void {
    const opens = out.filter((e) => e.target && ['navigate', 'dialog', 'sheet'].includes(e.kind));
    const merged: Effect[] = [];
    if (via !== 'app_event' && via !== 'redirect') merged.push(...opens);
    else {
      const factKey = (c: CondFact) => JSON.stringify({ ...c, at: undefined });
      const groups = new Map<string, Effect[]>();
      for (const e of opens) {
        const key = `${e.target?.key}|${e.kind}|${e.mode}`;
        groups.set(key, [...(groups.get(key) ?? []), e]);
      }
      for (const [, list] of [...groups].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
        const [first] = list;
        if (!first) continue;
        const shared = first.when.filter((c) =>
          list.every((e) => e.when.some((x) => factKey(x) === factKey(c))),
        );
        merged.push({ ...first, when: shared, conds: [] });
      }
    }
    for (const e of merged)
      for (const screen of from)
        if (e.target !== screen) this.emitEffect(screen.id, { ...e, via }, screen);
  }

  /**
   * Navigation not started by a tap, each kind a `via` on its edges: a screen's back
   * handler (`back`, from the screen); a route's redirect or guard (`redirect`, from the screen
   * it guards, or from the entry screens for a router-wide one); and what `main` starts besides
   * the app (`app_event`, from the entry screens: deep-link, share and notification handlers).
   * A tap's state listeners are traced with the tap (`listener`).
   */
  async triggerEffects(): Promise<void> {
    for (const h of this.backHandlers.splice(0)) {
      const out: Effect[] = [];
      const fn = h.handler;
      // The handler runs on every back gesture; what it does is for when the screen stayed
      // (`didPop` false), so a test on that parameter is decided.
      const popped = fn.t === 'closure' && h.popped !== undefined ? fn.params[h.popped] : undefined;
      if (fn.t === 'closure' && popped !== undefined) {
        const env = bindingsOf(fn);
        const t = this.freshTrace(out, env === NO_BINDINGS ? h.b : env, new Set([fn.handle]));
        for (const c of await this.q.calls(fn.decl ?? fn.handle))
          await this.call({ ...c, conditions: c.conditions.map((x) => stayed(x, popped)) }, t);
      } else await this.trace(fn, this.freshTrace(out, h.b, new Set()));
      this.emitTriggered([h.screen], out, 'back');
    }
    for (const r of this.redirects.splice(0)) {
      const from = r.from ?? this.entryScreens();
      if (!from.length) continue;
      if (r.guard) {
        for (const item of await this.items(bind(r.value, r.b))) {
          const type =
            item.t === 'invoke' || item.t === 'expr' ? (item.type ?? item.symbol) : undefined;
          if (!type) continue;
          const out: Effect[] = [];
          for (const method of [...this.book.guardMethods].sort()) {
            const owner = method.slice(0, method.lastIndexOf('.'));
            if (!this.types.supertypes(type).includes(owner)) continue;
            const d = this.decls.get(`${type}.${method.slice(method.lastIndexOf('.') + 1)}`);
            if (!d) continue;
            const t = this.freshTrace(out, NO_BINDINGS, new Set([d.decl]));
            for (const c of await this.q.calls(d.decl)) await this.call(c, t);
          }
          this.emitTriggered(from, out, 'redirect');
        }
        continue;
      }
      // `redirect: (c, s) => signedIn ? null : '/login'`, or a function torn off
      // (`redirect: _redirect`): each route it can return, under the tests that return it.
      const v = r.value;
      const decl =
        (v.t === 'closure' || v.t === 'expr') && v.decl && v.symbol && this.isApp(v.symbol)
          ? v.decl
          : undefined;
      const returns =
        v.t === 'closure' && v.returns.length
          ? v.returns
          : decl
            ? [await this.q.uiTree(decl)].filter((x): x is Ncm => !!x)
            : [];
      const out: Effect[] = [];
      for (const ret of returns) {
        for (const { node: leaf, when } of expandAll(bind(ret, r.b))) {
          const target = await this.routeScreen(leaf);
          if (!target) continue;
          // Where the route is written in the redirect; a constant's own span is elsewhere.
          const spanOf = (x: Ncm) => (x as { span?: { file: string; line: number } }).span;
          const span = (leaf.t === 'literal' ? spanOf(leaf) : undefined) ?? spanOf(ret) ?? r.at;
          out.push({
            rule: r.rule,
            kind: 'navigate',
            mode: 'replace',
            target,
            when: when.flatMap((w) =>
              conditionsOf(this.book, w.cond, w.holds, w.source).map((f) => ({
                ...f,
                at: { file: w.span.file, line: w.span.line },
              })),
            ),
            stateTypes: [],
            conds: [],
            pathWhen: [],
            site: { file: span.file, line: span.line },
            confidence: 'exact',
          });
        }
      }
      this.emitTriggered(from, out, 'redirect');
    }
    const main = this.entryMain();
    if (!this.appEventsDone && main) {
      const from = this.entryScreens();
      if (!from.length) return;
      this.appEventsDone = true;
      const out: Effect[] = [];
      const t = { ...this.freshTrace(out, NO_BINDINGS, new Set([main.decl])), appOnly: true };
      for (const c of await this.q.calls(main.decl)) await this.call(c, t);
      this.emitTriggered(from, out, 'app_event');
    }
  }

  /** Per screen: every text widget's known text, in walk order, with the tests it's under. */
  private readonly screenTexts = new Map<Screen, { id: string; gates: Element['gates'] }[]>();

  /** A text widget's texts (`Text(busy ? 'Saving…' : 'Save')` is two), for the screen's texts. */
  private noteText(rule: Rule, node: Invoke, screen: Screen, gates: Element['gates']): void {
    let list = this.screenTexts.get(screen);
    if (!list) this.screenTexts.set(screen, (list = []));
    for (const v of readFirst(node, pathsOf(rule, 'text'), this.text)) {
      const id = textId(this.text, resolveText(this.text, v.node), node.span);
      if (!id) continue; // a runtime value: the app's data, not a text it has
      const own = v.when.map((w) => ({
        facts: conditionsOf(this.book, w.cond, w.holds, w.source),
        file: w.span.file,
        line: w.span.line,
      }));
      list.push({ id, gates: [...gates, ...own] });
    }
  }

  /**
   * Each screen's other texts, in walk order: every text it shows that isn't its title
   * or a label, hint or message of what it contains. A text shown on both sides of a test
   * (`wide ? Center(child: body) : body`) doesn't depend on it; one shown also without some of
   * its tests needs only the fewer.
   */
  emitTexts(): void {
    const taken = new Map<string, Set<string>>();
    const take = (screen: string, node: NodeFact | undefined) => {
      if (!node) return;
      let set = taken.get(screen);
      if (!set) taken.set(screen, (set = new Set()));
      const fields = node as unknown as Record<string, unknown>;
      for (const k of TEXT_KEYS) if (typeof fields[k] === 'string') set.add(fields[k]);
      if (node.kind === 'action') for (const v of node.label_variants ?? []) set.add(v.label);
    };
    for (const e of this.edges) if (e.type === 'contains') take(e.from, this.nodes.get(e.to));
    for (const [screen, list] of this.screenTexts) {
      const node = this.nodes.get(screen.id);
      if (node?.kind !== 'screen') continue;
      take(screen.id, node);
      const skip = taken.get(screen.id);
      const texts: NonNullable<Fact<'screen'>['texts']> = [];
      const seen = new Set<string>();
      for (const { id, gates } of mergeShown(list.filter((t) => !skip?.has(t.id)))) {
        const when = [
          ...new Set(gates.flatMap((g) => g.facts.map((f) => this.conditionId(f, screen, g)))),
        ].sort();
        const text = { text: id, ...(when.length ? { when } : {}) };
        const key = JSON.stringify(text);
        if (seen.has(key)) continue;
        seen.add(key);
        texts.push(text);
      }
      if (texts.length) node.texts = texts;
    }
  }

  /** Per screen: texts shown only under tests, and the app fields shown as they are. */
  private readonly shown = new Map<
    Screen,
    { texts: { text: Ncm; under: When[] }[]; fields: Set<string> }
  >();

  private noteShown(n: Ncm, screen: Screen, under: When[], depth = 0): void {
    if (depth > 16) return;
    let entry = this.shown.get(screen);
    if (!entry) this.shown.set(screen, (entry = { texts: [], fields: new Set() }));
    switch (n.t) {
      case 'conditional': {
        // Only a text shown with nothing in its place otherwise (`cond ? 'text' : null`) is
        // revealed; two texts swapping (`busy ? 'Saving…' : 'Save'`) are one text that changes.
        const nothing = (x: Ncm | null | undefined) =>
          x === undefined ||
          x === null ||
          (x.t === 'literal' && (x.value === null || x.value === ''));
        const at = { cond: n.cond, source: n.source, span: n.span };
        if (nothing(n.else))
          this.noteShown(n.then, screen, [...under, { ...at, holds: true }], depth + 1);
        if (n.else && nothing(n.then))
          this.noteShown(n.else, screen, [...under, { ...at, holds: false }], depth + 1);
        return;
      }
      case 'invoke':
        // A translation (`t.form.invalid(name: …)`) is a text; another method call on the value
        // (`message?.trim()`) is not another widget.
        if (under.length && keyOf(this.text, n) !== undefined) {
          entry.texts.push({ text: n, under });
          return;
        }
        if (n.type === undefined) return;
        if (n.receiver) this.noteShown(n.receiver, screen, under, depth + 1);
        return;
      case 'expr':
        // A translation (`t.form.invalid`) is a text, not one of the app's fields.
        if (keyOf(this.text, n) !== undefined) {
          if (under.length) entry.texts.push({ text: n, under });
          return;
        }
        if (n.symbol && this.isApp(n.symbol)) entry.fields.add(n.symbol);
        if (n.notifier) entry.fields.add(n.notifier);
        return;
      default:
        if (under.length && constText(resolveText(this.text, n)) !== undefined)
          entry.texts.push({ text: n, under });
    }
  }

  /**
   * Messages a tap reveals by writing a field: a text the screen shows under a test on
   * that field with nothing in its place otherwise, when the value written passes the test (or
   * may: a value known only at runtime); or, for a field the screen shows as it is, each text the
   * value written can be. An `error` when the tap's other effects need the opposite of the check
   * under which it writes the field (the check failed, so the tap stops); else `info`.
   */
  private async revealed(screen: Screen, out: Effect[]): Promise<Effect[]> {
    const entry = this.shown.get(screen);
    if (!entry) return [];
    const found: Effect[] = [];
    const others = out.filter((e) => e.kind !== 'change' && e.kind !== 'message');
    for (const w of out) {
      if (w.kind !== 'change' || !w.written) continue;
      const field = appSymbol(this.pkg, w.other ?? '');
      const texts: Ncm[] = [];
      for (const { text, under } of entry.texts) {
        const tests = under.filter((u) => condReads(u.cond, field));
        if (!tests.length) continue;
        const b: Bindings = { fields: new Map([[field, w.written]]), params: new Map() };
        const fails = tests.some(
          (u) => constantCond(bindCond(u.cond, b), this.isEnum) === !u.holds,
        );
        if (!fails) texts.push(text);
      }
      if (entry.fields.has(field)) texts.push(...(await this.stringsOf(w.written)));
      if (!texts.length) continue;
      // An error when the tap's other effects need the opposite of the check that writes it.
      const stops = others.some((e) =>
        w.conds.some((c) => e.conds.some((x) => sameCond(x, negate(c)) || sameCond(negate(x), c))),
      );
      for (const text of texts) {
        const at = text.t === 'literal' && text.span ? text.span : w.site;
        const key = keyOf(this.text, text);
        found.push({
          ...w,
          kind: 'message',
          rule: CHANGE_RULE,
          message: {
            type: stops ? 'error' : 'info',
            text: textId(this.text, text, at),
            title: null,
            anchor:
              (key ? keyAnchor(key, this.keyEnds) : textOf(resolveText(this.text, text))) ||
              'message',
            at: { file: at.file, line: at.line },
          },
        });
      }
    }
    return found;
  }

  /**
   * The fields the app's objects in `values` are created with (`Milestone(title: t)` → the
   * `Milestone.title` field gets `t`), each version a decided test leaves.
   */
  private async objectWrites(values: Ncm[]): Promise<{ field: string; value: Ncm }[]> {
    const out: { field: string; value: Ncm }[] = [];
    for (const { node } of this.settled(values.flatMap((v) => expandAll(v)))) {
      if (node.t !== 'invoke' || node.type !== undefined || !this.isApp(node.symbol)) continue;
      const d = await this.declaration(node.symbol);
      for (const p of d?.params ?? []) {
        const value = node.args[p.index === undefined ? p.name : String(p.index)];
        if (p.field && value) out.push({ field: p.field, value });
      }
    }
    return out;
  }

  /** The texts a value can be: itself, or what the app's function it calls returns. */
  private async stringsOf(v: Ncm, depth = 0): Promise<Ncm[]> {
    if (depth > 16) return [];
    if (
      v.t === 'template' ||
      keyOf(this.text, v) !== undefined ||
      constText(resolveText(this.text, v)) !== undefined
    )
      return [v];
    if (v.t === 'conditional') {
      const sides = [v.then, ...(v.else ? [v.else] : [])];
      return (await Promise.all(sides.map((x) => this.stringsOf(x, depth + 1)))).flat();
    }
    if (v.t === 'invoke' && this.isApp(v.symbol) && v.decl) {
      const result = await this.q.uiTree(v.decl);
      return result ? this.stringsOf(result, depth + 1) : [];
    }
    return [];
  }

  private async effectsOf(
    actionId: string,
    handlers: PathValue[],
    b: Bindings,
    screen: Screen,
  ): Promise<void> {
    const out: Effect[] = [];
    const touched = new Map<string, Set<string> | null>();
    const limits: NonNullable<Trace['limits']> = { left: this.budget };
    const tap = this.nodes.get(actionId)?.source;
    for (const h of handlers) {
      this.rememberHandler(actionId, h.node);
      // A method torn off (`onPressed: model.save.execute`) reaches its class as a store.
      const torn = h.node.t === 'closure' && h.node.decl && h.node.symbol;
      if (torn && this.isApp(torn) && torn.includes('.')) {
        const owner = torn.slice(0, torn.lastIndexOf('.'));
        if (this.decls.get(owner)?.kind === 'class' && !touched.has(owner))
          touched.set(owner, null);
      }
      if (h.node.t === 'closure') {
        this.actions.set(h.node.handle, { id: actionId, screen });
        if (h.node.symbol)
          this.actions.set(this.shortName(h.node.symbol), { id: actionId, screen });
      }
      const when = h.when.flatMap((w) =>
        conditionsOf(this.book, w.cond, w.holds, w.source).map((f) => ({
          ...f,
          at: { file: w.span.file, line: w.span.line },
        })),
      );
      await this.trace(h.node, {
        limits,
        action: { id: actionId, screen },
        ...(tap ? { tap: { file: tap.file, line: tap.line } } : {}),
        b,
        when,
        conds: h.when.map((w) => (w.holds ? w.cond : negate(w.cond))),
        stateTypes: [],
        inCatch: false,
        seen: new Set(),
        out,
        depth: 0,
        touched,
        listener: false,
        bound: new Map(),
      });
    }
    // State-triggered effects: the listeners on this screen of the stores the tap reached.
    await this.classListeners(screen);
    for (const l of this.listenersOf(screen)) {
      if (!touched.has(l.store)) continue;
      const emitted = touched.get(l.store) ?? null;
      const found: Effect[] = [];
      await this.trace(l.closure, {
        b: l.bindings,
        when: [],
        stateTypes: [],
        inCatch: false,
        seen: new Set(),
        out: found,
        depth: 0,
        touched: new Map(),
        listener: true,
        bound: new Map(),
      });
      for (const e of found) {
        if (emitted && e.stateTypes.some((t) => !this.reaches(emitted, t))) continue;
        out.push({ ...e, confidence: 'traced', via: 'listener' });
      }
    }
    out.push(...(await this.revealed(screen, out)));
    for (const e of out) this.emitEffect(actionId, e, screen);
    if (limits.submit) this.submitted.push({ action: actionId, screen: screen.id });
    // A tap proven, its effect not: the trail ended in native code or the budget, or
    // in code Helpwright couldn't follow or recognize. A tap that calls nothing does nothing.
    const ended = limits.native ?? limits.spent;
    const lost = limits.lost;
    if (out.length === 0 && ended) {
      const node = this.nodes.get(actionId) as Fact<'action'> | undefined;
      if (node) {
        const missing: ActionMissing = {
          part: 'effect',
          reason: limits.native ? 'native_code' : 'budget',
          symbol: ended,
        };
        node.unresolved = sortParts([...(node.unresolved ?? []), missing]);
      }
    }
    // A trail lost with nothing found, or in one of the functions handed to a method with no body
    //: then the tap does what was found or something more.
    const gone = out.length === 0 ? (ended ? undefined : lost) : limits.silent;
    if (gone) {
      const node = this.nodes.get(actionId) as Fact<'action'> | undefined;
      if (node && !node.unresolved?.some((u) => u.part === 'effect')) {
        node.unresolved = sortParts([...(node.unresolved ?? []), { part: 'effect', ...gone }]);
        this.gaps.push({
          kind: 'unresolved_effect',
          file: gone.file,
          line: gone.line,
          detail: `${gone.reason === 'runtime_value' ? 'handed-in function' : 'not recognized'}: ${gone.symbol}`,
        });
      }
    }
  }

  /** Whether one of the emitted states is `type` (or a subtype of it). */
  private reaches(emitted: ReadonlySet<string>, type: string): boolean {
    return [...emitted].some((s) => s === type || this.types.supertypes(s).includes(type));
  }

  private async trace(handler: Ncm, t: Trace): Promise<void> {
    if (t.depth > 32) return;
    if (handler.t === 'literal' && handler.value === null) return;
    if (handler.t !== 'closure') {
      // The tap's own screen class was handed its handler (`onTap: onPick`).
      if (
        handler.t === 'expr' &&
        handler.symbol &&
        this.screenField(handler.symbol, t.action?.screen)
      ) {
        const at = t.entry ?? t.tap;
        this.handedIn.push({
          field: handler.symbol,
          trace: t,
          at: { file: at?.file ?? '', line: at?.line ?? 0 },
        });
        return;
      }
      // A handler passed in as a value has no place of its own: report the tap's.
      const at = t.entry ?? t.tap;
      this.gaps.push({
        kind: 'unresolved_effect',
        file: at?.file ?? '',
        line: at?.line ?? 0,
        detail: handler.t === 'expr' ? handler.source : handler.t,
      });
      return;
    }
    if (t.seen.has(handler.handle)) return;
    const env = bindingsOf(handler);
    const inner: Trace = {
      ...t,
      b: env === NO_BINDINGS ? t.b : env,
      seen: new Set(t.seen).add(handler.handle),
    };
    for (const c of await this.q.calls(handler.decl ?? handler.handle)) await this.call(c, inner);
  }

  private async call(c: Call, t: Trace): Promise<void> {
    const call = bindInvoke(c.call, t.b);
    const submit = this.book.validation.submit;
    if (
      t.limits &&
      (submit.has(call.symbol) || c.conditions.some((cond) => condMentions(cond, submit)))
    )
      t.limits.submit = true;
    // A test on an argument the app passed as a constant is decided (`danger: true`).
    const all = chainConditions(c.conditions.map((cond) => bindCond(cond, t.b)));
    const known = (cond: Cond) => constantCond(cond, this.isEnum);
    if (all.some((cond) => known(cond) === false)) return;
    const conds = all.filter((cond) => known(cond) === undefined);
    const when: CondFact[] = [...t.when];
    const stateTypes: string[] = [...t.stateTypes];
    for (const cond of conds) {
      const facts = t.listener
        ? stateConditionsOf(this.book, cond, true)
        : conditionsOf(this.book, cond, true, sourceOf(cond));
      const at = t.entry ?? cond.span;
      when.push(...facts.map((f) => (at ? { ...f, at: { file: at.file, line: at.line } } : f)));
      if (cond.op === 'is') stateTypes.push(cond.type);
    }
    const here: Trace = {
      ...t,
      when,
      stateTypes,
      conds: [...(t.conds ?? []), ...conds],
      inCatch: t.inCatch || c.in_catch === true,
    };
    // A write to one of the app's fields: the tap changes a value the app keeps.
    if (c.set) {
      const written = call.args.value;
      const valueId = written ? constIdentity(written) : undefined;
      // A write settles the field for what follows only when nothing tests it: not the
      // call's own conditions, and not a test around the call that reached this closure.
      // A later write under a test may or may not run, so the field is no longer known.
      const settled = c.conditions.length === 0 && (t.conds ?? []).length === 0;
      if (settled && valueId && written) t.bound.set(call.symbol, written);
      else t.bound.delete(call.symbol);
      t.out.push({
        rule: CHANGE_RULE,
        kind: 'change',
        other: shortSymbol(call.symbol),
        mode: '',
        target: null,
        when: here.when,
        stateTypes: here.stateTypes,
        conds: here.conds ?? [],
        pathWhen: [],
        site: t.entry ?? call.span,
        confidence: t.entry ? 'inferred' : 'exact',
        written,
      });
      if (valueId && written) this.openValue(call.symbol, written, here, t.entry ?? call.span);
      if (written) this.openStackPages(call.symbol, written, here, t.entry ?? call.span);
      // Setting the field a switcher shows views by: that view.
      const value = call.args.value && onlyValueKey(this, call.args.value);
      const target = value && this.pickTargets.get(`f:${call.symbol}`)?.get(value);
      if (target)
        t.out.push({
          rule: CHANGE_RULE,
          kind: 'navigate',
          mode: 'tab',
          target,
          when: here.when,
          stateTypes: here.stateTypes,
          conds: here.conds ?? [],
          pathWhen: [],
          site: t.entry ?? call.span,
          confidence: t.entry ? 'inferred' : 'exact',
        });
      return;
    }
    const query = matchRules(this.book, call, this.types, 'maps.queries')[0];
    if (query && t.queries) {
      const layers = (
        await this.items(
          readFirst(call, pathsOf(query, 'layers'), this.text)[0]?.node ?? { t: 'list', items: [] },
        )
      )
        .map(constText)
        .filter((l): l is string => l !== undefined);
      t.queries.push({ layers, conds: JSON.stringify(here.conds) });
    }

    const effect = matchRules(this.book, call, this.types, 'effects.')[0];
    if (effect) {
      await this.effect(effect, call, here);
      return;
    }
    // Asking the user for a permission: the action requires it.
    const ask = matchRules(this.book, call, this.types, 'permissions')[0];
    if (ask) {
      for (const v of readFirst(call, pathsOf(ask, 'permission'), this.text)) {
        const symbol = symbolOfNode(v.node);
        const names = symbol && this.book.permissionNames.get(symbol);
        if (!names) continue;
        here.out.push({
          rule: ask,
          kind: 'requires',
          mode: '',
          target: null,
          permissions: names,
          when: here.when,
          stateTypes: here.stateTypes,
          conds: here.conds ?? [],
          pathWhen: [],
          site: call.span,
          confidence: 'exact',
        });
      }
      return;
    }
    const dispatch = matchRules(this.book, call, this.types, 'state.dispatch')[0];
    if (dispatch) {
      const store = await this.storeOf(
        readFirst(call, pathsOf(dispatch, 'store'), this.text)[0]?.node,
      );
      const eventNode = readFirst(call, pathsOf(dispatch, 'event'), this.text)[0]?.node;
      const event = eventNode && symbolOfNode(eventNode);
      if (store) t.touched.set(store, event ? await this.emittedBy(store, event) : null);
      return;
    }
    // A function the code was handed (`widget.onRelease(id)`, a component's `onSelected(v)`,
    // `onTap!()`, `onTap?.call()`): what the caller passed in, a closure or a method torn off
    //. Its effects are where the caller wrote them. A `null` passed does nothing;
    // a value Helpwright doesn't know (the caller's own field, a runtime value) loses the trail.
    const callee = this.isApp(call.symbol) ? this.decls.get(call.symbol) : undefined;
    if (callee && (callee.kind === 'field' || callee.kind === 'variable')) {
      const passed = t.b.fields.get(call.symbol);
      // The field called, or the screen's own field a component was handed (`widget.goToPage`).
      const field = passed?.t === 'expr' ? passed.symbol : passed ? undefined : call.symbol;
      if (passed?.t === 'closure') await this.traceHanded(passed, { ...here, depth: t.depth + 1 });
      else if (passed?.t === 'literal' && passed.value === null) return;
      // The tap's own screen class was handed it: known once every place that opens the
      // screen is (followHandedIn).
      else if (field && this.screenField(field, t.action?.screen))
        this.handedIn.push({ field, trace: here, at: t.entry ?? call.span });
      else this.lose(t, 'runtime_value', call);
      return;
    }
    // The app's own function or method: follow it with the arguments in place. A method of a
    // class is also a way the tap reaches that class as a store (`notifier.signOut()`).
    // The unnamed constructor is the class (`AuthDialog(context:)`), so creating one follows
    // that constructor's body. A class that also has a named constructor is left: the class's
    // calls are every constructor, and following all of them would show a dialog it didn't open.
    if (this.isApp(call.symbol) && call.decl) {
      const d = await this.declaration(call.symbol);
      const follows =
        d &&
        (d.kind === 'method' ||
          d.kind === 'function' ||
          d.kind === 'getter' ||
          d.kind === 'constructor' ||
          (d.kind === 'class' && !this.namedConstructor(d.symbol)));
      if (d && follows && (await this.bodiless(d, call, here))) return;
      if (d && follows) {
        const owner = call.symbol.includes('.')
          ? call.symbol.slice(0, call.symbol.lastIndexOf('.'))
          : undefined;
        if (owner && !t.touched.has(owner)) t.touched.set(owner, null);
        if (!t.seen.has(d.decl)) {
          const params = bindArgs(call, d, this.site(call.span, false));
          const inner: Trace = {
            ...here,
            b: { fields: new Map([...t.b.fields, ...params.fields]), params: params.params },
            seen: new Set(t.seen).add(d.decl),
            depth: t.depth + 1,
          };
          for (const sub of await this.q.calls(d.decl)) {
            // A named constructor's body is not this unnamed call.
            if (d.kind === 'class' && this.inNamedConstructor(sub.call.span)) continue;
            await this.call(sub, inner);
          }
          return;
        }
      }
    }
    // Code leaving Dart (a platform channel): the trail ends here, a gap.
    if (this.book.native.has(call.symbol) && !t.appOnly) {
      if (t.limits) t.limits.native ??= call.symbol;
      this.gaps.push({
        kind: 'unresolved_effect',
        file: call.span.file,
        line: call.span.line,
        detail: call.symbol,
      });
      return;
    }
    // A dependency's function no rule describes: followed like app code, within a
    // safety budget. What it does is recorded at the app's call that entered it.
    if (call.decl && this.isDependency(call.symbol) && !t.appOnly) {
      const d = await this.declaration(call.symbol);
      const callable = d && ['method', 'function', 'getter', 'constructor'].includes(d.kind);
      if (d && callable && (await this.bodiless(d, call, here))) return;
      if (d && callable && !t.seen.has(d.decl)) {
        if (t.limits && --t.limits.left < 0) {
          // Once, then only where the app's own code makes a call that isn't followed.
          if (!t.limits.spent || !t.entry)
            this.gaps.push({
              kind: 'unresolved_effect',
              file: call.span.file,
              line: call.span.line,
              detail: `budget: ${call.symbol}`,
            });
          t.limits.spent ??= call.symbol;
          return;
        }
        this.readPackages.add(packageOf(call.symbol));
        const entry = t.entry
          ? { ...t.entry, chain: [...t.entry.chain, call.symbol] }
          : { file: call.span.file, line: call.span.line, chain: [call.symbol] };
        const params = bindArgs(call, d, this.site(call.span, true));
        const inner: Trace = {
          ...here,
          b: { fields: new Map(), params: params.params },
          seen: new Set(t.seen).add(d.decl),
          depth: t.depth + 1,
          entry,
        };
        for (const sub of await this.q.calls(d.decl)) await this.call(sub, inner);
        return;
      }
    }
    // A listener registered (`addListener(cb)`) runs on a later change, not now: its effects
    // are the store's state-triggered ones.
    if (matchRules(this.book, call, this.types, 'state.listeners').length) return;
    // A callback called (`onTap()`, `widget.onSave?.call()`), or one passed to a call that
    // runs it (`setState(() …)`, `future.then((_) …)`).
    const next = { ...here, depth: t.depth + 1 };
    const callbacks = [call.receiver, ...Object.values(call.args)].filter(
      (x): x is Extract<Ncm, { t: 'closure' }> => x?.t === 'closure',
    );
    for (const c of callbacks) await this.trace(c, next);
    if (callbacks.length) return;
    // A function value called (`item['onTap']()`). A known value that is not a
    // function (`null`, a text a `message is Function` test turned away) is never called; one
    // Helpwright can't read is only known at runtime.
    if (call.symbol === FUNCTION_CALL) {
      const fn = call.receiver;
      const data = ['literal', 'template', 'list', 'map'];
      if (!fn || data.includes(fn.t) || (fn.t === 'const' && data.includes(fn.value.t))) return;
      const called = fn.t === 'expr' ? fn.source : fn.t === 'invoke' ? fn.symbol : undefined;
      this.lose(t, 'runtime_value', call, called);
      return;
    }
    // Nothing Helpwright can read or recognize: where to look if the tap shows no effect.
    this.lose(t, 'not_found', call);
  }

  /**
   * A call of a method declared without a body, handed functions (`result.fold((f) {…}, (_) {…})`):
   * which of them runs is decided by an implementation known only at runtime, so what each
   * does is a fact under its own opaque condition (`Outcome.fold runs onDone`) at the app's call.
   * One of several that does nothing but call a function Helpwright doesn't know is remembered for the
   * action. Returns whether the call handed functions to a bodiless method (then nothing else is
   * followed).
   */
  private async bodiless(d: Declaration, call: Invoke, t: Trace): Promise<boolean> {
    if (!d.abstract) return false;
    const handed = Object.entries(call.args).filter(
      (x): x is [string, Extract<Ncm, { t: 'closure' }>] => x[1].t === 'closure',
    );
    if (!handed.length) return false;
    const at = t.entry ?? call.span;
    for (const [arg, closure] of handed) {
      const param = d.params?.find((p) => String(p.index ?? p.name) === arg);
      const source = `${shortSymbol(call.symbol)} runs ${param?.name ?? arg}`;
      const test: Cond = { op: 'test', value: { t: 'expr', source }, span: call.span };
      const runs = conditionsOf(this.book, test, true, source);
      // A function the app wrote is the app's code again, though a dependency calls it.
      const { entry, ...rest } = t;
      const inner = (await this.q.calls(closure.decl ?? closure.handle))[0]?.call.span.file;
      const before = t.limits?.lost;
      if (t.limits) delete t.limits.lost;
      const found = t.out.length;
      await this.trace(closure, {
        ...rest,
        ...(entry && (inner === undefined || !this.ownFile(inner)) ? { entry } : {}),
        when: [...t.when, ...runs.map((f) => ({ ...f, at: { file: at.file, line: at.line } }))],
        conds: [...(t.conds ?? []), test],
        depth: t.depth + 1,
      });
      if (!t.limits) continue;
      const lost = t.limits.lost;
      if (handed.length > 1 && t.out.length === found && lost?.reason === 'runtime_value')
        t.limits.silent ??= lost;
      // The tap's first lost place of each kind is kept, as in `lose`.
      if (before && (before.reason === 'runtime_value' || lost?.reason !== 'runtime_value'))
        t.limits.lost = before;
    }
    return true;
  }

  /** Whether a file is the app's own code. */
  private ownFile(file: string): boolean {
    this.ownFiles ??= new Set([...this.decls.values()].map((d) => d.span.file));
    return this.ownFiles.has(file);
  }
  private ownFiles: Set<string> | undefined;

  /** Remembers where a tap's trail ended, the first place of each kind. */
  private lose(
    t: Trace,
    reason: 'runtime_value' | 'not_found',
    call: Invoke,
    called = call.symbol,
  ): void {
    const l = t.limits;
    if (!l || (l.lost && (l.lost.reason === 'runtime_value' || reason === 'not_found'))) return;
    const at = t.entry ?? call.span;
    l.lost = { reason, symbol: called, file: at.file, line: at.line };
  }

  private async effect(rule: Rule, effectCall: Invoke, t: Trace): Promise<void> {
    const call = await this.withResults(effectCall);
    const kind = rule.kind.slice('effects.'.length) as Effect['kind'];
    // A value chosen by a test on a constant the app passed (`switch (role)` with
    // `UserRole.parent`) is only the value of the case that holds.
    const read = (key: string) => this.settled(readFirst(call, pathsOf(rule, key), this.text));
    const conds = t.conds ?? [];
    const key = JSON.stringify(conds);
    const queried = t.queries?.find((q) => key.startsWith(q.conds.slice(0, -1)))?.layers;
    const base = {
      rule,
      kind,
      when: t.when,
      stateTypes: t.stateTypes,
      // Found inside a dependency: recorded at the app's call, inferred, with the chain.
      confidence: (t.entry ? 'inferred' : 'exact') as Confidence,
      conds,
      pathWhen: [] as CondFact[],
      ...(queried ? { queried } : {}),
      ...(t.entry ? { chain: [...t.entry.chain, call.symbol] } : {}),
    };
    const entered = t.entry && { file: t.entry.file, line: t.entry.line };
    if (kind === 'message') {
      // `isTrimmed ? _trim(m) : m`: the branch that hands the text on is the text, inferred.
      const folded = foldUnchanged(call);
      const readKept = (key: string) =>
        this.settled(readFirst(folded, pathsOf(rule, key), this.text));
      const text = readKept('text')[0];
      const title = readKept('title')[0];
      await this.readGetter(text?.node);
      await this.readGetter(title?.node);
      const origin = (text && originOf(text.node)) ?? (title && originOf(title.node));
      // The message itself is the value the text is read from (`SnackBar(…)`), else the call.
      const through = pathsOf(rule, 'text')[0]?.match(/^arg\.(\w+)[ .]/)?.[1];
      const value = through === undefined ? undefined : call.args[through];
      const at = origin ?? entered ?? (value?.t === 'invoke' ? value.span : call.span);
      // An error: shown in a `catch`, or under a failure state (fixtures/README.md).
      const failure = t.stateTypes.some((s) =>
        /Failure|Error|Exception/.test(s.slice(s.indexOf('#') + 1)),
      );
      const type = t.inCatch || failure ? 'error' : String(rule.attrs.type ?? 'info');
      const key = text && keyOf(this.text, text.node);
      const anchor =
        (key ? keyAnchor(key, this.keyEnds) : text && textOf(resolveText(this.text, text.node))) ||
        'message';
      t.out.push({
        ...base,
        ...(folded !== call ? { confidence: 'inferred' as const } : {}),
        mode: '',
        target: null,
        message: {
          type,
          text: text ? textId(this.text, text.node, at) : null,
          title: title ? textId(this.text, title.node, at) : null,
          anchor,
          at: { file: at.file, line: at.line },
        },
        site: origin ? { file: origin.file, line: origin.line } : (entered ?? call.span),
      });
      return;
    }
    if (kind === 'tab') {
      // Shows a view of the switcher that shares the controller.
      const r = read('controller')[0]?.node;
      const i = read('index')[0]?.node;
      const value = i && onlyValueKey(this, i);
      const target =
        r?.t === 'expr' && value !== undefined
          ? this.pickTargets.get(`c:${r.symbol ?? r.source}`)?.get(value)
          : undefined;
      if (!target) {
        this.lose(t, 'not_found', call);
        return;
      }
      t.out.push({ ...base, mode: 'tab', target, site: entered ?? call.span });
      return;
    }
    if (kind === 'change') {
      // Only a field the app keeps is a change users may see (`_items.add(x)`).
      const target = read('target')[0]?.node;
      const field =
        target?.t === 'expr'
          ? (target.notifier ??
            (target.symbol && this.isApp(target.symbol) ? target.symbol : undefined))
          : undefined;
      if (!field) {
        this.lose(t, 'not_found', call);
        return;
      }
      const writes = await this.objectWrites(Object.values(call.args));
      t.out.push({
        ...base,
        mode: '',
        target: null,
        other: shortSymbol(field),
        site: entered ?? call.span,
        ...(writes.length ? { writes } : {}),
      });
      return;
    }
    if (isOther(kind)) {
      const url = kind === 'open_url' ? read('url')[0]?.node : undefined;
      const link = url && constText(url);
      t.out.push({
        ...base,
        mode: '',
        target: null,
        ...(link ? { other: link } : {}),
        site: entered ?? call.span,
      });
      return;
    }
    if (kind === 'drawer') {
      const side = rule.attrs.side === 'end' ? 'end' : 'start';
      t.out.push({
        ...base,
        mode: 'drawer',
        target: null,
        side,
        site: entered ?? call.span,
        bound: new Map(t.bound),
      });
      return;
    }
    const mode = kind === 'navigate' ? String(rule.attrs.mode ?? 'push') : kind;
    for (const key of ['to', 'content', 'route', 'name']) {
      for (const v of read(key)) {
        const target =
          key === 'route'
            ? await this.routeScreen(v.node)
            : key === 'name'
              ? await this.namedScreen(v.node)
              : await this.targetScreen(v.node, entered);
        if (!target) {
          this.gaps.push({
            kind: 'unknown_route',
            file: call.span.file,
            line: call.span.line,
            detail: `${rule.kind} ${key}`,
          });
          continue;
        }
        if (mode === 'dialog' || mode === 'sheet') target.shownAs.add(mode);
        const pathWhen = v.when.flatMap((w) => conditionsOf(this.book, w.cond, w.holds, w.source));
        t.out.push({
          ...base,
          mode,
          target,
          when: [...t.when, ...pathWhen],
          pathWhen,
          site: entered ?? call.span,
        });
      }
    }
  }

  /**
   * The call with each argument that is a call to the app's own function or method replaced by
   * what it returns (`push(EditPage.route())` → the `MaterialPageRoute(…)` it builds), so the
   * rule's paths read through it.
   */
  private async withResults(call: Invoke, depth = 0): Promise<Invoke> {
    let args: Record<string, Ncm> | undefined;
    for (const [name, arg] of Object.entries(call.args)) {
      if (arg.t !== 'invoke' || arg.type === undefined || !this.isApp(arg.symbol) || !arg.decl)
        continue;
      const d = depth < 8 ? await this.declaration(arg.symbol) : null;
      const result = d && (await this.q.uiTree(arg.decl));
      if (!d || !result) continue;
      const value = bind(result, bindArgs(arg, d, this.site(arg.span)));
      args ??= { ...call.args };
      args[name] = value.t === 'invoke' ? await this.withResults(value, depth + 1) : value;
    }
    return args ? { ...call, args } : call;
  }

  // ── maps ─────────────────────────────────────────────────────────────

  private readonly mapUses: { screen: Screen; widget: Invoke; rule: Rule; done: boolean }[] = [];

  /** The classes whose methods are a screen's own code: its class and its State. */
  private ownerClasses(screen: Screen): Set<string> {
    const owners = new Set([screen.key]);
    if (screen.tree?.t === 'invoke') {
      const owner = this.symbolAt(screen.tree.span.file, screen.tree.span.line);
      if (owner) owners.add(appSymbol(this.pkg, ownerSymbol(owner)));
    }
    return owners;
  }

  private classMethods(screen: Screen): Declaration[] {
    const owners = this.ownerClasses(screen);
    return [...this.decls.values()]
      .filter(
        (d) =>
          (d.kind === 'method' || d.kind === 'getter') &&
          owners.has(d.symbol.slice(0, d.symbol.lastIndexOf('.'))),
      )
      .sort((a, b) => (a.symbol < b.symbol ? -1 : 1));
  }

  /** Map widgets found by the tree walk become map actions here, once every screen has its id. */
  async emitMaps(): Promise<void> {
    for (const use of this.mapUses) {
      if (use.done) continue;
      use.done = true;
      await this.mapActions(use.screen, use.widget, use.rule);
    }
  }

  /** Map features put on the map as values (`markers: {Marker(…)}`, `children: [MarkerLayer(…)]`). */
  private valueFeatures(node: Ncm, out: MapFeature[], depth: number): void {
    if (depth > 16) return;
    for (const { node: n } of expandAll(node)) {
      if (n.t === 'list') for (const i of n.items) this.valueFeatures(i, out, depth + 1);
      else if (n.t === 'repeat') this.valueFeatures(n.item, out, depth + 1);
      else if (n.t === 'invoke' && n.type === undefined) {
        const rule = matchRules(this.book, n, this.types, 'maps.features').find(
          (r) => r.match === 'invoke',
        );
        if (rule) out.push(this.featureOf(rule, n, n.span, undefined));
        else for (const arg of Object.values(n.args)) this.valueFeatures(arg, out, depth + 1);
      }
    }
  }

  private featureOf(
    rule: Rule,
    node: Invoke,
    site: { file: string; line: number },
    receiver: string | undefined,
  ): MapFeature {
    const read = (key: string) => readFirst(node, pathsOf(rule, key), this.text)[0]?.node;
    const idNode = read('id');
    const set = read('interactive');
    const interactive =
      set === undefined
        ? rule.attrs.interactive_by_default !== false
        : !(set.t === 'literal' && set.value === false);
    const handler = read('handler');
    const label = read('label');
    const icon = iconName(read('icon'));
    const id = idNode && constText(idNode);
    return {
      rule,
      site,
      ...(id !== undefined ? { id } : {}),
      ...(label ? { label } : {}),
      ...(icon ? { icon } : {}),
      ...(handler ? { handler } : {}),
      interactive,
      ...(receiver ? { receiver } : {}),
    };
  }

  /**
   * What the app does through a map's handle, in code: features put on the map and tap handlers
   * registered, following the app's own calls with their arguments, and the callbacks passed on.
   */
  private async mapCode(
    handle: string,
    b: Bindings,
    conds: Cond[],
    seen: Set<string>,
    found: MapCode,
    depth: number,
  ): Promise<void> {
    if (seen.has(handle) || depth > 16) return;
    seen.add(handle);
    for (const c of await this.q.calls(handle)) {
      const call = bindInvoke(c.call, b);
      const here = [...conds, ...c.conditions.map((x) => bindCond(x, b))];
      const at = `${call.span.file}:${call.span.line}:${call.symbol}`;
      const feature = matchRules(this.book, call, this.types, 'maps.features').find(
        (r) => r.match === 'call',
      );
      if (feature) {
        if (!found.sites.has(at)) {
          found.sites.add(at);
          found.features.push(this.featureOf(feature, call, call.span, receiverKey(call.receiver)));
        }
        continue;
      }
      const handlers = matchRules(this.book, call, this.types, 'maps.handlers');
      if (handlers.length) {
        for (const rule of handlers) {
          for (const h of readFirst(call, pathsOf(rule, 'handler'), this.text)) {
            const key = `${at}:${rule.kind}:${String(rule.attrs.gesture ?? 'tap')}`;
            if (found.sites.has(key)) continue;
            found.sites.add(key);
            const layers = (
              await Promise.all(
                readFirst(call, pathsOf(rule, 'layers'), this.text).map((v) => this.items(v.node)),
              )
            )
              .flat()
              .map(constText)
              .filter((l): l is string => l !== undefined);
            found.handlers.push({
              closure: h.node,
              ...(pathsOf(rule, 'layers').length ? { layers } : {}),
              ...(typeof rule.attrs.layer_param === 'number'
                ? { layerParam: rule.attrs.layer_param }
                : {}),
              gesture: rule.attrs.gesture === 'long_press' ? 'long_press' : 'tap',
              ...receiverOf(call),
              conds: here,
            });
          }
        }
        continue;
      }
      if (this.isApp(call.symbol) && call.decl) {
        const d = await this.declaration(call.symbol);
        if (d && (d.kind === 'method' || d.kind === 'function')) {
          const params = bindArgs(call, d, this.site(call.span, false));
          await this.mapCode(
            d.decl,
            { fields: b.fields, params: params.params },
            here,
            seen,
            found,
            depth + 1,
          );
          continue;
        }
      }
      for (const arg of Object.values(call.args)) {
        if (arg.t === 'closure') {
          const env = bindingsOf(arg);
          await this.mapCode(
            arg.decl ?? arg.handle,
            env === NO_BINDINGS ? b : env,
            here,
            seen,
            found,
            depth + 1,
          );
        }
      }
    }
  }

  /** A handler's effects, traced with map queries noted. */
  private async mapEffects(handler: Ncm): Promise<Effect[]> {
    const out: Effect[] = [];
    await this.trace(handler, {
      b: NO_BINDINGS,
      when: [],
      stateTypes: [],
      inCatch: false,
      seen: new Set(),
      out,
      depth: 0,
      touched: new Map(),
      listener: false,
      conds: [],
      queries: [],
      bound: new Map(),
    });
    return out;
  }

  /** The name of a handler's parameter at `index`. */
  private async paramName(handler: Ncm, index: number): Promise<string | undefined> {
    if (handler.t !== 'closure') return undefined;
    if (handler.symbol)
      return (await this.declaration(handler.symbol))?.params?.find((p) => p.index === index)?.name;
    return handler.params[index];
  }

  private async mapActions(screen: Screen, widget: Invoke, rule: Rule): Promise<void> {
    const read = (key: string) => readFirst(widget, pathsOf(rule, key), this.text);
    const features: MapFeature[] = [];
    for (const path of pathsOf(rule, 'features')) {
      for (const v of readFirst(widget, [path], this.text)) this.valueFeatures(v.node, features, 0);
    }
    const found: MapCode = { features, handlers: [], sites: new Set() };
    const seen = new Set<string>();
    for (const h of read('handle')) {
      if (h.node.t === 'closure')
        await this.mapCode(h.node.decl ?? h.node.handle, bindingsOf(h.node), [], seen, found, 0);
    }
    for (const d of this.classMethods(screen))
      await this.mapCode(d.decl, NO_BINDINGS, [], seen, found, 0);
    const querySymbols = new Set(
      this.book.rules.filter((r) => r.kind === 'maps.queries').flatMap((r) => r.symbols),
    );
    const events = this.book.mapEvents;

    /** Effects grouped by the action they belong to. */
    const actions = new Map<
      string,
      {
        feature: MapFeature | null;
        anchor: string;
        site: { file: string; line: number };
        effects: Effect[];
        handlers: Ncm[];
      }
    >();
    const add = (
      feature: MapFeature | null,
      anchor: string,
      site: { file: string; line: number },
      e: Effect,
      handler?: Ncm,
    ) => {
      const key = feature
        ? `${feature.site.file}:${feature.site.line}:${feature.id ?? ''}`
        : anchor;
      const entry = actions.get(key) ?? { feature, anchor, site, effects: [], handlers: [] };
      entry.effects.push(e);
      if (handler && !entry.handlers.includes(handler)) entry.handlers.push(handler);
      actions.set(key, entry);
    };
    const tappable = features.filter((f) => f.interactive);
    const layers = tappable.filter((f) => f.id !== undefined && f.rule.match === 'call');

    // A feature's own tap handler (`Marker(onTap:)`).
    for (const f of tappable) {
      if (!f.handler) continue;
      for (const e of await this.mapEffects(f.handler))
        add(
          f,
          '',
          f.site,
          this.mapWhen(e, [], () => false),
          f.handler,
        );
    }
    // Handlers registered on the handle.
    for (const h of found.handlers) {
      const param =
        h.layerParam === undefined ? undefined : await this.paramName(h.closure, h.layerParam);
      const isParam = (n: Ncm) =>
        n.t === 'expr' && param !== undefined && (n.param === param || n.source === param);
      for (const e of await this.mapEffects(h.closure)) {
        // The layer filter (`if (layerId != 'x') return;`): which layers the effect is for.
        let only: string | undefined;
        const not = new Set<string>();
        for (const c of e.conds) {
          if ((c.op === 'eq' || c.op === 'ne') && (isParam(c.left) || isParam(c.right))) {
            const id = constText(isParam(c.left) ? c.right : c.left);
            if (id !== undefined && c.op === 'eq') only = id;
            else if (id !== undefined) not.add(id);
          }
        }
        const filtered = this.mapWhen(
          e,
          h.conds,
          (c) => condMentions(c, new Set()) || mentionsParam(c, isParam),
        );
        let targets: MapFeature[];
        if (h.layers) targets = layers.filter((f) => h.layers?.includes(f.id ?? ''));
        else if (h.layerParam !== undefined)
          targets = layers.filter(
            (f) => (only === undefined || f.id === only) && !not.has(f.id ?? ''),
          );
        else
          targets = tappable.filter(
            (f) => f.id === undefined && f.receiver && h.receiver?.startsWith(f.receiver),
          );
        for (const f of targets) add(f, '', f.site, filtered, h.closure);
      }
    }
    // Map-wide taps and long-presses, and one `events` callback told apart by event classes.
    const gestureOf = (e: Effect): 'tap' | 'long_press' | undefined => {
      for (const c of e.conds) if (c.op === 'is' && events.has(c.type)) return events.get(c.type);
      return undefined;
    };
    const mapWide = async (callback: Ncm, fixed: 'tap' | 'long_press' | undefined) => {
      for (const e of await this.mapEffects(callback)) {
        const gesture = fixed ?? gestureOf(e);
        if (!gesture) continue;
        const clean = this.mapWhen(
          e,
          [],
          (c) =>
            (c.op === 'is' && events.has(c.type)) ||
            condMentions(c, querySymbols) ||
            mentionsQueried(c, e),
        );
        if (e.queried && gesture === 'tap') {
          for (const f of layers.filter((l) => e.queried?.includes(l.id ?? '')))
            add(f, '', f.site, clean, callback);
        } else {
          add(null, gesture === 'tap' ? 'map_tap' : 'map_long_press', widget.span, clean, callback);
        }
      }
    };
    for (const v of read('tap')) await mapWide(v.node, 'tap');
    for (const v of read('long_press')) await mapWide(v.node, 'long_press');
    for (const v of read('events')) await mapWide(v.node, undefined);

    const screenPart = screen.id.slice('screen.'.length);
    for (const { feature, anchor, site, effects, handlers } of [...actions.values()]) {
      if (effects.length === 0) continue;
      const labelNode = feature?.label;
      const key = labelNode && keyOf(this.text, labelNode);
      const name =
        (key && keyAnchor(key, this.keyEnds)) ||
        (labelNode && constText(labelNode)) ||
        feature?.id ||
        (feature && handlerName(feature.handler, (x) => this.isApp(x))) ||
        feature?.icon ||
        anchor ||
        'map_feature';
      const id = this.uniqueId(
        `action.${screenPart}.${slug(name)}`,
        `${site.file}:${site.line}:${screen.key}`,
      );
      const symbol = this.symbolAt(site.file, site.line);
      const label = labelNode ? textId(this.text, labelNode, site) : null;
      const missingLabel = label === null ? unlabeled(this.text, labelNode, feature?.icon) : null;
      this.nodes.set(id, {
        id,
        kind: 'action',
        source: {
          file: site.file,
          line: site.line,
          ...(symbol ? { symbol } : {}),
          extractor: `dart/${(feature?.rule ?? rule).module}:${(feature?.rule ?? rule).kind}`,
          confidence: 'exact',
        },
        element: 'map_feature',
        label,
        ...(missingLabel ? { unresolved: [missingLabel] } : {}),
        ...(feature?.icon ? { icon: feature.icon } : {}),
      });
      for (const h of handlers) this.rememberHandler(id, h);
      this.edges.push({ from: screen.id, type: 'contains', to: id });
      for (const e of effects) this.emitEffect(id, e, screen);
    }
  }

  /** An effect with its `when` rebuilt from its tests, plus `extra` ones, minus those `drop` says. */
  private mapWhen(e: Effect, extra: Cond[], drop: (c: Cond) => boolean): Effect {
    const conds = chainConditions([...extra, ...e.conds]).filter((c) => !drop(c));
    const when = conds.flatMap((c) =>
      conditionsOf(this.book, c, true, sourceOf(c)).map((f) => (c.span ? { ...f, at: c.span } : f)),
    );
    return { ...e, when: [...when, ...e.pathWhen] };
  }

  // ── state ──────────────────────────────────────────────────────────────────────────────────

  private readonly listeners: Listener[] = [];
  private readonly listenersScanned = new Set<string>();

  /** The store class a value stands for: a provider's notifier, a bloc, a ChangeNotifier. */
  private async storeOf(node: Ncm | undefined): Promise<string | undefined> {
    if (node === undefined) return undefined;
    let v = node;
    if (v.t === 'expr' && v.symbol && v.decl && this.isApp(v.symbol)) {
      const value = await this.valueOf(v);
      if (value.t === 'invoke') v = value;
    }
    if (v.t === 'invoke') {
      const rule = matchRules(this.book, v, this.types, 'state.stores')[0];
      const store = rule && readFirst(v, pathsOf(rule, 'store'), this.text)[0]?.node;
      if (store) return symbolOfNode(store);
      return v.type ?? v.symbol;
    }
    if (v.t === 'expr') return v.type ?? v.symbol;
    return undefined;
  }

  /** The states a store's handler for `event` emits (bloc's `on<E>(…)` + `emit(S())`); null if unknown. */
  private async emittedBy(store: string, event: string): Promise<Set<string> | null> {
    const d = await this.declaration(store);
    if (!d) return null;
    const states = new Set<string>();
    let handled = false;
    for (const { call } of await this.q.calls(d.decl)) {
      for (const rule of matchRules(this.book, call, this.types, 'state.handlers')) {
        const onNode = readFirst(call, pathsOf(rule, 'event'), this.text)[0]?.node;
        const on = onNode && symbolOfNode(onNode);
        if (!on || (on !== event && !this.types.supertypes(event).includes(on))) continue;
        handled = true;
        for (const h of readFirst(call, pathsOf(rule, 'handler'), this.text))
          await this.emits(h.node, states, new Set(), 0);
      }
    }
    return handled ? states : null;
  }

  /** Collects the states a handler emits, through the app's own calls it makes. */
  private async emits(
    handler: Ncm | string,
    out: Set<string>,
    seen: Set<string>,
    depth: number,
  ): Promise<void> {
    const handle =
      typeof handler === 'string'
        ? handler
        : handler.t === 'closure'
          ? (handler.decl ?? handler.handle)
          : undefined;
    if (handle === undefined || seen.has(handle) || depth > 16) return;
    seen.add(handle);
    for (const { call } of await this.q.calls(handle)) {
      for (const rule of matchRules(this.book, call, this.types, 'state.emits')) {
        for (const v of readFirst(call, pathsOf(rule, 'state'), this.text)) {
          const s = symbolOfNode(v.node);
          if (s) out.add(s);
        }
      }
      const d = this.isApp(call.symbol) ? await this.declaration(call.symbol) : null;
      if (d && (d.kind === 'method' || d.kind === 'function'))
        await this.emits(d.decl, out, seen, depth + 1);
      for (const arg of Object.values(call.args))
        if (arg.t === 'closure') await this.emits(arg, out, seen, depth + 1);
    }
  }

  private async addListener(rule: Rule, node: Invoke, screen: Screen, b: Bindings): Promise<void> {
    const store = await this.storeOf(readFirst(node, pathsOf(rule, 'store'), this.text)[0]?.node);
    const closure = readFirst(node, pathsOf(rule, 'listener'), this.text)[0]?.node;
    if (store && closure) this.listeners.push({ screen, store, closure, bindings: b });
  }

  /** The app's components each screen shows, and the classes their trees are in (a State). */
  private readonly components = new Map<Screen, Set<string>>();

  private noteComponent(screen: Screen, symbol: string, tree: Ncm): void {
    let set = this.components.get(screen);
    if (!set) this.components.set(screen, (set = new Set()));
    set.add(symbol);
    if (tree.t === 'invoke') {
      const owner = this.symbolAt(tree.span.file, tree.span.line);
      if (owner) set.add(appSymbol(this.pkg, ownerSymbol(owner)));
    }
  }

  private listenersOf(screen: Screen): Listener[] {
    return this.listeners.filter((l) => l.screen === screen);
  }

  /**
   * The listeners a screen's class (or its State) registers in its methods: `ref.listen` in
   * `build`, `addListener` in `initState`. Those in its tree are found by the tree walk.
   */
  private async classListeners(screen: Screen): Promise<void> {
    if (!screen.className || this.listenersScanned.has(screen.key)) return;
    this.listenersScanned.add(screen.key);
    // The screen's class and its State, and those of the components it shows (a submit bar
    // that listens to the command its button runs).
    const owners = new Set([screen.key, ...(this.components.get(screen) ?? [])]);
    if (screen.tree?.t === 'invoke') {
      const owner = this.symbolAt(screen.tree.span.file, screen.tree.span.line);
      if (owner) owners.add(appSymbol(this.pkg, ownerSymbol(owner)));
    }
    for (const d of [...this.decls.values()].sort((a, b) => (a.symbol < b.symbol ? -1 : 1))) {
      const owner = d.symbol.slice(0, d.symbol.lastIndexOf('.'));
      if (!owners.has(owner) || (d.kind !== 'method' && d.kind !== 'getter')) continue;
      for (const { call } of await this.q.calls(d.decl)) {
        for (const rule of matchRules(this.book, call, this.types, 'state.listeners'))
          await this.addListener(rule, call, screen, NO_BINDINGS);
      }
    }
  }

  private async routeScreen(node: Ncm): Promise<Screen | null> {
    const value = await this.valueOf(node);
    // `'/notes/$id'`: a runtime part matches one `:param` segment.
    const path =
      value.t === 'template'
        ? value.parts.map((p) => constText(p) ?? '\u0000').join('')
        : constText(value);
    if (path === undefined) return null;
    // `'/video?bvid=$id'`: the route is the path before its query or fragment.
    const route = path.replace(/[?#][\s\S]*$/, '');
    const key = this.routes.get(route) ?? matchRoute(route, this.routes);
    return key ? (this.screens.get(key) ?? null) : null;
  }

  private async namedScreen(node: Ncm): Promise<Screen | null> {
    const name = constText(await this.valueOf(node));
    const path = name === undefined ? undefined : this.names.get(name);
    return path === undefined ? null : this.routeScreen({ t: 'literal', value: path });
  }

  private pendingEffects: { actionId: string; effect: Effect; screen: Screen }[] = [];

  private emitEffect(actionId: string, e: Effect, screen: Screen): void {
    this.pendingEffects.push({ actionId, effect: e, screen });
  }

  /** Effect edges and messages, once every screen has its id. */
  /**
   * The texts a change writes into fields some screen shows as they are: a milestone's
   * title another screen lists. In code order, each once.
   */
  private writtenTexts(e: Effect): string[] {
    if (!e.writes) return [];
    const shown = new Set([...this.shown.values()].flatMap((s) => [...s.fields]));
    const ids: string[] = [];
    for (const w of e.writes) {
      if (!shown.has(w.field)) continue;
      for (const node of this.textVersions(w.value)) {
        // A template of runtime values only (`'$name · $detail'`) is no text a user could find.
        const fixed = node.t === 'template' ? node.parts.map((p) => constText(p) ?? '') : [];
        if (node.t === 'template' && !fixed.some((p) => /\p{L}/u.test(p))) continue;
        const at = ('span' in node && node.span) || e.site;
        const id = textId(this.text, node, at);
        if (id && !ids.includes(id)) ids.push(id);
      }
    }
    return ids;
  }

  /**
   * Each version of a text a test picks, also through a change (`(a ? 'X' : 'Y').trim()` is
   * `'X'.trim()` or `'Y'.trim()`), without the versions a decided test rules out.
   */
  private textVersions(value: Ncm): Ncm[] {
    return this.settled(expandAll(value)).flatMap(({ node }) =>
      node.t === 'invoke' && node.receiver && this.book.textChanges.has(node.symbol)
        ? this.textVersions(node.receiver).map((r) => ({ ...node, receiver: r }))
        : [node],
    );
  }

  finishEffects(): void {
    for (const { actionId, effect: e, screen } of this.pendingEffects) {
      const when = [
        ...new Set(e.when.map((c) => this.conditionId(c, screen, c.at ?? e.site))),
      ].sort();
      const extractor = e.chain
        ? `dart/dependency:${e.chain.join(' → ')}`
        : `dart/${e.rule.module}:${e.rule.kind}`;
      const source = this.edgeSource(e.site, extractor, e.confidence);
      // The function an effect is recorded in is reached, also when the effect has no source.
      if (source.symbol) this.noteSymbol(source.symbol, screen.key);
      if (e.kind === 'requires') {
        for (const p of this.sectionNodes.values()) {
          if (p.kind === 'permission' && e.permissions?.includes(p.name)) {
            this.edges.push({ from: actionId, type: 'requires', to: p.id, source });
          }
        }
        continue;
      }
      if (e.kind === 'drawer') {
        const known = (c: Cond) => constantCond(c, this.isEnum);
        const bound = e.bound ?? new Map<string, Ncm>();
        for (const d of this.drawersFor(screen, e.side ?? 'start')) {
          if (this.excluded(d.target)) continue;
          // A tap that set the field opens only the drawer that value shows. A test the
          // write settles is not a condition of the edge: it holds.
          const pending: CondFact[] = [];
          let ruledOut = false;
          for (const test of d.tests) {
            const result = settled(test, bound, known);
            if (result === false) {
              ruledOut = true;
              break;
            }
            if (result === undefined)
              pending.push(...conditionsOf(this.book, test.cond, test.holds, test.source));
          }
          if (ruledOut) continue;
          const all = [
            ...new Set([
              ...when,
              ...pending.map((c) => this.conditionId(c, screen, c.at ?? e.site)),
            ]),
          ].sort();
          this.edges.push({
            from: actionId,
            type: 'navigates_to',
            to: d.target.id,
            mode: 'drawer',
            ...(all.length ? { when: all } : {}),
            source,
          });
        }
        continue;
      }
      if (isOther(e.kind)) {
        const node = this.nodes.get(actionId) as Fact<'action'> | undefined;
        if (!node) continue;
        const texts = this.writtenTexts(e);
        const effect = {
          kind: e.kind,
          ...(e.other ? { target: e.other } : {}),
          ...(texts.length ? { texts } : {}),
          ...(when.length ? { when } : {}),
        };
        const key = JSON.stringify(effect);
        const list = (node.effects ??= []);
        if (!list.some((x) => JSON.stringify(x) === key)) list.push(effect);
        list.sort((a, b) => {
          const [x, y] = [JSON.stringify(a), JSON.stringify(b)];
          return x < y ? -1 : x > y ? 1 : 0;
        });
        continue;
      }
      if (e.kind === 'message' && e.message) {
        // Texts known only at runtime: an error and another message are two messages.
        const unknownError = e.message.text === null && e.message.type === 'error';
        const anchor = unknownError ? 'error_message' : slug(e.message.anchor);
        const id = `message.${screen.id.slice('screen.'.length)}.${anchor}`;
        const known = this.nodes.get(id);
        // A text shown as an error anywhere is one, whichever tap came first.
        if (known?.kind === 'message' && e.message.type === 'error') known.type = 'error';
        if (!known) {
          this.nodes.set(id, {
            id,
            kind: 'message',
            source: {
              ...this.edgeSource(
                e.message.at,
                source.extractor,
                e.confidence === 'traced' ? 'exact' : e.confidence,
              ),
            },
            type: e.message.type as 'info',
            ...(e.message.title ? { title: e.message.title } : {}),
            text: e.message.text,
          });
          this.edges.push({ from: screen.id, type: 'contains', to: id });
        }
        this.edges.push({
          from: actionId,
          type: 'triggers',
          to: id,
          ...(when.length ? { when } : {}),
          source,
        });
      } else if (e.target && !this.excluded(e.target)) {
        this.edges.push({
          from: actionId,
          type: 'navigates_to',
          to: e.target.id,
          mode: e.mode,
          ...(e.via ? { via: e.via } : {}),
          ...(when.length ? { when } : {}),
          source,
        });
      }
    }
  }

  // ── screens → nodes ────────────────────────────────────────────────────────────────────────

  /** Gives every screen its id; inline ones are named by their title. */
  async nameScreens(): Promise<void> {
    for (const s of [...this.screens.values()].sort(byKey)) {
      if (s.className) {
        // A class name another file of the app also declares gets its file's hash.
        const short = shortSymbol(s.key);
        const file = short.includes('#') ? short.slice(0, short.indexOf('#')) : undefined;
        s.id = `screen.${screenSlug(s.className)}${file ? `-${hash8(file)}` : ''}`;
        continue;
      }
      const root = s.tree && (await this.rootContainer(s.tree));
      const title = root ? readFirst(root, this.book.titles, this.text)[0]?.node : undefined;
      const text =
        title &&
        (keyOf(this.text, title)
          ? keyAnchor(keyOf(this.text, title) ?? '', this.keyEnds)
          : textOf(resolveText(this.text, title)));
      const base = `screen.${slug(text || (s.source.symbol && nameOf(s.source.symbol))?.replace(/^_+/, '') || 'dialog')}`;
      // A tab view's id is set below. Two other inline screens can slug alike
      // (`_show` and `show`, or two calls of one helper with different words).
      s.id = !text && s.drawerOf ? '' : s.tabOf ? base : this.uniqueId(base, s.key);
    }
    // A drawer built in place with no title is named after its screen and side.
    for (const s of [...this.screens.values()].sort(byKey)) {
      if (s.id || !s.drawerOf) continue;
      const owner = s.drawerOf.owner.id.slice('screen.'.length);
      s.id = `screen.${owner}_${s.drawerOf.side === 'end' ? 'end_drawer' : 'drawer'}`;
    }
    // A tab view built in place is named after its page and its tab.
    for (const s of [...this.screens.values()].sort(byKey)) {
      if (!s.tabOf) continue;
      s.id = `screen.${s.tabOf.owner.id.slice('screen.'.length)}_${this.tabName(s.tabOf.tab)}`;
    }
  }

  async emitScreens(): Promise<void> {
    for (const screen of this.entryScreens()) screen.entry = true;
    for (const s of this.screens.values()) {
      if (this.excluded(s)) continue;
      const root = s.tree && (await this.rootContainer(s.tree));
      const title = root ? readFirst(root, this.book.titles, this.text)[0] : undefined;
      const type: ScreenType =
        (['tab', 'drawer', 'dialog', 'sheet'] as const).find((t) => s.shownAs.has(t)) ?? 'page';
      this.nodes.set(s.id, {
        id: s.id,
        kind: 'screen',
        source: { ...s.source, extractor: 'dart/screens', confidence: s.confidence ?? 'exact' },
        type,
        title: title ? textId(this.text, title.node, root?.span ?? s.source) : null,
        routes: [...s.routes].sort(),
        entry: s.entry,
      });
      if (s.gates.length && s.gateSite) this.gate(s.id, [{ facts: s.gates, ...s.gateSite }], s);
    }
  }

  // ── conditions → nodes ─────────────────────────────────────────────────────────────────────

  emitConditions(): void {
    const rename = new Map<string, string>();
    const values = stateValues(
      [...this.stateChecks.keys()].map((k) => JSON.parse(k) as [string, string]),
    );
    for (const [key, placeholder] of this.stateChecks) {
      const id = `condition.state.${values.get(key) ?? ''}`;
      this.claim(id, key);
      rename.set(placeholder, id);
    }
    for (const c of this.conditionNodes) {
      const id = rename.get(c.id) ?? c.id;
      const seen = this.nodes.get(id);
      const source = this.edgeSource(c, 'dart/conditions', 'exact');
      if (seen && !before(source, seen.source)) continue;
      this.nodes.set(id, {
        id,
        kind: 'condition',
        source,
        type: c.fact.type,
        expression: c.fact.expression,
        ...(c.fact.platforms ? { platforms: c.fact.platforms } : {}),
      });
    }
    // Opaque conditions: named per screen by their expression's hash, so adding or removing
    // another test leaves their ids alone (a counter renumbered every later one). The same
    // expression at another place on the screen gets `_2`, `_3` in source order.
    const byScreen = new Map<
      string,
      typeof this.opaque extends Map<string, infer V> ? V[] : never
    >();
    for (const o of this.opaque.values()) {
      const list = byScreen.get(o.screen.id) ?? [];
      list.push(o);
      byScreen.set(o.screen.id, list);
    }
    for (const [screenId, list] of byScreen) {
      // Source order; on one line a test comes before its negation.
      const plain = (e: string) => e.replace(/^!\(?/, '').replace(/\)$/, '');
      list.sort((a, b) => {
        if (before(a.at, b.at)) return -1;
        if (before(b.at, a.at)) return 1;
        const [x, y] = [a.fact.expression, b.fact.expression];
        if (plain(x) !== plain(y)) return plain(x) < plain(y) ? -1 : 1;
        return x.startsWith('!') === y.startsWith('!') ? 0 : x.startsWith('!') ? 1 : -1;
      });
      const seen = new Map<string, number>();
      list.forEach((o) => {
        const n = (seen.get(o.fact.expression) ?? 0) + 1;
        seen.set(o.fact.expression, n);
        const id = `condition.opaque.${screenId.slice('screen.'.length)}_${hash8(o.fact.expression)}${n > 1 ? `_${n}` : ''}`;
        this.claim(id, `${o.screen.id}:${o.at.file}:${o.at.line}:${o.fact.expression}`);
        rename.set(o.id, id);
        this.nodes.set(id, {
          id,
          kind: 'condition',
          source: this.edgeSource(o.at, 'dart/conditions', 'exact'),
          type: 'opaque',
          expression: o.fact.expression,
        });
      });
    }
    const renamed = (when: string[]) => [...new Set(when.map((w) => rename.get(w) ?? w))].sort();
    for (const e of this.edges) {
      e.to = rename.get(e.to) ?? e.to;
      if (e.when) e.when = renamed(e.when);
    }
    // Conditions inside nodes: a screen's texts, an action's other effects and label
    // versions.
    for (const n of this.nodes.values()) {
      if (n.kind === 'screen') for (const t of n.texts ?? []) if (t.when) t.when = renamed(t.when);
      if (n.kind !== 'action') continue;
      for (const x of [...(n.effects ?? []), ...(n.label_variants ?? [])])
        if (x.when) x.when = renamed(x.when);
      n.effects?.sort((a, b) => {
        const [x, y] = [JSON.stringify(a), JSON.stringify(b)];
        return x < y ? -1 : x > y ? 1 : 0;
      });
    }
  }

  /**
   * Strings a fact uses only once effects are finished (`inbox.add(title: 'Message sent')`).
   * The inventory ran before that, so a string it called not explained is shown when a fact
   * now carries it.
   */
  private noteShownStrings(): void {
    const lines = new Set<string>();
    for (const fact of this.used.values()) {
      if (fact.source.file) lines.add(`${fact.source.file}:${fact.source.line}`);
    }
    for (const item of this.inventoryItems) {
      if (item.kind !== 'string' || item.use !== 'not_explained') continue;
      if (!lines.has(`${item.file}:${item.line}`)) continue;
      item.use = 'shown';
      delete item.reasons;
    }
  }

  result(): Extraction {
    this.noteShownStrings();
    const strings = new Set<string>();
    const refs = (n: object) => {
      for (const v of (n as { label_variants?: { label: string }[] }).label_variants ?? [])
        strings.add(v.label);
      for (const t of (n as { texts?: { text: string }[] }).texts ?? []) strings.add(t.text);
      for (const key of ['title', 'label', 'hint', 'message', 'text', 'usage_description']) {
        const v = (n as Record<string, unknown>)[key];
        if (typeof v === 'string') strings.add(v);
      }
      const missing = (n as { unresolved?: { candidates?: string[] }[] }).unresolved ?? [];
      for (const m of missing) for (const c of m.candidates ?? []) strings.add(c);
      for (const e of (n as { effects?: { texts?: string[] }[] }).effects ?? [])
        for (const t of e.texts ?? []) strings.add(t);
    };
    for (const n of [...this.nodes.values(), ...this.sectionNodes.values()]) refs(n);
    const final = finalStringIds(
      [...this.used.values()].filter(
        (s) => strings.has(s.id) || s.key !== null || this.table.has(s.id),
      ),
      this.text.defaultLocale,
    );
    for (const id of final.collisions) this.collisions.add(id);
    const remap = <T>(value: T): T => {
      if (typeof value === 'string') return (final.ids.get(value) ?? value) as T;
      if (Array.isArray(value)) return value.map(remap) as T;
      if (value !== null && typeof value === 'object')
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, remap(v)])) as T;
      return value;
    };
    const nodes = [
      ...[...this.nodes.values(), ...this.sectionNodes.values()].map(remap),
      ...final.strings,
    ].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    this.edges = this.edges.map(remap);
    const seen = new Set<string>();
    const edges = this.edges
      .filter((e) => {
        const key = JSON.stringify([
          e.from,
          e.type,
          e.to,
          e.mode ?? null,
          e.via ?? null,
          e.when ?? [],
        ]);
        return !seen.has(key) && seen.add(key);
      })
      .sort(compareEdges);
    // A submit's fields are its screen's, in the order the tree walk found them (UI order).
    const ids = new Set(nodes.map((n) => n.id));
    const submits = [...new Map(this.submitted.map((s) => [s.action, s])).values()]
      .filter((s) => ids.has(s.action))
      .map((s) => ({
        ...s,
        fields: [
          ...new Set(
            this.edges
              .filter((e) => e.type === 'contains' && e.from === s.screen && ids.has(e.to))
              .map((e) => e.to)
              .filter((id) => id.startsWith('field.')),
          ),
        ],
      }))
      .sort((a, b) => (a.action < b.action ? -1 : 1));
    return {
      nodes,
      edges,
      gaps: this.gaps.map(remap),
      submits,
      packagesRead: [...this.readPackages].sort(),
      collisions: [...this.collisions].sort(),
      inventory: this.inventoryItems,
      codeIndex: this.code,
      reached: [...this.reachedOn]
        .map(([symbol, keys]) => ({
          symbol,
          screens: [
            ...new Set(
              [...keys].flatMap((key) => {
                const id = this.screens.get(key)?.id;
                return id ? [id] : [];
              }),
            ),
          ].sort(),
        }))
        .sort((a, b) => (a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0)),
      excluded: this.leftOut(),
      generated: [...this.generated].sort(),
      openedAt: Object.fromEntries([...this.openedAt].sort(([a], [b]) => (a < b ? -1 : 1))),
      linkedPlaces: this.linked.flatMap((place) => {
        const screens = [
          ...new Set(
            place.keys.flatMap((key) => {
              const id = this.screens.get(key)?.id;
              return id ? [id] : [];
            }),
          ),
        ].sort();
        return screens.length === 0
          ? []
          : [{ file: place.file, line: place.line, symbol: place.symbol, texts: [], screens }];
      }),
    };
  }
}

// ── helpers ──────────────────────────────────────────────────────────────────────────────────

type Gate = Element['gates'][number];

/**
 * The places a text is shown, each with its tests, down to the fewest tests: a place
 * whose tests include another's adds nothing, and two places that differ only by the side of one
 * test (`wide ? Center(child: body) : body`) are one without it. In first-seen order.
 */
export function mergeShown(
  list: readonly { id: string; gates: readonly Gate[] }[],
): { id: string; gates: Gate[] }[] {
  const site = (g: Gate) => `${g.file}:${g.line}`;
  const sig = (g: Gate) => `${site(g)}:${JSON.stringify(g.facts)}`;
  const items = list.map((t, order) => ({
    id: t.id,
    gates: new Map(t.gates.map((g) => [sig(g), g])),
    order,
  }));
  const merge = (): boolean => {
    for (const a of items) {
      for (const b of items) {
        if (a === b || a.id !== b.id) continue;
        const onlyA = [...a.gates.keys()].filter((k) => !b.gates.has(k));
        const onlyB = [...b.gates.entries()].filter(([k]) => !a.gates.has(k));
        const [ka] = onlyA;
        const [gb] = onlyB;
        const sides =
          onlyA.length === 1 &&
          onlyB.length === 1 &&
          ka !== undefined &&
          gb !== undefined &&
          site(a.gates.get(ka) as Gate) === site(gb[1]);
        if (onlyA.length && !sides) continue;
        if (ka !== undefined) a.gates.delete(ka);
        a.order = Math.min(a.order, b.order);
        items.splice(items.indexOf(b), 1);
        return true;
      }
    }
    return false;
  };
  while (merge());
  return items
    .sort((x, y) => x.order - y.order)
    .map((t) => ({ id: t.id, gates: [...t.gates.values()] }));
}

/** The tests every one of these sets has (each by place and meaning). */
function sharedGates(sets: readonly { gates: readonly Gate[] }[]): Gate[] {
  const sig = (g: Gate) => `${g.file}:${g.line}:${JSON.stringify(g.facts)}`;
  const [first, ...rest] = sets;
  return (first?.gates ?? []).filter((g) =>
    rest.every((s) => s.gates.some((x) => sig(x) === sig(g))),
  );
}

function before(a: { file: string; line: number }, b: { file: string; line: number }): boolean {
  return a.file < b.file || (a.file === b.file && a.line < b.line);
}

/**
 * The words in a dialog or sheet, so two calls with different words stay apart: its string
 * literals, and what [words] gives for each read (a getter's or a translation key's text).
 */
function literalTexts(
  node: Ncm,
  words?: (n: Ncm) => string | undefined,
  out: string[] = [],
  depth = 0,
): string[] {
  if (depth > 40) return out;
  switch (node.t) {
    case 'literal':
      if (typeof node.value === 'string' && node.value) out.push(node.value);
      return out;
    case 'template':
      for (const part of node.parts) literalTexts(part, words, out, depth + 1);
      return out;
    case 'const':
      return literalTexts(node.value, words, out, depth + 1);
    case 'invoke':
      if (node.receiver) literalTexts(node.receiver, words, out, depth + 1);
      for (const arg of Object.values(node.args)) literalTexts(arg, words, out, depth + 1);
      return out;
    case 'conditional':
      literalTexts(node.then, words, out, depth + 1);
      if (node.else) literalTexts(node.else, words, out, depth + 1);
      return out;
    case 'list':
      for (const item of node.items) literalTexts(item, words, out, depth + 1);
      return out;
    case 'expr': {
      // A text read through a getter or a translation key (`t.home.title`, `l10n.deleteTitle`):
      // its words, so calls reading different texts are different words.
      const text = words?.(node);
      if (text) out.push(text);
      return out;
    }
    default:
      return out;
  }
}

function byKey(a: { key: string }, b: { key: string }): number {
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

/** A back handler's test with its `didPop` parameter (a closure's local, by name) as `false`. */
function stayed<T>(node: T, name: string): T {
  if (Array.isArray(node)) return node.map((x: unknown) => stayed(x, name)) as T;
  if (node === null || typeof node !== 'object') return node;
  const n = node as Record<string, unknown>;
  if (n.t === 'expr' && n.symbol === undefined && n.source === name)
    return { t: 'literal', value: false } as T;
  return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, stayed(v, name)])) as T;
}

export function compareEdges(a: EdgeFact, b: EdgeFact): number {
  const keyA = [a.from, a.type, a.to, a.mode ?? '', a.via ?? '', (a.when ?? []).join(',')];
  const keyB = [b.from, b.type, b.to, b.mode ?? '', b.via ?? '', (b.when ?? []).join(',')];
  for (let i = 0; i < keyA.length; i++) {
    const x = keyA[i] ?? '';
    const y = keyB[i] ?? '';
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/** A constant as a value to pair by: `v:<json>` for a literal (an index too), `s:<symbol>`. */
function valueKey(n: Ncm): string | undefined {
  if (n.t === 'literal') return `v:${JSON.stringify(n.value)}`;
  if (n.t === 'const') return n.value.t === 'literal' ? valueKey(n.value) : `s:${n.symbol}`;
  return undefined;
}

/** The one value a node can be, as a key, after decided tests. */
function onlyValueKey(e: { settledValues(n: Ncm): Ncm[] }, n: Ncm): string | undefined {
  const all = e.settledValues(n);
  return all.length === 1 && all[0] ? valueKey(all[0]) : undefined;
}

/**
 * A chain of tests on one value against constants (`switch (_layout) { Layout.list => A, … }`):
 * the value's key and each view with its constant; the last `else` has none. `anyLeft` takes
 * any value on the left (a builder's `index`), keyed `self`.
 */
function switchChain(
  node: Extract<Ncm, { t: 'conditional' }>,
  anyLeft = false,
): { key: string; views: { value: string | undefined; view: Ncm }[] } | undefined {
  const views: { value: string | undefined; view: Ncm }[] = [];
  let key: string | undefined;
  let n: Ncm | undefined = node;
  while (n?.t === 'conditional') {
    const c = n.cond;
    if (c.op !== 'eq' || c.left.t !== 'expr') return undefined;
    const k = anyLeft ? 'self' : c.left.symbol ? `f:${c.left.symbol}` : undefined;
    const value = valueKey(c.right);
    if (!k || value === undefined || (key && key !== k)) return undefined;
    key = k;
    views.push({ value, view: n.then });
    n = n.else ?? undefined;
  }
  if (n) views.push({ value: undefined, view: n });
  return key && views.length > 1 ? { key, views } : undefined;
}

/** The members read on the loop variable `name` inside `node` (`tier.label` → its symbol). */
/** The enum getter reads in a tree that carry their receiver, outermost first. */
function receiverReads(node: unknown, out: Extract<Ncm, { t: 'expr' }>[] = []) {
  if (Array.isArray(node)) for (const n of node) receiverReads(n, out);
  else if (node !== null && typeof node === 'object') {
    const n = node as Record<string, unknown>;
    if (n.t === 'expr' && n.receiver !== undefined) out.push(n as Extract<Ncm, { t: 'expr' }>);
    for (const v of Object.values(n)) receiverReads(v, out);
  }
  return out;
}

/** Whether a test reads `this` (a `switch (this)` case). */
function condReadsThis(node: unknown): boolean {
  if (Array.isArray(node)) return node.some(condReadsThis);
  if (node === null || typeof node !== 'object') return false;
  const n = node as Record<string, unknown>;
  if (n.t === 'expr' && n.source === 'this' && n.symbol === undefined) return true;
  return Object.values(n).some(condReadsThis);
}

/** A `switch (this)` body whose tests are written with [name] for `this` (`topic case billing`). */
function renameThis(node: Ncm, name: string): Ncm {
  if (node.t !== 'conditional' || !condReadsThis(node.cond)) return node;
  return {
    ...node,
    source: node.source.replace(/\bthis\b/g, name),
    then: renameThis(node.then, name),
    ...(node.else ? { else: renameThis(node.else, name) } : {}),
  };
}

/** [node] with the given nodes replaced; untouched parts keep their identity. */
function replaceNodes(node: unknown, by: ReadonlyMap<object, Ncm>): unknown {
  if (node === null || typeof node !== 'object') return node;
  const hit = by.get(node);
  if (hit) return hit;
  if (Array.isArray(node)) {
    const items = node.map((n) => replaceNodes(n, by));
    return items.some((x, i) => x !== node[i]) ? items : node;
  }
  let changed = false;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node)) {
    out[k] = replaceNodes(v, by);
    if (out[k] !== v) changed = true;
  }
  return changed ? out : node;
}

function eachReads(node: unknown, name: string, out = new Set<string>()): Set<string> {
  if (Array.isArray(node)) for (const n of node) eachReads(n, name, out);
  else if (node !== null && typeof node === 'object') {
    const n = node as Record<string, unknown>;
    if (n.t === 'expr' && n.each === name && n.source !== name && typeof n.symbol === 'string')
      out.add(n.symbol);
    for (const v of Object.values(n)) eachReads(v, name, out);
  }
  return out;
}

/** Every branch of a value (conditionals split, structured constants read through). */
function expandAll(node: Ncm, when: When[] = []): PathValue[] {
  if (node.t === 'conditional') {
    return [
      ...expandAll(node.then, [
        ...when,
        { cond: node.cond, source: node.source, holds: true, span: node.span },
      ]),
      ...(node.else
        ? expandAll(node.else, [
            ...when,
            { cond: node.cond, source: node.source, holds: false, span: node.span },
          ])
        : []),
    ];
  }
  if (node.t === 'const' && node.value.t !== 'literal' && node.value.t !== 'expr')
    return expandAll(node.value, when);
  return [{ node, when }];
}

/** `controller.onSymbolTapped` → its source path, to tell which object a call is made on. */
/** Whether a test reads the field `symbol`. */
function condReads(c: Cond, symbol: string): boolean {
  const reads = (n: Ncm): boolean =>
    (n.t === 'expr' && (n.symbol === symbol || n.notifier === symbol)) ||
    (n.t === 'invoke' && n.receiver !== undefined && reads(n.receiver));
  switch (c.op) {
    case 'not':
      return condReads(c.arg, symbol);
    case 'and':
    case 'or':
      return c.args.some((a) => condReads(a, symbol));
    case 'test':
    case 'is':
    case 'is_not':
      return reads(c.value);
    default:
      return reads(c.left) || reads(c.right);
  }
}

/** The same test, wherever it is written (`span`s aside). */
function sameCond(a: Cond, b: Cond): boolean {
  const plain = (c: Cond) => JSON.stringify(c, (k, v: unknown) => (k === 'span' ? undefined : v));
  return plain(a) === plain(b);
}

function receiverKey(n: Ncm | undefined): string | undefined {
  if (n === undefined) return undefined;
  if (n.t === 'expr') return n.source.replace(/[!?]/g, '');
  if (n.t === 'invoke') {
    const inner = receiverKey(n.receiver);
    const member = n.symbol.slice(n.symbol.lastIndexOf('.') + 1);
    return inner ? `${inner}.${member}` : n.symbol;
  }
  return undefined;
}

function receiverOf(call: Invoke): { receiver?: string } {
  const key = receiverKey(call.receiver);
  return key === undefined ? {} : { receiver: key };
}

function mentionsParam(c: Cond, isParam: (n: Ncm) => boolean): boolean {
  switch (c.op) {
    case 'not':
      return mentionsParam(c.arg, isParam);
    case 'and':
    case 'or':
      return c.args.some((a) => mentionsParam(a, isParam));
    case 'test':
    case 'is':
    case 'is_not':
      return isParam(c.value);
    default:
      return isParam(c.left) || isParam(c.right);
  }
}

/** A test on a map query's result (`features.isNotEmpty`), which only says the query found it. */
function mentionsQueried(c: Cond, e: Effect): boolean {
  return (
    e.queried !== undefined &&
    c.op === 'test' &&
    c.value.t === 'expr' &&
    !c.value.symbol?.startsWith('dart:core#bool')
  );
}

type ActionMissing = NonNullable<Fact<'action'>['unresolved']>[number];

/** Missing parts in the contract's order: by part, each once. */
function sortParts(parts: ActionMissing[]): ActionMissing[] {
  return parts.sort((a, b) => (a.part < b.part ? -1 : a.part > b.part ? 1 : 0));
}

/**
 * Why an action has no label: its label is a value only known at runtime
 * (`Text(user.name)`, `tr(key)` with a variable key), or Helpwright read something it couldn't turn
 * into text (an l10n key with no translation) or found no text at all. An action that shows
 * only an icon has no label to miss.
 */
function unlabeled(env: TextEnv, value: Ncm | undefined, icon: string | undefined) {
  if (value === undefined)
    return icon ? undefined : ({ part: 'label', reason: 'not_found' } as const);
  const runtime = (value.t === 'expr' || value.t === 'invoke') && keyOf(env, value) === undefined;
  return { part: 'label', reason: runtime ? 'runtime_value' : 'not_found' } as const;
}

/**
 * A test whose answer is known before the app runs, once the app's arguments are in place
 * (`if (danger)` with `danger: true`, `switch (order)` with `SortOrder.newest`): true, false, or
 * undefined when it depends on the run. Two values of one of the app's enums are equal only when
 * they are the same value; a parameter left out is `null`.
 */
function constantCond(
  c: Cond,
  isEnum: (symbol: string) => boolean = () => false,
): boolean | undefined {
  const enumValue = (n: Ncm) =>
    n.t === 'const' && n.value.t === 'invoke' && isEnum(n.value.symbol) ? n.symbol : undefined;
  const value = (n: Ncm) =>
    n.t === 'literal'
      ? n.value
      : n.t === 'const' && n.value.t === 'literal'
        ? n.value.value
        : enumValue(n);
  switch (c.op) {
    case 'test': {
      const v = value(c.value);
      return typeof v === 'boolean' ? v : undefined;
    }
    case 'not': {
      const v = constantCond(c.arg, isEnum);
      return v === undefined ? undefined : !v;
    }
    case 'and':
    case 'or': {
      const vs = c.args.map((a) => constantCond(a, isEnum));
      if (c.op === 'and')
        return vs.includes(false) ? false : vs.every((v) => v === true) ? true : undefined;
      return vs.includes(true) ? true : vs.every((v) => v === false) ? false : undefined;
    }
    case 'eq':
    case 'ne': {
      // A function passed in is never null (`if (onTap == null)` with `onTap: () => …`).
      const isNull = (n: Ncm) => value(n) === null;
      if (
        (c.left.t === 'closure' && isNull(c.right)) ||
        (c.right.t === 'closure' && isNull(c.left))
      )
        return c.op === 'ne';
      const [l, r] = [value(c.left), value(c.right)];
      if (l === undefined || r === undefined) return undefined;
      return (l === r) === (c.op === 'eq');
    }
    default:
      return undefined;
  }
}

/** The first native symbol (`UiKitView`, `invokeMethod`) inside a node, if any. */
function findNative(node: Ncm, native: ReadonlySet<string>, depth = 0): string | undefined {
  if (depth > 16) return undefined;
  for (const { node: n } of expandAll(node)) {
    if (n.t === 'invoke') {
      if (native.has(n.symbol)) return n.symbol;
      for (const a of Object.values(n.args)) {
        const found = findNative(a, native, depth + 1);
        if (found) return found;
      }
    } else if (n.t === 'list') {
      for (const i of n.items) {
        const found = findNative(i, native, depth + 1);
        if (found) return found;
      }
    }
  }
  return undefined;
}

/** The opposite comparison: `!(a < b)` is `a >= b`. */
function negate(c: Cond): Cond {
  const flip = { lt: 'ge', le: 'gt', gt: 'le', ge: 'lt', eq: 'ne', ne: 'eq' } as const;
  if (c.op in flip && 'left' in c) return { ...c, op: flip[c.op] };
  return c.op === 'not' ? c.arg : { op: 'not', arg: c };
}

function slotOf(path: string[]): string | undefined {
  const names = path.filter((n) => n !== 'child' && n !== 'children');
  const first = names[0];
  if (first === undefined || ['body', 'content', 'title', 'home', 'builder'].includes(first))
    return undefined;
  return names.slice(0, 2).join('.');
}

function symbolOfNode(n: Ncm): string | undefined {
  return n.t === 'expr' || n.t === 'invoke' || n.t === 'const' ? n.symbol : undefined;
}

function constNumber(n: Ncm | undefined): number | undefined {
  if (n?.t === 'literal') return typeof n.value === 'number' ? n.value : undefined;
  return n?.t === 'const' ? constNumber(n.value) : undefined;
}

function constBool(n: Ncm): boolean {
  return n.t === 'literal' ? n.value === true : n.t === 'const' ? constBool(n.value) : false;
}

/** `Icons.settings` → `settings`. */
/** A value read in two places as one key: the app field it is, else the code as written. */
function exprKey(n: Extract<Ncm, { t: 'expr' }>): string {
  return n.symbol && !n.symbol.startsWith('dart:') ? `f:${n.symbol}` : `s:${n.source}`;
}

function iconName(n: Ncm | undefined): string | undefined {
  const symbol = n && symbolOfNode(n);
  return symbol?.match(/#Icons\.(\w+)$/)?.[1];
}

function textOf(n: Ncm): string | undefined {
  if (n.t === 'template')
    return n.parts.map((p) => constText(p) ?? (p.t === 'expr' ? p.source : '')).join('');
  return constText(n);
}

/** `key: Key('account_button')` → `account_button`. */
function widgetKey(n: Invoke): string | undefined {
  const key = n.args.key;
  if (key?.t !== 'invoke') return undefined;
  const arg = key.args['0'];
  return arg ? constText(arg) : undefined;
}

const packageOf = symbolPackage;

/** A tear-off handler's method name: `_submit` → `submit`. */
function handlerName(n: Ncm | undefined, isApp: (symbol: string) => boolean): string | undefined {
  if (n?.t !== 'closure') return undefined;
  // A tear-off (`_submit`), or a closure that calls one of the app's methods (`() => _showPlace(p)`).
  const call =
    n.returns.length === 1 && n.returns[0]?.t === 'invoke' ? n.returns[0].symbol : undefined;
  const only = call && isApp(call) ? call : undefined;
  const symbol = n.symbol ?? only;
  const name = symbol
    ?.slice(Math.max(symbol.lastIndexOf('.'), symbol.indexOf('#')) + 1)
    .replace(/^_+/, '');
  return name?.replace(/([a-z\d])([A-Z])/g, '$1_$2');
}

/** Matches a concrete path (`/notes/42`) against route patterns (`/notes/:id`). */
function matchRoute(path: string, routes: Map<string, string>): string | undefined {
  const parts = path.split('/');
  for (const [pattern, key] of [...routes].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const p = pattern.split('/');
    const fits = (seg: string, i: number) =>
      seg.startsWith(':') ? parts[i] !== '' : seg === parts[i] && !seg.includes('\u0000');
    if (p.length === parts.length && p.every(fits)) return key;
  }
  return undefined;
}

/** Runs the engine on one app. */
export async function extract(input: ExtractInput): Promise<Extraction> {
  const e = new Engine(input);
  await e.index();
  await e.translationClasses();
  await e.findWrappers();
  await e.routesAndEntry();
  await e.routeDeclarations();
  await e.containerScreens();
  // Effects open more screens (dialogs, sheets, pushed widgets): walk until none is new. Then
  // the callbacks screen classes were handed, which may open more.
  const settle = async () => {
    do {
      while (await e.walkScreens()) {
        await e.nameScreens();
        await e.emitElements();
        await e.screenStarts();
        await e.triggerEffects();
        await e.emitMaps();
      }
    } while (await e.followHandedIn());
  };
  await settle();
  // The inventory and the index read every declaration. The linker turns what the walk missed
  // into facts, then the new screens are walked like any the effects opened.
  await e.takeInventory();
  await e.takeCodeIndex();
  await e.linkUnreached();
  await settle();
  e.noteHandedChanges();
  e.noteUnplacedPages();
  await e.emitScreens();
  e.emitSections();
  e.emitRouteGroups();
  e.emitPlatform(input.permissions ?? [], input.deepLinks ?? []);
  e.emitDrawerButtons();
  e.finishEffects();
  e.stackStarts();
  e.emitStartGates();
  e.mergeCopies();
  await e.noteReaches();
  await e.noteOpenedAt();
  e.emitTexts();
  e.emitConditions();
  for (const handle of [...new Set(input.query.unread)].sort()) {
    e.gaps.push({ kind: 'unread_declaration', file: '', line: 0, detail: handle });
  }
  return e.result();
}

export type { Effect, Element, Screen };
