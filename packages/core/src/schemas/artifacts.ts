/**
 * The artifacts contract (–§2): nodes, edges, the scan manifest and the derived indexes.
 *
 * This is the logical model. How it is split into files (`screens/<id>.json`, `edges.jsonl`,
 * `strings/<locale>.json`, …) is the writer's job.
 *
 * Portability: nothing here is Flutter-specific. Screens, actions, fields, messages,
 * conditions and deep links exist in React, React Native, SwiftUI and Compose too. `slot` is a
 * generic "where on the screen" path (Flutter `appBar.actions`, SwiftUI `toolbar`, a React prop).
 * Permissions are per platform (Info.plist, AndroidManifest, browser APIs).
 */
import * as z from 'zod';
import {
  FilePath,
  Hash,
  Locale,
  Platform,
  RelativePath,
  ReadableVersion,
  Source,
  VersionRange,
  schemaRegistry,
} from './common.ts';

export const NODE_KINDS = [
  'screen',
  'action',
  'field',
  'validation',
  'message',
  'setting',
  'condition',
  'permission',
  'deep_link',
  'string',
  'nav_section',
  'route_group',
  'policy',
] as const;
export const NodeKind = z.enum(NODE_KINDS);
export type NodeKind = z.infer<typeof NodeKind>;

/** One id segment: letters (any script), digits, `_`, `-`. Ids are NFC-normalized. */
const SEGMENT = String.raw`[\p{L}\p{N}_-]+`;

/** A node id with one of the given kinds as prefix: `screen.login`, `action.login.forgot_password`. */
export function nodeId(...kinds: NodeKind[]) {
  const pattern = new RegExp(String.raw`^(?:${kinds.join('|')})(?:\.${SEGMENT})+$`, 'u');
  return z.string().regex(pattern, `expected a ${kinds.join(' | ')} id`);
}
export const NodeId = nodeId(...NODE_KINDS);

/** The kind encoded in a node id (`action.login.x` → `action`), or undefined if it has none. */
export function kindOfId(id: string): NodeKind | undefined {
  const prefix = id.slice(0, id.indexOf('.'));
  return (NODE_KINDS as readonly string[]).includes(prefix) ? (prefix as NodeKind) : undefined;
}

/** Visible text is always a `string` node, so it is known in every locale. `null` = no static text. */
const TextRef = nodeId('string').nullable();

/** Where on its screen an element sits, as a slot path: `appBar.actions`, `floatingActionButton`. */
const Slot = z
  .string()
  .regex(/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/, 'expected a slot path like appBar.actions');

const base = <K extends NodeKind>(kind: K) => ({
  id: nodeId(kind),
  kind: z.literal(kind),
  source: Source,
  hash: z.strictObject({ meaning: Hash, text: Hash }),
});

/**
 * Conditions that must all hold for an effect to happen: the `if`s, ternaries and early returns
 * around the call in the handler (`state is LoginSuccess`, `!measuring`). Sorted, no duplicates.
 * Omitted when the effect always happens. The same effect under different conditions is two edges.
 */
const When = z
  .array(nodeId('condition'))
  .min(1)
  .refine(
    (ids) => ids.every((id, i) => i === 0 || (ids[i - 1] ?? '') < id),
    'expected sorted condition ids without duplicates',
  );

export const ScreenNode = z.strictObject({
  ...base('screen'),
  /** How it appears: a full page, a dialog, a bottom sheet, a tab's content, or a side drawer. */
  type: z.enum(['page', 'dialog', 'sheet', 'tab', 'drawer']),
  title: TextRef,
  /** Route patterns that open this screen, sorted. Empty when it's only opened by pushing a widget. */
  routes: z.array(z.string().min(1)),
  /** True for the screen(s) the app starts on. */
  entry: z.boolean(),
  /**
   * The other texts it shows, in screen order: headings, captions, chips, empty states.
   * Not its title, nor a label, hint or message of anything it contains. `when`: the conditions
   * it shows under, as on edges (a text shown on both sides of a test has none from that test).
   * Omitted when there are none.
   */
  texts: z
    .array(z.strictObject({ text: nodeId('string'), when: When.optional() }))
    .min(1)
    .optional(),
});

export const ActionNode = z.strictObject({
  ...base('action'),
  element: z.enum([
    'button',
    'icon_button',
    'fab',
    'list_item',
    'menu_item',
    'tab',
    'toggle',
    /** A slider: the user drags to pick a number in `range`. */
    'slider',
    'link',
    /** A tappable marker or map layer. Its label is null when the items come from data. */
    'map_feature',
    /** A part of the screen used by a gesture, not a control: a row swiped away, a pulled list. */
    'area',
  ]),
  /** How the user does it, when it isn't a tap. */
  gesture: z.enum(['long_press', 'double_tap', 'swipe', 'drag', 'pull_to_refresh']).optional(),
  label: TextRef,
  /**
   * When a test picks the label (`busy ? 'Sending…' : 'Send'`): every version, each with
   * the conditions it shows under, in code order. `label` is the first one.
   */
  label_variants: z
    .array(
      z.strictObject({
        label: nodeId('string'),
        when: When.optional(),
      }),
    )
    .min(2)
    .optional(),
  /** Icon name when the element shows one (`settings`, `more_vert`). */
  icon: z.string().min(1).optional(),
  slot: Slot.optional(),
  /**
   * A slider's numbers, each when constant: the lowest and highest it can pick, how many
   * steps between them (none: any value), and where it starts (`value`).
   */
  range: z
    .strictObject({
      min: z.number().optional(),
      max: z.number().optional(),
      divisions: z.number().int().positive().optional(),
      value: z.number().optional(),
    })
    .refine((r) => Object.keys(r).length > 0, 'expected at least one known number')
    .optional(),
  /**
   * What it does besides opening a screen or showing a message, sorted by kind, then
   * target. `close`: closes the screen, dialog or sheet it is on. `open_url`: opens a link outside
   * the app (`target`: the URL, when constant). `share`, `pick_file`, `copy`: the system's share
   * sheet, file or photo picker, clipboard. `change`: changes a value the app keeps (`target`: the
   * field, `Class.field`), which the screen may show differently afterwards; its `texts` are the
   * known texts it writes into fields a screen shows (a milestone's or notification's title),
   * in code order. `when`: as on edges.
   */
  effects: z
    .array(
      z.strictObject({
        kind: z.enum(['close', 'open_url', 'share', 'pick_file', 'copy', 'change']),
        target: z.string().min(1).optional(),
        texts: z.array(nodeId('string')).min(1).optional(),
        when: When.optional(),
      }),
    )
    .min(1)
    .optional(),
  /**
   * Missing parts: what Helpwright proved the action has but couldn't find,
   * sorted by part. Every action without a label lists it here, with why, except one
   * that shows only an icon (`label: null` with its `icon`).
   * `candidates` are the string ids of the texts the app passes to the widget at this call
   * site, in parameter order: facts about the code, never promoted to the label.
   */
  unresolved: z
    .array(
      z.strictObject({
        part: z.enum(['label', 'effect']),
        /**
         * Where the trail ended: a value only known at runtime (`Text(user.name)`, a function the
         * code was handed: `widget.onRelease(id)`), native code, the safety budget; or
         * `not_found`: for a label, no text Helpwright could read (an l10n key with no translation, a
         * widget it doesn't know, nothing at all); for an effect, code no rule describes and Helpwright
         * can't read (`symbol` is where). An action with no effect and no missing effect does
         * nothing. A missing effect may sit next to effects that were found: one of the
         * functions handed to a method declared without a body only calls a function Helpwright doesn't know.
         */
        reason: z.enum(['runtime_value', 'native_code', 'budget', 'not_found']),
        symbol: z.string().min(1).optional(),
        /** A missing effect: where the trail was lost. Not part of the hashes. */
        file: FilePath.optional(),
        line: z.int().min(1).optional(),
        candidates: z.array(nodeId('string')).min(1).optional(),
      }),
    )
    .min(1)
    .refine(
      (parts) => parts.every((p, i) => i === 0 || (parts[i - 1]?.part ?? '') < p.part),
      'expected missing parts sorted by part, each once',
    )
    .optional(),
  /**
   * App functions the handler reaches: where to read the rule behind the tap.
   * Helpwright does not say what a function does. Widget classes, their constructors and `build`
   * are left out. Sorted by file, line and symbol. Omitted when the handler reaches none.
   * Not part of either hash: moving a function does not change what the button does.
   */
  reaches: z
    .array(
      z.strictObject({
        symbol: z.string().min(1),
        file: FilePath,
        line: z.int().min(1),
      }),
    )
    .min(1)
    .refine((items) => {
      const order = (a: (typeof items)[number], b: (typeof items)[number]) => {
        if (a.file !== b.file) return a.file < b.file ? -1 : 1;
        if (a.line !== b.line) return a.line - b.line;
        if (a.symbol !== b.symbol) return a.symbol < b.symbol ? -1 : 1;
        return 0;
      };
      return items.every((item, i) => {
        const prev = items[i - 1];
        return i === 0 || (prev !== undefined && order(prev, item) < 0);
      });
    }, 'expected reaches sorted by file, line and symbol, without duplicates')
    .optional(),
});

/** What kind of input a field takes (shared with profiles, which map keyboard types to it). */
export const InputType = z.enum([
  'text',
  'multiline',
  'number',
  'phone',
  'email',
  'url',
  'datetime',
  'name',
  'address',
]);
export type InputType = z.infer<typeof InputType>;

export const FieldNode = z.strictObject({
  ...base('field'),
  label: TextRef,
  hint: TextRef.optional(),
  input_type: InputType,
  required: z.boolean(),
  /** Obscured input (passwords, PINs). */
  secure: z.boolean(),
  slot: Slot.optional(),
});

export const ValidationNode = z.strictObject({
  ...base('validation'),
  /** `required`, `email`, `min_length:8`, `max_length:20`, `pattern`, `custom`, … */
  rule: z.string().regex(/^[a-z_]+(?::\S+)?$/, 'expected a rule like required or min_length:8'),
  message: TextRef,
});

export const MessageNode = z.strictObject({
  ...base('message'),
  type: z.enum(['error', 'success', 'info', 'dialog', 'empty_state', 'confirmation']),
  /** A second, heading text some messages have (`Get.snackbar(title, message)`, a dialog title). */
  title: TextRef.optional(),
  text: TextRef,
});

export const SettingNode = z.strictObject({
  ...base('setting'),
  type: z.enum(['toggle', 'choice', 'slider', 'text']),
  label: TextRef,
  default: z.union([z.string(), z.number(), z.boolean()]).optional(),
  /** Storage key the value is saved under, when constant (`dark_mode`). */
  persisted_key: z.string().min(1).optional(),
  slot: Slot.optional(),
});

export const ConditionNode = z
  .strictObject({
    ...base('condition'),
    /** `opaque` = not recognized by any rule; `expression` is then the raw source. */
    type: z.enum(['auth', 'plan', 'role', 'platform', 'flag', 'permission', 'state', 'opaque']),
    /** Normalized expression (`plan == premium`, `platform in [android, ios]`) or raw source. */
    expression: z.string().min(1),
    /** For `platform`: the platforms on which the condition is true. */
    platforms: z.array(Platform).min(1).optional(),
  })
  .refine((c) => (c.type === 'platform') === (c.platforms !== undefined), {
    message: 'platforms is required for platform conditions and not allowed otherwise',
    path: ['platforms'],
  });

export const PermissionNode = z.strictObject({
  ...base('permission'),
  platform: Platform,
  /** Platform name: `NSCameraUsageDescription`, `android.permission.CAMERA`. */
  name: z.string().min(1),
  usage_description: TextRef,
});

export const DeepLinkNode = z.strictObject({
  ...base('deep_link'),
  /** `shoply://orders/:id`, `https://shoply.com/orders/*`. The target is the `opens` edge. */
  pattern: z.string().min(1),
});

export const StringNode = z.strictObject({
  ...base('string'),
  /** The l10n key, or null for a literal written in code. */
  key: z.string().min(1).nullable(),
  /** Text per locale. Runtime values appear as `{name}` placeholders. */
  values: z
    .record(Locale, z.string())
    .refine((v) => Object.keys(v).length > 0, 'at least one locale is required'),
  /** Names of the `{name}` placeholders, when the text is a template. */
  params: z.array(z.string().min(1)).min(1).optional(),
});

export const NavSectionNode = z.strictObject({
  ...base('nav_section'),
  type: z.enum(['tab', 'drawer_item', 'menu_section']),
  label: TextRef,
  icon: z.string().min(1).optional(),
});

export const RouteGroupNode = z.strictObject({
  ...base('route_group'),
  /** Shared route prefix: `/orders`. */
  prefix: z.string().regex(/^\/\S*$/, 'expected a route prefix starting with /'),
});

/** A human-authored fact from `.helpwright/policies/*.md` (refund window, support hours). */
export const PolicyNode = z.strictObject({
  ...base('policy'),
  title: z.string().min(1),
  body: z.string().min(1),
  /** Semver range of app versions the policy applies to. */
  applies_to: VersionRange.optional(),
});

export const ArtifactNode = z.discriminatedUnion('kind', [
  ScreenNode,
  ActionNode,
  FieldNode,
  ValidationNode,
  MessageNode,
  SettingNode,
  ConditionNode,
  PermissionNode,
  DeepLinkNode,
  StringNode,
  NavSectionNode,
  RouteGroupNode,
  PolicyNode,
]);
export type ArtifactNode = z.infer<typeof ArtifactNode>;

// ── Edges ────────────────────────────────────────────────────────────────────────────────────

/** Allowed endpoints per edge type. */
export const EDGE_ENDPOINTS = {
  contains: { from: ['screen'], to: ['action', 'field', 'message', 'setting'] },
  /** From a screen: it moves on by itself, with no tap (a splash screen). */
  navigates_to: { from: ['action', 'screen'], to: ['screen'] },
  triggers: { from: ['action'], to: ['message'] },
  validates: { from: ['field'], to: ['validation'] },
  gated_by: { from: ['screen', 'action', 'field', 'setting', 'nav_section'], to: ['condition'] },
  reached_via: { from: ['screen'], to: ['nav_section'] },
  in_group: { from: ['screen'], to: ['route_group'] },
  opens: { from: ['deep_link'], to: ['screen'] },
  requires: { from: ['screen', 'action'], to: ['permission'] },
} as const satisfies Record<string, { from: readonly NodeKind[]; to: readonly NodeKind[] }>;
export type EdgeType = keyof typeof EDGE_ENDPOINTS;

function edge<T extends EdgeType>(type: T) {
  const { from, to } = EDGE_ENDPOINTS[type];
  return {
    from: nodeId(...from),
    type: z.literal(type),
    to: nodeId(...to),
    /** Where the relation was found. Omitted for relations computed by the engine (route groups). */
    source: Source.optional(),
  };
}

/** What starts a navigation that isn't a tap or a screen opening. */
const Via = z.enum(['listener', 'back', 'redirect', 'app_event']);

export const ArtifactEdge = z.discriminatedUnion('type', [
  z.strictObject(edge('contains')),
  z.strictObject({
    ...edge('navigates_to'),
    /** How the target opens: a new page, replacing the current one, a tab switch, a dialog or a sheet. */
    mode: z.enum(['push', 'replace', 'tab', 'dialog', 'sheet', 'drawer']),
    /**
     * What starts it when not a tap or the screen opening: a listener on state the
     * tap changed (`listener`, from the tap), a back handler (`back`, from the screen), a route
     * redirect or guard (`redirect`, from the guarded screen; a router-wide one from the entry
     * screens), or an app-level handler started from `main` (`app_event`, from the entry
     * screens: deep links, shared files, notifications).
     */
    via: Via.optional(),
    when: When.optional(),
  }),
  z.strictObject({ ...edge('triggers'), when: When.optional() }),
  z.strictObject(edge('validates')),
  z.strictObject(edge('gated_by')),
  z.strictObject(edge('reached_via')),
  z.strictObject(edge('in_group')),
  z.strictObject(edge('opens')),
  z.strictObject(edge('requires')),
]);
export type ArtifactEdge = z.infer<typeof ArtifactEdge>;

// ── Manifest ─────────────────────────────────────────────────────────────────────────────────

const Count = z.int().min(0);

/**
 * How much of the inventory the walk explained. UI items are texts, fields, navigation,
 * dialogs, sheets, drawers and messages. Strings are counted on their own: shown, not UI (with
 * the reason), or not explained. Not-UI strings stay out of the UI share.
 */
const InventoryCoverage = z.strictObject({
  ui: z.strictObject({
    total: Count,
    explained: Count,
    linked: Count,
  }),
  strings: z.strictObject({
    shown: Count,
    not_ui: Count,
    not_explained: Count,
    /** How many not-UI strings carry each reason (`log`, `url`, `key`, …). Keys are sorted. */
    reasons: z.record(z.string().min(1), Count),
  }),
});

/**
 * Facts about one scan. It holds no git commit and no scan time: the artifacts must be
 * byte-identical for the same code, and `helpwright check` compares it with the committed copy. The
 * commit is recorded in the release bundle instead.
 */
export const Manifest = z.strictObject({
  schema_version: ReadableVersion,
  tool: z.strictObject({ name: z.string().min(1), version: z.string().min(1) }),
  app: z.strictObject({
    name: z.string().min(1),
    /** Version from the app manifest (`2.4.0+12`), or null when it has none. */
    version: z.string().min(1).nullable(),
    /** App root relative to the repo root (`.` or `apps/mobile`). */
    root: z.union([z.literal('.'), RelativePath]),
  }),
  stack: z.strictObject({
    language: z.enum(['dart', 'typescript', 'kotlin', 'swift']),
    framework: z.string().min(1),
  }),
  platforms: z.array(Platform),
  locales: z.array(Locale).min(1),
  default_locale: Locale,
  /** Profile modules that were active, e.g. `flutter/core`, `flutter/go_router`, and `helpwright.yaml` when the project adds rules. */
  profiles: z.array(
    z.union([z.string().regex(/^[a-z0-9_-]+\/[a-z0-9_-]+$/), z.literal('helpwright.yaml')]),
  ),
  /** Toolchain versions, e.g. `{ "dart": "3.11.5", "flutter": "3.41.8" }`. */
  toolchain: z.record(z.string().min(1), z.string().min(1)),
  coverage: z.strictObject({
    nodes: z.partialRecord(NodeKind, Count),
    edges: Count,
    actions_labeled: Count,
    confidence: z.strictObject({ exact: Count, inferred: Count, traced: Count }),
    opaque_ui: Count,
    opaque_conditions: Count,
    unresolved_effects: Count,
    unresolved_strings: Count,
    orphan_screens: Count,
    /** Dependencies that look UI-relevant but have no profile module (navigation may be partial). */
    packages_without_profile: z.array(z.string().min(1)),
    /** Inventory items the walk explained, and the string classification. */
    inventory: InventoryCoverage,
  }),
});
export type Manifest = z.infer<typeof Manifest>;

// ── Derived indexes ────────────────────────────────────────────────────────────

/**
 * Shortest paths to every screen: from the entry points (entry screens, tabs) first; a screen no
 * entry reaches gets its paths from a root instead, so one link Helpwright can't read near the
 * top costs that link, not every screen below it.
 */
export const PathsIndex = z.strictObject({
  entries: z.array(nodeId('screen', 'nav_section')),
  /**
   * The orphans: screens no entry reaches and nothing Helpwright read opens (in a loop of screens that
   * only open each other, the first by id). Paths to the screens below them start there. Omitted
   * when there are none.
   */
  roots: z.array(nodeId('screen')).optional(),
  screens: z.array(
    z.strictObject({
      screen: nodeId('screen'),
      paths: z.array(
        z.strictObject({
          start: nodeId('screen', 'nav_section'),
          /**
           * `action` is the screen itself when it moves on without a tap; `via` is the
           * edge's, when not a tap or the screen opening.
           */
          hops: z.array(
            z.strictObject({
              action: nodeId('action', 'screen'),
              to: nodeId('screen'),
              via: Via.optional(),
            }),
          ),
        }),
      ),
    }),
  ),
});

/** Candidate flows: ordered steps that end in a submit action, a success message or a state change. */
export const FlowsIndex = z.array(
  z.strictObject({
    id: z
      .string()
      .regex(new RegExp(String.raw`^flow(?:\.${SEGMENT})+$`, 'u'), 'expected a flow.<slug> id'),
    steps: z.array(nodeId('screen', 'action', 'field', 'setting', 'message')).min(1),
    end_reason: z.enum(['submit', 'success_message', 'state_change']),
  }),
);

/** Every error message (or validation message) with where it appears and what causes it. */
export const ErrorsIndex = z.array(
  z.strictObject({
    message: nodeId('message', 'validation'),
    screens: z.array(nodeId('screen')),
    triggers: z.array(nodeId('action')),
    fields: z.array(nodeId('field')),
    conditions: z.array(nodeId('condition')),
  }),
);

/**
 * What the scan saw but couldn't turn into facts, one entry per distinct gap, sorted by kind,
 * detail, file, line. `helpwright status` lists them; the manifest's coverage counts them. Location is
 * omitted when the trail has none (a handler passed in as a plain value).
 */
export const GapsIndex = z.array(
  z.strictObject({
    /**
     * `opaque_ui`: UI code no rule understood (detail = its source). `unresolved_effect`: a
     * handler whose effect wasn't found (detail = the call or expression). `unresolved_string`:
     * an l10n key no translation file has. `unknown_route`: a navigation call whose target screen
     * wasn't found. `unread_declaration`: code the analyzer couldn't give back (detail = handle).
     * Not covered: `orphan_screen`, a screen no path reaches (detail = screen id; `opened_at`
     * says where code that runs creates it).
     * `unreached_ui`, a text, field, navigation, dialog, sheet, drawer or message the walk did
     * not explain (detail = that kind; `symbol` is the enclosing declaration; `texts` are the
     * words known there). `unexplained_string`, a string that is neither shown nor not-UI
     * (detail = `string`; `texts` holds the one string). `unreached_declaration`, a declaration
     * the walk never entered (detail = its kind: `method`, `function`, `field`, …).
     * `unreached_widget` is the older class-level gap; scans no longer write it.
     * `unplaced_page`, one of the app's widgets a route table entry creates, where Helpwright
     * couldn't read the entry (detail = the widget's class; the place is the entry): a page Helpwright
     * found in the code but couldn't make a screen of or place.
     */
    kind: z.enum([
      'opaque_ui',
      'orphan_screen',
      'unexplained_string',
      'unknown_route',
      'unplaced_page',
      'unread_declaration',
      'unreached_declaration',
      'unreached_ui',
      'unreached_widget',
      'unresolved_effect',
      'unresolved_string',
    ]),
    detail: z.string().min(1),
    /** The enclosing declaration (`PinSheet.show`), when the gap is a place in the code. */
    symbol: z.string().min(1).optional(),
    /** Words known at that place. Omitted when none are. */
    texts: z.array(z.string().min(1)).min(1).optional(),
    /**
     * `orphan_screen` only: up to five places in code the app can run (reached from
     * `main`) that create the screen or call a route that names it, sorted by file and line.
     * Omitted when Helpwright found none (not proof: it can miss a call, and it doesn't read native
     * code). With places, Helpwright lost the
     * trail there. A route table entry is a place only when a navigate call whose route Helpwright
     * couldn't read might open it.
     */
    opened_at: z
      .array(z.strictObject({ symbol: z.string().min(1), file: FilePath, line: z.int().min(1) }))
      .min(1)
      .max(5)
      .optional(),
    file: FilePath.optional(),
    line: z.int().min(1).optional(),
  }),
);
export type GapsIndex = z.infer<typeof GapsIndex>;

/**
 * The first file an agent reads (`overview.json`): the app at a glance,
 * computed from the rest of the artifacts, small enough to read at once. Texts are in the
 * default locale (`null` = no static text); the screen files hold their string ids.
 */
export const Overview = z.strictObject({
  app: z.strictObject({
    name: z.string().min(1),
    version: z.string().min(1).nullable(),
    root: z.union([z.literal('.'), RelativePath]),
  }),
  default_locale: Locale,
  locales: z.array(Locale).min(1),
  platforms: z.array(Platform),
  /** Where the app starts: nav sections and entry screens (`derived/paths.json` entries). */
  entries: z.array(nodeId('screen', 'nav_section')),
  /** The orphans (`derived/paths.json` roots): screens Helpwright found but can't place. */
  roots: z.array(nodeId('screen')).optional(),
  sections: z.array(
    z.strictObject({
      id: nodeId('nav_section'),
      type: NavSectionNode.shape.type,
      label: z.string().nullable(),
      icon: z.string().min(1).optional(),
      /** The screens reached via this section. */
      screens: z.array(nodeId('screen')),
    }),
  ),
  screens: z.array(
    z.strictObject({
      id: nodeId('screen'),
      type: ScreenNode.shape.type,
      title: z.string().nullable(),
      routes: z.array(z.string().min(1)),
      entry: z.boolean(),
      /** `file:line` of the screen in the code. */
      source: z.string().min(1),
      /** The screens its actions navigate to. */
      opens: z.array(nodeId('screen')),
      /** What it contains, by kind (`action`, `field`, `message`, `setting`). */
      contains: z.partialRecord(z.enum(['action', 'field', 'message', 'setting']), Count),
      /** No path from an entry reaches it. */
      orphan: z.boolean(),
    }),
  ),
  flows: z.array(z.strictObject({ id: z.string().min(1), screen: nodeId('screen'), steps: Count })),
  counts: z.strictObject({
    nodes: z.partialRecord(NodeKind, Count),
    /** Screens by type: only pages and tabs are screens to users; the rest open over a page. */
    screens: z.partialRecord(ScreenNode.shape.type, Count),
    edges: Count,
  }),
  /** Gaps by kind; each one, with `file:line`, is in `derived/gaps.json`. */
  gaps: z.partialRecord(GapsIndex.element.shape.kind, Count),
  /** The same inventory counts as the manifest, so the first file carries the coverage number. */
  inventory: InventoryCoverage,
});
export type Overview = z.infer<typeof Overview>;

/**
 * A all the artifacts in one value. Besides the shapes, it checks integrity: ids are unique, and every id
 * referenced by an edge, a text field or a derived index exists with the right kind.
 */
export const Artifacts = z
  .strictObject({
    manifest: Manifest,
    nodes: z.array(ArtifactNode),
    edges: z.array(ArtifactEdge),
    derived: z.strictObject({
      paths: PathsIndex,
      flows: FlowsIndex,
      errors: ErrorsIndex,
      gaps: GapsIndex,
    }),
  })
  .superRefine((artifacts, ctx) => {
    const ids = new Set<string>();
    artifacts.nodes.forEach((n, i) => {
      if (ids.has(n.id))
        ctx.addIssue({
          code: 'custom',
          message: `duplicate node id ${n.id}`,
          path: ['nodes', i, 'id'],
        });
      ids.add(n.id);
    });
    // Every [id, path] that must point at an existing node.
    const refs: [string | null | undefined, PropertyKey[]][] = [];
    artifacts.nodes.forEach((n, i) => {
      if (n.kind === 'action') {
        n.unresolved?.forEach((u, j) =>
          u.candidates?.forEach((c, k) =>
            refs.push([c, ['nodes', i, 'unresolved', j, 'candidates', k]]),
          ),
        );
        n.label_variants?.forEach((v, j) => {
          refs.push([v.label, ['nodes', i, 'label_variants', j, 'label']]);
          v.when?.forEach((c, k) => refs.push([c, ['nodes', i, 'label_variants', j, 'when', k]]));
        });
        n.effects?.forEach((x, j) => {
          x.texts?.forEach((c, k) => refs.push([c, ['nodes', i, 'effects', j, 'texts', k]]));
          x.when?.forEach((c, k) => refs.push([c, ['nodes', i, 'effects', j, 'when', k]]));
        });
      }
      if (n.kind === 'screen')
        n.texts?.forEach((t, j) => {
          refs.push([t.text, ['nodes', i, 'texts', j, 'text']]);
          t.when?.forEach((c, k) => refs.push([c, ['nodes', i, 'texts', j, 'when', k]]));
        });
      if (n.kind === 'policy') return; // human-written, its title is plain text
      for (const key of [
        'title',
        'label',
        'hint',
        'message',
        'text',
        'usage_description',
      ] as const) {
        if (key in n)
          refs.push([
            (n as Record<string, unknown>)[key] as string | null | undefined,
            ['nodes', i, key],
          ]);
      }
    });
    const edgeKeys = new Set<string>();
    artifacts.edges.forEach((e, i) => {
      refs.push([e.from, ['edges', i, 'from']], [e.to, ['edges', i, 'to']]);
      const when = 'when' in e ? e.when : undefined;
      when?.forEach((id, j) => refs.push([id, ['edges', i, 'when', j]]));
      const key = JSON.stringify([
        e.from,
        e.type,
        e.to,
        'mode' in e ? e.mode : null,
        'via' in e ? (e.via ?? null) : null,
        when ?? [],
      ]);
      if (edgeKeys.has(key))
        ctx.addIssue({ code: 'custom', message: `duplicate ${e.type} edge`, path: ['edges', i] });
      edgeKeys.add(key);
    });
    const { paths, flows, errors } = artifacts.derived;
    const at = (...path: PropertyKey[]) => ['derived', ...path];
    paths.entries.forEach((id, i) => {
      refs.push([id, at('paths', 'entries', i)]);
    });
    paths.screens.forEach((s, i) => {
      refs.push([s.screen, at('paths', 'screens', i, 'screen')]);
      s.paths.forEach((p, j) => {
        refs.push([p.start, at('paths', 'screens', i, 'paths', j, 'start')]);
        p.hops.forEach((h, k) => {
          refs.push([h.action, at('paths', 'screens', i, 'paths', j, 'hops', k, 'action')]);
          refs.push([h.to, at('paths', 'screens', i, 'paths', j, 'hops', k, 'to')]);
        });
      });
    });
    flows.forEach((f, i) => {
      f.steps.forEach((id, j) => refs.push([id, at('flows', i, 'steps', j)]));
    });
    errors.forEach((e, i) => {
      refs.push([e.message, at('errors', i, 'message')]);
      for (const key of ['screens', 'triggers', 'fields', 'conditions'] as const) {
        e[key].forEach((id, j) => refs.push([id, at('errors', i, key, j)]));
      }
    });
    for (const [id, path] of refs) {
      if (id != null && !ids.has(id))
        ctx.addIssue({ code: 'custom', message: `unknown node ${id}`, path });
    }
  });
export type Artifacts = z.infer<typeof Artifacts>;

ArtifactNode.register(schemaRegistry, {
  id: 'artifacts-node',
  description: 'A artifact node',
});
ArtifactEdge.register(schemaRegistry, {
  id: 'artifacts-edge',
  description: 'A artifact edge',
});
Manifest.register(schemaRegistry, {
  id: 'artifacts-manifest',
  description: 'Artifacts scan manifest',
});
PathsIndex.register(schemaRegistry, {
  id: 'artifacts-paths',
  description: 'Derived index: paths to screens',
});
FlowsIndex.register(schemaRegistry, {
  id: 'artifacts-flows',
  description: 'Derived index: candidate flows',
});
ErrorsIndex.register(schemaRegistry, {
  id: 'artifacts-errors',
  description: 'Derived index: error messages',
});
Overview.register(schemaRegistry, {
  id: 'artifacts-overview',
  description: 'The artifacts at a glance, read first by an agent',
});
GapsIndex.register(schemaRegistry, {
  id: 'artifacts-gaps',
  description: 'Derived index: what the scan could not turn into facts',
});
