/**
 * Profile modules: the YAML rulebooks shipped with Helpwright (`profiles/<framework>/*.yaml`)
 * that say what framework symbols mean. A profile is an input to a scan, never an output.
 *
 * Rules match **resolved symbols** (`flutter#ElevatedButton`), never text. Values are read from
 * a matched node with path expressions (grammar below). Lists of paths mean "first one found".
 *
 * The schema is strict: an unknown key is an error, so a typo in a rule can't be ignored
 * silently. Keys are added when a module needs them.
 *
 * Portability: roles, screens, effects, conditions and strings are the same questions
 * for every UI stack. Only the symbols differ: `react-native#Pressable` with `arg.onPress`,
 * `swiftui#Button` with `arg.action`, `@react-navigation/native#NavigationProp.navigate` with
 * `route: arg.0`. File-based routers (Next.js, Expo Router) will need a `screens.files` rule.
 */
import * as z from 'zod';
import { IDENT_RE, PACKAGE_RE, Platform, SymbolId, oneOrMany, schemaRegistry } from './common.ts';
import { InputType } from './artifacts.ts';

// ── Path expressions ─────────────────────────────────────────────────────────────────────────
//
//   path    := segment ( ' > ' typed )*
//   typed   := <package>#<Class> ( '.' segment )?     the value must be an instance of Class
//   segment := step ( '.' step )*
//   step    := 'arg.' ( name | index )                 an argument: arg.child, arg.0
//            | 'returns'                              what a closure returns (builders)
//            | 'receiver'                             the receiver of a method call
//            | 'text'                                 the text of a node, via the `text` role
//            | 'inner_text'                           the first text anywhere inside a node
//                                                     (`InkWell(child: Padding(child: Text('x')))`)
//            | 'type_arg.' index                      a type argument: `on<LoginSubmitted>` → its class
//            | 'last'                                 the last item of a list (`replaceAll([A(), B()])` ends on B)
//
// Examples: `arg.child.text`, `arg.builder.returns`, `arg.0`,
//           `arg.appBar > flutter#AppBar.arg.title`.

export type PathStep =
  | { step: 'arg'; name: string }
  | { step: 'returns' }
  | { step: 'receiver' }
  | { step: 'text' }
  | { step: 'inner_text' }
  | { step: 'last' }
  | { step: 'type_arg'; index: number }
  | { step: 'is'; type: string };

const ARG_NAME = /^(?:[A-Za-z_$][\w$]*|0|[1-9]\d*)$/;
const TYPED = new RegExp(`^(${PACKAGE_RE}#${IDENT_RE})(?:\\.(.+))?$`);

/** Parses a path expression into steps, or returns an error message. */
export function parsePath(source: string): PathStep[] | string {
  const parts = source.split(' > ');
  const steps: PathStep[] = [];
  for (const [i, part] of parts.entries()) {
    let segment: string | undefined = part;
    if (i > 0) {
      const m = TYPED.exec(part);
      if (!m?.[1]) return `"${part}" after ">" must start with a class symbol like flutter#AppBar`;
      steps.push({ step: 'is', type: m[1] });
      segment = m[2];
      if (segment === undefined) continue;
    }
    const tokens = segment.split('.');
    for (let t = 0; t < tokens.length; t++) {
      const token = tokens[t];
      if (token === 'arg') {
        const name = tokens[++t];
        if (name === undefined || !ARG_NAME.test(name))
          return `"arg" must be followed by an argument name or index in "${source}"`;
        steps.push({ step: 'arg', name });
      } else if (token === 'type_arg') {
        const index = tokens[++t];
        if (index === undefined || !/^(?:0|[1-9]\d*)$/.test(index))
          return `"type_arg" must be followed by an index in "${source}"`;
        steps.push({ step: 'type_arg', index: Number(index) });
      } else if (
        token === 'returns' ||
        token === 'receiver' ||
        token === 'text' ||
        token === 'inner_text' ||
        token === 'last'
      ) {
        steps.push({ step: token });
      } else {
        return `unknown step "${token ?? ''}" in "${source}" (expected arg.<name>, returns, receiver, text, inner_text, last or type_arg.<index>)`;
      }
    }
  }
  return steps;
}

export const PathExpr = z.string().superRefine((value, ctx) => {
  const parsed = parsePath(value);
  if (typeof parsed === 'string') ctx.addIssue({ code: 'custom', message: parsed });
});

// ── Rules ────────────────────────────────────────────────────────────────────────────────────

/**
 * Builds the rule schemas for a given symbol and path item schema. Profiles use plain symbols and
 * paths; `helpwright.yaml` uses the same shapes with its own items (bare names, `+` additions).
 */
export function ruleSchemas<S extends z.ZodType<string>, P extends z.ZodType<string>>(
  symbol: S,
  path: P,
) {
  const symbols = oneOrMany(symbol);
  const paths = oneOrMany(path);

  /** Exactly one way to match: a constructor/component (`invoke`), a call, or an annotation. */
  const matcher = {
    invoke: symbols.optional(),
    call: symbols.optional(),
    annotation: symbols.optional(),
  };
  const oneMatcher = (r: { invoke?: unknown; call?: unknown; annotation?: unknown }) =>
    [r.invoke, r.call, r.annotation].filter((m) => m !== undefined).length === 1;
  const matcherMessage = { message: 'a rule needs exactly one of invoke, call or annotation' };

  const rule = <A extends z.ZodRawShape>(attrs: A) =>
    z.strictObject({ ...matcher, ...attrs }).refine(oneMatcher, matcherMessage);

  const actionRole = rule({
    label: paths.optional(),
    handler: paths.optional(),
    icon: paths.optional(),
    /** Handlers of other gestures the widget takes, each its own action. */
    long_press: paths.optional(),
    double_tap: paths.optional(),
    drag: paths.optional(),
  });

  const roles = z.strictObject({
    button: actionRole.optional(),
    icon_button: actionRole.optional(),
    fab: actionRole.optional(),
    list_item: actionRole.optional(),
    menu_item: actionRole.optional(),
    tab: actionRole.optional(),
    link: actionRole.optional(),
    /**
     * Gestures on a part of the screen, not a control: a row swiped away
     * (`Dismissible`), a list pulled to refresh (`RefreshIndicator`). Actions with element `area`.
     */
    swipe: rule({ label: paths.optional(), handler: paths.optional() }).optional(),
    pull_to_refresh: rule({ handler: paths.optional() }).optional(),
    toggle: rule({
      label: paths.optional(),
      handler: paths.optional(),
      value: paths.optional(),
    }).optional(),
    /** A slider: an action with element `slider` and its constant numbers. */
    slider: rule({
      label: paths.optional(),
      handler: paths.optional(),
      value: paths.optional(),
      min: paths.optional(),
      max: paths.optional(),
      divisions: paths.optional(),
    }).optional(),
    field: rule({
      label: paths.optional(),
      hint: paths.optional(),
      /** Helper text under the field (`InputDecoration.helperText`). Not an artifact attribute. */
      helper: paths.optional(),
      handler: paths.optional(),
      /** The keyboard type; its value is looked up in the module's `input_types`. */
      input_type: paths.optional(),
      secure: paths.optional(),
      validator: paths.optional(),
    }).optional(),
    text: rule({ text: paths }).optional(),
  });

  const conditionMap = <V extends z.ZodType>(value: V) => z.record(symbol, value);
  const conditions = z.strictObject({
    /** Symbol → the platform(s) on which it is true: `flutter#kIsWeb: web`. */
    platform: conditionMap(oneOrMany(Platform)).optional(),
    /** Symbol → what it means when true: `my_app#User.isPremium: premium`. */
    auth: conditionMap(z.string().min(1)).optional(),
    plan: conditionMap(z.string().min(1)).optional(),
    role: conditionMap(z.string().min(1)).optional(),
    flag: conditionMap(z.string().min(1)).optional(),
    permission: conditionMap(z.string().min(1)).optional(),
    state: conditionMap(z.string().min(1)).optional(),
  });

  return { symbols, paths, rule, roles, conditions };
}

const profileRules = ruleSchemas(SymbolId, PathExpr);
const { paths, rule } = profileRules;

const navigateRule = rule({
  /** The target screen as UI (`Navigator.push(… builder: (_) => X())`). */
  to: paths.optional(),
  /** The target as a route path (`context.go('/orders')`). */
  route: paths.optional(),
  /** The target as a route's name (`context.goNamed('order')`). */
  name: paths.optional(),
  mode: z.enum(['push', 'replace', 'tab', 'dialog', 'sheet']).default('push'),
}).refine((r) => [r.to, r.route, r.name].filter((t) => t !== undefined).length === 1, {
  message: 'a navigate rule needs exactly one of to, route or name',
});

/** One kind of state-management link: see `ProfileModule.state`. */
const stateRules = <A extends z.ZodRawShape>(attrs: A) => z.array(rule(attrs)).optional();

export const ProfileModule = z
  .strictObject({
    /** For framework modules: activate when this file exists and contains the text. */
    detect: z
      .strictObject({ file: z.string().min(1), contains: z.string().min(1).optional() })
      .optional(),
    /** For package modules: activate when any of these packages is a dependency. */
    activate_when: z
      .strictObject({
        package: oneOrMany(z.string().min(1)),
        /** Only when the app depends on it directly (in pubspec.yaml), not through another package. */
        direct: z.boolean().optional(),
      })
      .optional(),
    roles: profileRules.roles.optional(),
    screens: z
      .strictObject({
        /** A component whose root is one of these is a page. */
        containers: profileRules.symbols.optional(),
        title: paths.optional(),
        /**
         * Route declarations: `GoRoute(path:, builder:)`, `GetPage(name:, page:)`, `@RoutePage`.
         * With `table` (`MaterialApp(routes: {'/x': (c) => X()})`), each entry of that map is a
         * route: its key is the path, and `target` is read from its value.
         */
        routes: z
          .array(
            rule({
              path: paths.optional(),
              name: paths.optional(),
              target: paths.optional(),
              children: paths.optional(),
              table: paths.optional(),
              /** The screen the app starts on, as UI (`MaterialApp(home:)`). */
              home: paths.optional(),
              /**
               * A page stack built from state (`Navigator(pages: [if (open) DetailsPage.page()])`):
               * each page is shown while its tests hold. A tap that writes a value that makes them
               * hold opens it; one whose tests can hold before any tap is a start.
               */
              pages: paths.optional(),
              /** The route the app starts on (`MaterialApp(initialRoute:)`). */
              initial: paths.optional(),
              /** A guard that can send the user elsewhere (`GoRoute(redirect:)`). */
              redirect: paths.optional(),
              /**
               * Guard objects that run before the route opens (`AutoRoute(guards: [AuthGuard()])`):
               * each one's class runs its `triggers.guard_methods` override.
               */
              guarded_by: paths.optional(),
              /** UI that wraps the child routes and is not a screen itself (`ShellRoute(builder:)`). */
              shell: paths.optional(),
              /** Child route groups that are tabs, in tab order (`StatefulShellRoute(branches:)`). */
              branches: paths.optional(),
            }),
          )
          .optional(),
        /**
         * Side drawers a screen has (`Scaffold(drawer:, endDrawer:)`): each is a screen of type
         * `drawer`, opened by `effects.drawer` calls on that side.
         */
        drawers: z.array(rule({ start: paths.optional(), end: paths.optional() })).optional(),
        /**
         * Views picked by a selector and shown by a switcher: a selector's
         * `tabs` (each worth its `value`, else its position) pick a switcher's `views` (by
         * position, or by the field `index` reads). They go together by `controller`, or by the
         * field the selector's `handler` writes; a rule with both is its own pair. Each view is a
         * screen of type `tab`, each choice of a bar a `tab` action.
         */
        tabs: z
          .array(
            rule({
              tabs: paths.optional(),
              value: paths.optional(),
              handler: paths.optional(),
              views: paths.optional(),
              index: paths.optional(),
              controller: paths.optional(),
              /**
               * A bar that builds each destination from its position (`tabBuilder: (index,
               * active) => …`): one destination per page of the list it shares `index` with.
               */
              item: paths.optional(),
            }),
          )
          .optional(),
      })
      .optional(),
    effects: z
      .strictObject({
        navigate: z.array(navigateRule).optional(),
        dialog: z.array(rule({ content: paths })).optional(),
        sheet: z.array(rule({ content: paths })).optional(),
        message: z
          .array(
            rule({
              text: paths,
              /** A heading some messages have (`Get.snackbar(title, message)`). */
              title: paths.optional(),
              type: z
                .enum(['error', 'success', 'info', 'dialog', 'empty_state', 'confirmation'])
                .optional(),
            }),
          )
          .optional(),
        /** Opens the screen's side drawer (`Scaffold.of(context).openDrawer()`). */
        drawer: z.array(rule({ side: z.enum(['start', 'end']) })).optional(),
        /** Opens an external URL (`launchUrl`); `url`, when constant, is recorded. */
        open_url: z.array(rule({ url: paths.optional() })).optional(),
        /** Closes the screen, dialog or sheet the tap is on (`Navigator.pop`, `Get.back`). */
        close: z.array(rule({})).optional(),
        /** The system share sheet. */
        share: z.array(rule({})).optional(),
        /** A file or photo picker. */
        pick_file: z.array(rule({})).optional(),
        /** Copies to the clipboard. */
        copy: z.array(rule({})).optional(),
        /** Shows a switcher's view by its controller (`_pages.animateToPage(1)`). */
        tab: z.array(rule({ controller: paths, index: paths })).optional(),
        /**
         * Changes what the value at `target` holds (`items.add(x)`, `flag.toggle()`): a `change`
         * of that app field. Writes (`x = …`, `x[k] = …`) need no rule.
         */
        change: z.array(rule({ target: paths })).optional(),
      })
      .optional(),
    conditions: profileRules.conditions.optional(),
    /**
     * Calls that ask the user for a permission (`Permission.camera.request()`): `permission` is
     * the permission asked for; `permission_names` says which platform permissions (as written
     * in Info.plist and AndroidManifest) it stands for. A tap that reaches one `requires` them.
     */
    permissions: z.array(rule({ permission: paths })).optional(),
    permission_names: z.record(SymbolId, oneOrMany(z.string().min(1))).optional(),
    /**
     * Packages that are the framework itself (`flutter`): the engine never reads their code
     *; this rulebook describes them. `dart:` libraries are never read either.
     */
    sdk: z.array(z.string().min(1)).optional(),
    /**
     * Where code leaves Dart for the platform (`MethodChannel.invokeMethod`, a platform view):
     * a trail that reaches one ends in a gap, never a guess.
     */
    native: profileRules.symbols.optional(),
    /**
     * Tests that are framework bookkeeping, not conditions users meet: `mounted`, and form
     * validation (`formKey.currentState!.validate()`, which makes the action a form submit).
     */
    guards: profileRules.symbols.optional(),
    /**
     * What a validator's checks mean (`TextFormField(validator:)`): a branch that returns a
     * message when one of `required` is true rejects empty input (`value.isEmpty`); one that
     * compares one of `length` with a number (`value.length < 8`) sets `min_length:8` or
     * `max_length`. Anything else is a `custom` rule. `submit` are the calls that validate a
     * whole form (`FormState.validate`): a handler that makes one is a form submit (a flow's end).
     */
    validation: z
      .strictObject({
        required: profileRules.symbols.optional(),
        length: profileRules.symbols.optional(),
        submit: profileRules.symbols.optional(),
      })
      .optional(),
    /**
     * Builders that build one row per item (`ListView.builder(itemBuilder:)`): `item` is the row.
     * The analyzer leaves them as closures (it knows the language, not the framework).
     */
    repeats: z.array(rule({ item: paths })).optional(),
    /** Keyboard type constants → input types: `flutter#TextInputType.emailAddress: email`. */
    input_types: z.record(SymbolId, InputType).optional(),
    /**
     * Methods that change a known value into the text shown (`title.toUpperCase()`,
     * `percent.toInt()`): on a value
     * known before the app runs, the shown text is that text, changed.
     */
    text_changes: z.record(SymbolId, z.enum(['upper', 'lower', 'trim', 'int'])).optional(),
    /**
     * Where l10n keys come from. `'key'.tr()` → `{ call: …tr, key: receiver, table: … }`; the
     * call's other arguments fill the text's placeholders. `folder` instead of `key` says where a
     * table's files are (`EasyLocalization(path:)`); `loader`, the object that loads them
     * (`assetLoader:`): when it is one of the app's classes holding the translations as constant
     * maps (generated `CodegenLoader`), they are read from there. `accessors_of: arb` means every member of
     * the class gen-l10n generates is a key named like the member (`l10n.signIn` → `signIn`);
     * `accessors_of: <supertype>` (`slang#BaseTranslations`), that a member below the app's class
     * with that supertype is a key named by the path of members to it (`t.home.title` →
     * `home.title`).
     */
    strings: z
      .array(
        z.union([
          rule({
            key: paths.optional(),
            folder: paths.optional(),
            loader: paths.optional(),
            table: z.string().min(1).optional(),
          }).refine(
            (r) => (r.key === undefined) !== (r.folder === undefined && r.loader === undefined),
            { message: 'a strings rule needs either a key, or a folder and/or a loader' },
          ),
          z.strictObject({ accessors_of: z.string().min(1) }),
        ]),
      )
      .optional(),
    /**
     * Strings that are not UI. A string that flows only into these is left out of
     * coverage, with the reason (the key). `arg` limits which arguments count (`"0"`, `headers`);
     * omitted means every string argument of the call. `map_key`, `thrown` and `asserted` are
     * positions in the language, not symbols. Route names are not listed here: a string that is
     * the `route` or `name` of an `effects.navigate` rule has reason `route`.
     */
    not_ui: z
      .record(
        z.string().min(1),
        z
          .array(
            z.union([
              rule({ arg: oneOrMany(z.string().min(1)).optional() }),
              z.strictObject({ map_key: z.literal(true) }),
              z.strictObject({ thrown: z.literal(true) }),
              z.strictObject({ asserted: z.literal(true) }),
            ]),
          )
          .min(1),
      )
      .optional(),
    /**
     * Maps. Package knowledge only; the engine ties everything done through a
     * map's handle to the screen that shows the map. A `map_feature` action exists only when a
     * feature is on the map, its taps aren't off, a tap handler is registered for it, and that
     * handler does something for it.
     * - `widgets`: a map widget. `handle` is the callback that receives its handle
     *   (`onMapCreated: (c) => …`); `tap` / `long_press` are map-wide callbacks; `events` is one
     *   callback for every event, told apart by `tap_events` / `long_press_events` classes;
     *   `features` is what the widget is given to show (`markers: {…}`, `layers: […]`); unlike
     *   other path lists, every one of its paths is read.
     * - `features`: something put on the map: a value (`Marker(onTap:)`) or a call on the handle
     *   (`addSymbolLayer(source, 'waypoints-layer', …)`). `handler` is a tap handler given with
     *   it; `interactive` switches its taps on or off (`interactive_by_default` when not set).
     * - `handlers`: a tap handler registered on the handle (`onFeatureTapped.add(cb)`). The
     *   features it is for come from `layers` (given when registering), from its parameter
     *   `layer_param` (the tapped layer's id, which the handler may test), or from the features
     *   created through the same receiver (annotation managers). `receiver` narrows a call to
     *   the field it's called on.
     * - `queries`: a call inside a tap handler that asks which features of some layers were
     *   tapped (`featuresAtPoint(p, layerIds: ['parks'])`): the code that uses its result acts
     *   for those layers.
     */
    maps: z
      .strictObject({
        widgets: z
          .array(
            rule({
              handle: paths.optional(),
              tap: paths.optional(),
              long_press: paths.optional(),
              events: paths.optional(),
              features: paths.optional(),
            }),
          )
          .optional(),
        tap_events: profileRules.symbols.optional(),
        long_press_events: profileRules.symbols.optional(),
        features: z
          .array(
            rule({
              id: paths.optional(),
              label: paths.optional(),
              icon: paths.optional(),
              handler: paths.optional(),
              interactive: paths.optional(),
              interactive_by_default: z.boolean().optional(),
            }),
          )
          .optional(),
        handlers: z
          .array(
            rule({
              receiver: profileRules.symbols.optional(),
              handler: paths,
              layers: paths.optional(),
              layer_param: z.int().min(0).optional(),
              gesture: z.enum(['tap', 'long_press']).optional(),
            }),
          )
          .optional(),
        queries: z.array(rule({ layers: paths })).optional(),
      })
      .optional(),
    /**
     * State management: how a tap reaches effects that run on a state change.
     * A *store* is the object that holds the state (a Bloc, a Notifier, a ChangeNotifier).
     * - `stores`: a declaration that names a store class (`NotifierProvider<Counter, int>`).
     * - `dispatch`: a call that sends an event to a store (`bloc.add(E())`).
     * - `handlers`: where a store handles one event type (`on<E>(handler)`).
     * - `emits`: a call that sets a new state (`emit(LoginSuccess())`).
     * - `listeners`: a callback that runs on its store's state changes; its effects are the
     *   store's state-triggered effects (`BlocListener(listener:)`, `ref.listen(p, cb)`).
     * Calling a store's own methods needs no rule: they are app code, followed like any call.
     */
    /**
     * Navigation not started by a tap. Each kind is a `via` on the edges it gives.
     * - `back`: a back handler on a screen (`PopScope(onPopInvokedWithResult:)`); what its
     *   `handler` does is the screen's, `via: back`.
     * - `guard_methods`: the method a route guard class overrides (`AutoRouteGuard.onNavigation`);
     *   where it navigates, the guarded route's screen goes, `via: redirect`.
     * State listeners are `state.listeners`; a tap's listener effects are `via: listener`.
     */
    triggers: z
      .strictObject({
        /** `popped`: the handler's parameter that is true when the screen already closed. */
        back: z.array(rule({ handler: paths, popped: z.int().min(0).optional() })).optional(),
        guard_methods: profileRules.symbols.optional(),
      })
      .optional(),
    state: z
      .strictObject({
        stores: stateRules({ store: paths }),
        dispatch: stateRules({ event: paths, store: paths }),
        handlers: stateRules({ event: paths, handler: paths }),
        emits: stateRules({ state: paths }),
        listeners: stateRules({ store: paths, listener: paths, when: paths.optional() }),
      })
      .optional(),
  })
  .refine((m) => m.detect !== undefined || m.activate_when !== undefined, {
    message: 'a profile module needs detect or activate_when',
  });
export type ProfileModule = z.infer<typeof ProfileModule>;

ProfileModule.register(schemaRegistry, {
  id: 'profile-module',
  description: 'A Helpwright profile module',
});
