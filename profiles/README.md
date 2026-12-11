# Profiles

A profile tells Helpwright what a framework's widgets and calls mean to users: `ElevatedButton` is a button, its label is in `child`, a tap runs `onPressed`; `Navigator.push` opens the screen its route builds; `Fluttertoast.showToast` shows a message.

The engine knows roles (button, field, screen, dialog, message…) but no framework. Profiles fill the roles. Supporting a new widget or package means writing YAML here, not engine code. How the parts fit together: [ARCHITECTURE.md](../ARCHITECTURE.md).

## What's here

| File | Covers |
|---|---|
| `flutter/core.yaml` | Flutter itself: Material and Cupertino widgets, Navigator, dialogs, sheets, snackbars, tabs, forms, platform checks |
| `flutter/<package>.yaml` | one package each: routers (go_router, auto_route, GetX), state (flutter_bloc, riverpod), translations (gen_l10n, easy_localization, slang), maps, permissions, toasts, links, sharing, pickers |

The profiles are built into the `helpwright` binary. A user can't edit them, but an app can add rules of its own in `.helpwright/helpwright.yaml` (see the end of this page).

## Other frameworks

Today there is one framework folder, `flutter/`. Mobile comes next: React Native, Kotlin (Jetpack Compose) and Swift (SwiftUI); then the web: React and Next.js. Each gets its own folder here (`react-native/`, `compose/`, `swiftui/`, `react/`…) with a core module for the framework and one module per package.

The roles, effects and sections stay the same for every framework. Only the symbols and paths change:

| Framework | A button | Its tap | Navigation |
|---|---|---|---|
| Flutter | `flutter#ElevatedButton` | `arg.onPressed` | `flutter#Navigator.push` |
| React Native | `react-native#Pressable` | `arg.onPress` | `@react-navigation/native#NavigationProp.navigate`, `route: arg.0` |
| SwiftUI | `swiftui#Button` | `arg.action` | `swiftui#NavigationLink` |

A new framework needs two things: a profile folder here, and a helper for its language that answers the same questions with the language's own compiler tools (the TypeScript compiler, Kotlin's Analysis API, SourceKit for Swift). The engine stays as it is. Some frameworks also need a key or two the schema doesn't have yet: routers that use file names as routes (Next.js, Expo Router) will need a `screens.files` rule. See [ARCHITECTURE.md](../ARCHITECTURE.md) § Adding to Helpwright.

## Do you need a profile?

Often not. Helpwright already reads widgets no profile names:

- **An app's own component** (`PrimaryButton`) is read through the helper. If what it builds has a role (its root is an `ElevatedButton`) filled from its own parameters, the component has that role, and its label comes from the call (`PrimaryButton(label: 'Save')`).
- **A package's widget** with no profile is read the same way, from the package's source.

A profile is needed when the source can't say what something means:

- the code ends in native code (a toast, opening a link, a permission request);
- the meaning isn't in the widget tree (a router's route table, a translation call, a state listener);
- a package draws its own UI, so its widgets never reach a Flutter role.

## A module, line by line

The smallest real module, `flutter/fluttertoast.yaml`:

```yaml
# fluttertoast: Fluttertoast.showToast(msg: …) is a message (it ends in native code,
# so only the profile can say so). Fixture: messages_packages.
activate_when: { package: fluttertoast }

effects:
  message:
    - { call: fluttertoast#Fluttertoast.showToast, text: arg.msg, type: info }
```

- `activate_when` switches the module on when the app's `pubspec.lock` holds the package (directly or through another package). Add `direct: true` to require it in `pubspec.yaml` itself.
- `effects.message` is the role: "a call that shows the user a message".
- `call` names the symbol, `<package>#<Class>.<member>`. Rules match **resolved symbols**, never text, so an app's own class called `Fluttertoast` doesn't match.
- `text: arg.msg` is a **path**: where in the call the message text is.

A role with more parts, from `flutter/core.yaml`:

```yaml
roles:
  button:
    invoke:
      - flutter#ElevatedButton
      - flutter#ElevatedButton.icon   # named constructors are their own symbols
      - flutter#InkWell               # a tap area: what it wraps is the button
    label: [arg.child.text, arg.label.text, arg.tooltip, arg.child.inner_text]
    icon: arg.icon > flutter#Icon.arg.0
    handler: [arg.onPressed, arg.onTap]
    long_press: arg.onLongPress
```

`invoke` lists the widgets that fill the role. A list of paths means "the first one that finds a value". The `handler` is what Helpwright follows to find what a tap does.

## Paths

A path says where a value is, starting from the matched call:

| Step | Reads | Example |
|---|---|---|
| `arg.<name>` / `arg.<n>` | a named or positional argument | `arg.child`, `arg.0` |
| `text` | the text of a node (through the `text` role: `Text`, translations…) | `arg.child.text` |
| `inner_text` | the first text anywhere inside a node | `arg.child.inner_text` |
| `returns` | what a closure returns (builders) | `arg.builder.returns` |
| `receiver` | the object a method is called on | `receiver` |
| `type_arg.<n>` | a type argument | `type_arg.0` (`on<SignedIn>` → `SignedIn`) |
| `last` | the last item of a list | `arg.0.last` |
| `> <symbol>` | the value must be an instance of this class, then continue | `arg.icon > flutter#Icon.arg.0` |

Steps join with `.`: `arg.1.arg.builder.returns` is "the second argument's `builder`, and what it returns". The full grammar is at the top of `packages/core/src/schemas/profile.ts`.

## Sections

| Section | Says |
|---|---|
| `detect`, `activate_when` | when the module applies (a framework file, or a package in the lock file) |
| `roles` | widgets users act on or read: `button`, `icon_button`, `fab`, `list_item`, `menu_item`, `tab`, `link`, `swipe`, `pull_to_refresh`, `toggle`, `slider`, `field`, `text` |
| `screens` | what makes a screen (`containers`: `Scaffold`, dialogs), its `title`, route tables (`routes`), `drawers`, `tabs` |
| `effects` | what a call does: `navigate`, `dialog`, `sheet`, `message`, `drawer`, `open_url`, `close`, `share`, `pick_file`, `copy`, `tab`, `change` |
| `conditions` | tests users meet: platform, signed in… |
| `permissions`, `permission_names` | calls that ask for a permission, and the platform permissions they stand for |
| `strings` | translation calls and tables: where texts come from, by key |
| `not_ui` | calls whose strings users never see (logs, URLs, headers, keys) |
| `state` | state that rebuilds the UI or navigates when it changes (bloc listeners, providers) |
| `triggers` | navigation not started by a tap: back buttons, route guards |
| `maps` | map widgets, their layers and what tapping a feature does |
| `repeats` | builders that build one row per item (`ListView.builder`) |
| `guards`, `validation` | framework bookkeeping that isn't a user condition (`mounted`), and what form validators check |
| `input_types`, `text_changes` | a field's keyboard type; a text changed in a known way (`toUpperCase`) |
| `sdk`, `native` | packages never read; calls where code leaves Dart (a trail reaching one becomes a gap) |

The schema is strict: an unknown key is an error, so a typo can't be ignored. Every key and its meaning: `packages/core/src/schemas/profile.ts` (exported as `schemas/v1/profile-module.json`).

A route table, from `flutter/go_router.yaml`:

```yaml
screens:
  routes:
    - invoke: go_router#GoRoute
      path: arg.path
      name: arg.name
      target: [arg.builder.returns, arg.pageBuilder.returns.arg.child]
      children: arg.routes
      redirect: arg.redirect

effects:
  navigate:
    - { call: [go_router#GoRouterHelper.go, go_router#GoRouter.go], route: arg.0, mode: replace }
    - { call: [go_router#GoRouterHelper.push, go_router#GoRouter.push], route: arg.0 }
```

The router's calls feed the same `navigate` effect as `Navigator.push`. Every router is rows like these, not its own engine code.

## Adding support for a package

1. **Check it's needed.** Scan an app that uses the package and look at the gaps (`helpwright status`). If its widgets are already read through their source, you may need nothing.
2. **Add a fixture.** A tiny Flutter app in `fixtures/` that uses the package the way real apps do, with hand-written `expected/artifacts.json`. Conventions: [fixtures/README.md](../fixtures/README.md). Every module must be used by some fixture; a test checks this.
3. **Write the module**, `profiles/flutter/<package>.yaml`. The first comment says what it covers and names its fixture. Match the package's symbols exactly, named constructors included.
4. **Run the tests.** `pnpm test` checks the module against the schema and against every fixture's golden artifacts. `pnpm test:fixtures -t <fixture>` scans the fixture with real Flutter.
5. **Check other apps don't change.** A rule must not change the output for apps without the pattern.

If a case seems to need new engine code rather than a profile row, look first for the general shape it belongs to. A new key in the schema is fine when several packages need it.

## An app's own rules

An app can add rules in `.helpwright/helpwright.yaml`, in the same shapes. Bare names are the app's own classes; a leading `+` adds to the built-in list instead of replacing it:

```yaml
roles:
  button:
    invoke: [+AppButton, +shoply_ui#BrandButton]
    label: [+arg.text]
    handler: arg.onTap

conditions:
  plan:
    UserState.isPremium: premium
```

Most apps need none of this. The full format: `schemas/v1/helpwright-yaml.json`, with an example in `schemas/v1/examples/helpwright.yaml`.
