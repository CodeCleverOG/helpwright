# Architecture

How Helpwright works inside, for anyone changing its code. For what it does and how to use it, see the [README](README.md). To contribute, see [CONTRIBUTING.md](CONTRIBUTING.md).

Helpwright supports one stack today, Flutter, so the examples on this page are Flutter and Dart. The design is stack-agnostic. Parts marked **shared** are written once and work for every stack; parts marked **per stack** or **per language** are written again for each (several stacks can share a language: React Native and Next.js are both TypeScript).

## The pipeline

**How a scan goes from your app's code to checked docs, step by step.**

```
 your app's code and resource files
                 ▼
 ┌───────────────────────────────┐
 │ Project setup and preflight   │  helpwright · src/dart/
 │ the app must build            │  else: stop, exit 4, print the fix
 └───────────────┬───────────────┘
                 ▼
 ┌───────────────────────────────┐                     ┌──────────────────────────┐
 │ Engine + profiles             │ ──── question ───▶  │ Helper                   │
 │ decides what the code means:  │                     │ reads the code with the  │
 │ screens, taps, texts, where   │ ◀── answer (NCM) ── │ language's own compiler  │
 │ taps lead                     │                     │ (a separate program)     │
 └───────────────┬───────────────┘                     └──────────────────────────┘
  helpwright · src/engine/, profiles/                  analyzers/dart/
                 ▼
 ┌───────────────────────────────┐
 │ Artifacts: the app graph      │  helpwright · src/artifacts/
 │ every fact and gap, as files  │  → .helpwright/artifacts/
 └───────────────┬───────────────┘
                 ▼
 ┌───────────────────────────────┐
 │ Your AI agent + the skill     │  the only step that uses AI
 │ writes the KB and FAQs,       │  skills/helpwright/
 │ citing the facts              │  → .helpwright/kb/, content/
 └───────────────┬───────────────┘
                 ▼
 ┌───────────────────────────────┐
 │ Validate · approve ·          │  helpwright · src/kb/
 │ diff · export                 │  → faq.json, kb.md/.docx, faq.md/.docx
 └───────────────────────────────┘
```

Blocks marked **helpwright** are parts of the one `helpwright` program you run (the CLI: TypeScript, `packages/cli/`). The helper is a separate program it starts. The agent is yours; the skill is the instructions it follows.

Everything above the agent runs without AI. The same code gives the same artifacts, byte for byte.

## The parts

**Each step of the pipeline in order: what it does, where its code is, and whether it's written once or per stack.**

### Project setup and preflight (per stack)

**Makes sure the app is ready to be read before anything is read. If it isn't, Helpwright stops and says how to fix it.**

Helpwright finds the app and the right SDK, and checks that the app builds. The helper can only resolve names the way the compiler does if the compiler could compile the app: dependencies installed, generated code up to date (in Flutter: localizations, `build_runner`, `slang`), no analyzer errors.

When something is off, `helpwright scan` stops with exit code 4 and prints the exact command that fixes it. `helpwright prepare` runs those commands when the user asks; nothing is ever installed silently. The checks run only for tools the app actually uses.

For Flutter this is `packages/cli/src/dart/`, TypeScript inside the `helpwright` program. It finds Flutter apps and their SDK (FVM, `FLUTTER_ROOT`, `PATH`), and runs the preflight and `prepare`. It also holds `helper.ts`, the code that launches the helper program and carries messages to and from it. It never reads Dart code itself: that is the helper's job, below.

### The helper (per language)

**The only part that reads the app's source code. It uses the language's own compiler and reports what the code says, without deciding what it means.**

There is one helper per language. Today's is `analyzers/dart/`: a Dart program, compiled ahead of time (`pnpm build:helper`), shipped next to the `helpwright` program as `helpwright_dart_helper`. It uses Dart's analyzer with the app's own SDK, so every name is resolved as the compiler resolves it: which class, which field, which file.

The `helpwright` program never reads Dart itself. `helpwright scan` starts the helper (through `src/dart/helper.ts`) and first asks it for analyzer errors, the preflight's last check. If there are none, it hands the connection to the engine, which asks its questions about the app's code; the helper answers from the compiler's view of it. When the scan ends, the helper stops. (`helpwright diff` starts it the same way, to get fingerprints.)

For example, take this screen from the `nav_nested` fixture:

```dart
ElevatedButton(
  onPressed: () => Navigator.of(context).pushReplacement(Routes.fade(const NotesPage())),
  child: const Text('Get started'),
)
```

The engine asks "what does `IntroPage.build` build?" and the helper answers with the tree, every name resolved:

```jsonc
// Shortened: each node's "decl" (where it's declared), "type" and the "span" of inner nodes
// are left out. The full answer is 93 lines, in fixtures/nav_nested/expected/ncm.json.
{ "t": "invoke", "symbol": "flutter#ElevatedButton", "span": { "file": "lib/pages.dart", "line": 13 },
  "args": {
    "onPressed": { "t": "closure", "returns": [
      { "t": "invoke", "symbol": "flutter#NavigatorState.pushReplacement",
        "receiver": { "t": "invoke", "symbol": "flutter#Navigator.of" },
        "args": { "0": { "t": "invoke", "symbol": "nav_nested#Routes.fade",
          "args": { "0": { "t": "invoke", "symbol": "nav_nested#NotesPage" } } } } } ] },
    "child": { "t": "invoke", "symbol": "flutter#Text",
      "args": { "0": { "t": "literal", "value": "Get started" } } } } }
```

The helper doesn't say "this is a button that opens Notes". It says "a call of Flutter's `ElevatedButton`, at line 13, whose `onPressed` calls `pushReplacement` and whose `child` is the text 'Get started'". The engine and the profiles decide what that means. This split keeps the helper small and language-specific, and everything after it language-neutral.

The helper's answers all use one shape, the **NCM** (normalized code model, `packages/core/src/schemas/ncm.ts`): `invoke` (a call or a widget), `closure`, `literal`, `expr` (a value known only at run time, such as a field), `conditional` (`if`, `? :`) and a few more. Nothing in it is specific to Dart, so a helper for another language answers in the same shape and the engine doesn't change.

So the order is: the engine asks a question → the helper reads the code with the language's compiler tools → it answers in NCM → the engine reads the NCM, applies the profiles, and writes the facts.

The questions the engine can ask (the **Code Query API**, JSON-RPC over the helper's stdin and stdout, defined in `packages/core/src/schemas/protocol.ts`):

| Question | The engine asks it to |
|---|---|
| `files`, `declarations` | list the app's files and the classes, functions and fields in each |
| `uiTree` | see what a screen or widget builds, as in the example above |
| `calls` | see what a tap's handler calls, and under which conditions, to find what the tap does |
| `resolve`, `typeOf`, `isSubtype`, `constValue` | follow a name to its declaration, learn a value's type (is this a `Widget`?), read a constant |
| `strings` | find every string in the app and where it goes, to tell texts users see from logs and keys |
| `diagnostics` | check the app has no analyzer errors before scanning (the preflight's last check) |
| `fingerprints` | get a hash of each function's tokens, so `helpwright diff` can tell a real change from reformatting |

### The engine (shared)

**Turns what the helper reports into facts users would recognize: screens, buttons, texts, and where each tap leads.**

`packages/cli/src/engine/`. It knows no framework. It knows roles (button, field, text, screen, tab, dialog, sheet, message…), effects (navigate, close, open a link, share…) and how to follow code.

| File | Does |
|---|---|
| `extract.ts` | walks each screen's tree: matches profile rules, follows the app's own components and helpers, records elements, effects, conditions and screens |
| `values.ts` | binds a call's arguments into the component or function it calls, so `PrimaryButton(label: 'Save')` gives the button inside it the text "Save" |
| `conditions.ts` | turns tests in the code into conditions (signed in, platform, plan, a flag…), or an opaque one with its source |
| `text.ts` | reads texts: literals, constants, templates, translation keys |
| `domains.ts` | the constant values a field can hold, so a menu chosen by a field is one view per value |
| `inventory.ts` | everything the code can show, and every string, classified as shown, not UI, or unexplained |
| `code-index.ts`, `linker.ts` | every declaration and call in the app's own code; the linker walks back from UI no screen reached to the tap that shows it |
| `coverage.ts` | what was explained and what wasn't, for `helpwright status` and the gaps |

For the **Get started** button from the helper's example, the engine:

1. matches `flutter#ElevatedButton` against the profiles: `core.yaml` lists it under `roles.button`, so it's a button, and every role but `field` gives an **action**;
2. reads the label with the rule's path `arg.child.text`: "Get started";
3. follows the handler (`arg.onPressed`) into `pushReplacement`, a navigate rule with `mode: replace`, then through the app's own `Routes.fade` to the screen it wraps, `NotesPage`.

It writes these facts:

```jsonc
// From fixtures/nav_nested/expected/artifacts.json. A real scan also adds each node's two hashes,
// "hash.meaning" and "hash.text", and the rule that found each fact, "source.extractor".
{ "id": "action.intro.get_started", "kind": "action", "element": "button",
  "label": "string.lit.get_started",
  "source": { "file": "lib/pages.dart", "line": 13, "symbol": "IntroPage.build", "confidence": "exact" },
  "reaches": [{ "symbol": "Routes.fade", "file": "lib/main.dart", "line": 102 }] }

{ "id": "string.lit.get_started", "kind": "string", "key": null,
  "values": { "en": "Get started" },
  "source": { "file": "lib/pages.dart", "line": 17, "symbol": "IntroPage.build", "confidence": "exact" } }

{ "from": "action.intro.get_started", "type": "navigates_to", "to": "screen.notes", "mode": "replace",
  "source": { "file": "lib/pages.dart", "line": 16, "symbol": "IntroPage.build", "confidence": "exact" } }
```

The helper said "a call of `ElevatedButton` at line 13". The engine says "a button labelled Get started that replaces this screen with Notes". The confidence is `exact` because a profile rule matched. The agent cites these ids in the knowledge base (`Tap **Get started** [ref:action.intro.get_started]`), and `helpwright validate` checks the words against them.

An app widget no profile mentions is read through the helper: if what it builds has a role (in Flutter, for example, its root is an `ElevatedButton`) filled from its own parameters, the widget has that role. A package with no profile is read the same way, from its source. Facts found this way are `inferred`; facts matched by a rule are `exact`.

When the engine can't work something out, it writes a **gap** with the file and line instead of guessing: a label it can't read, a tap whose result it lost, UI no screen reaches, a screen nothing opens. A wrong fact is worse than a missing one.

### Profiles (per stack)

**Rulebooks that tell the engine what a framework's widgets and calls mean, so the engine itself needs to know no framework.**

`profiles/<framework>/*.yaml`, bundled into the binary. They say what a framework's widgets and calls mean. In Flutter, for example: `ElevatedButton` is a button, its label is in `child`, its tap is `onPressed`; `Navigator.push` opens the screen its route's builder returns. `flutter/core.yaml` covers Flutter itself; one module per package (go_router, GetX, easy_localization…) switches on only when the app uses that package. An app can add its own rules in `.helpwright/helpwright.yaml`.

Profiles are data, not code: a new widget or package is a few lines of YAML, never a new branch in the engine. How to write one: [profiles/README.md](profiles/README.md).

`packages/cli/src/profiles/` loads the active modules into one rulebook (`rulebook.ts`), matches resolved symbols (`match.ts`) and evaluates paths such as `arg.child.text` (`path.ts`).

### Resources (per stack)

**Reads the app's files that aren't code but change what users see: translations, permissions, deep links.**

`packages/cli/src/resources/` reads what isn't code. For Flutter: translation files (gen-l10n ARB, easy_localization, slang, GetX), iOS `Info.plist` and entitlements, `AndroidManifest.xml` (permissions users see, deep links). A broken resource file stops the scan with exit code 4. The iOS and Android readers serve any mobile stack; another stack adds readers for its own translation files.

### Artifacts (shared)

**The scan's output, the app graph: every fact and every gap, written as files in the app's repository.**

`packages/cli/src/artifacts/` builds and writes `.helpwright/artifacts/`:

| File | Holds |
|---|---|
| `manifest.json` | the tool and format version, the app, counts |
| `overview.json` | a short summary for agents: screens, areas, entry, counts |
| `screens/*.json` | each screen with its actions, fields, messages and texts |
| `nav.json`, `conditions.json`, `platform.json` | navigation sections and route groups, conditions, permissions and deep links |
| `strings.json`, `strings/<locale>.json` | text ids, and each locale's texts |
| `edges.jsonl` | relations: `navigates_to`, `gated_by`, `opens`… |
| `derived/` | `paths`, `flows`, `errors` and `gaps` |

Every fact has an id made from its content (`action.home.open_details`), a source (`file`, `line`, confidence) and two hashes: its meaning and its text. Ids stay stable across scans, which is what lets the KB cite facts and `helpwright diff` follow them. Artifacts are written only by `helpwright scan` and never edited by hand.

`helpwright show --brief <screen>` (`brief.ts`) gives an agent one screen's facts in a compact view.

### The skill (shared)

**The instructions an AI agent follows to write the knowledge base and FAQs from the artifacts.**

`skills/helpwright/`: `SKILL.md` and `reference/` (the KB format, the FAQ format, how to read the artifacts, the style guide, the update flow). One text for every agent; `helpwright skill install` writes it from inside the binary. It tells the agent what to read, when to open code (only at gaps and a few named cases), how to cite (`[ref:…]` for facts, `[code:file:line]` for code it read), and to run `helpwright validate`.

### Checking, approving, updating, exporting (shared)

**The commands that keep the agent's writing true and current: check it, approve it, find what a code change affects, and export it.**

`packages/cli/src/kb/`:

| | Does |
|---|---|
| `validate.ts`, `fix.ts` | every citation exists and the words beside it are the app's; every screen, task, error and permission is covered; the format is right. `--fix` fills `grounded_in` from the citations |
| `approval.ts` | `content.lock`: what each approved FAQ rests on (facts' hashes, cited code), its state, the docs version |
| `diff.ts`, `git.ts`, `baseline.ts`, `code.ts` | after a code change: git lists the changed files, the helper's fingerprints confirm real changes, `reaches` and citations lead to the pages and FAQs affected |
| `export.ts`, `kb-export.ts`, `faq-docs.ts`, `docx.ts` | `faq.json` for the app; `kb.md`, `kb.docx`, `faq.md`, `faq.docx` for support platforms |

## Rules that hold everywhere

**The design rules every change to Helpwright keeps.**

- **The scan is deterministic.** No AI, no clock, no randomness; output sorted. Anything that writes output has a test that runs it twice.
- **One mechanism per role, never one per widget.** A framework's own widgets (in Flutter, Material and Cupertino), an app's own component and a package's widget all fill the same roles through the same code. If a case seems to need its own engine branch, find the general shape it belongs to first.
- **A gap, never a guess.** Unknown parts are marked as missing, with their place.
- **Patterns, not apps.** Every engine or profile rule comes from a fixture app that isolates the pattern (`fixtures/`, conventions in [fixtures/README.md](fixtures/README.md)). Nothing is keyed to one project's names.
- **Strict inputs.** Unknown keys in profiles and `helpwright.yaml` are errors, so a typo can't be ignored silently.

## Formats

**Where every file format is defined, and how versions stay compatible.**

The contracts are Zod schemas in `packages/core/src/schemas/` (artifacts, NCM, the Code Query API, profiles, `helpwright.yaml`, KB and FAQ frontmatter, `content.lock`, the FAQ export). `pnpm schemas` exports them as JSON Schema to `schemas/v1/`, with examples tested against them. A newer Helpwright reads every older format; an older one stops at a newer format and asks the user to update.

## Adding to Helpwright

**Where to start for each kind of contribution.**

- **A widget, call or package:** a profile line or module, with a fixture. See [profiles/README.md](profiles/README.md).
- **An engine rule:** first a fixture app showing the pattern and its expected artifacts, then the rule. Check that apps without the pattern give byte-identical artifacts.
- **A stack:** a helper for its language answering the Code Query API in the NCM shape, a profile folder for the framework, its preflight (what must be installed and generated before the code can be read), and readers for its resource files. The engine, artifacts, KB tools and skill stay as they are.

## Tests

**How to run the tests, from a few seconds to the full check.**

| Command | Runs |
|---|---|
| `pnpm test` | unit tests (seconds) |
| `pnpm test:fixtures` | builds the helper, then scans every fixture app (small Flutter apps today) with real Flutter and compares with its golden artifacts and NCM snapshot |
| `pnpm test:dart` | the helper's own tests |
| `pnpm check` | lint, types, unit tests; fixture and Dart tests when their inputs changed |
| `pnpm check:full` | everything, plus the release build |
| `pnpm test:update` | rewrites golden files from the current output; review the diff |

## Repository map

**What each top-level folder holds.**

| Path | What |
|---|---|
| `packages/core/` | shared library: the tool name and every contract |
| `packages/cli/` | the `helpwright` program (the CLI): commands (`src/*-commands.ts`), engine, artifacts, KB tools, profiles loader, resources |
| `analyzers/dart/` | the Dart helper |
| `profiles/` | built-in profile modules |
| `skills/helpwright/` | the agent skill |
| `schemas/v1/` | exported JSON Schemas and examples |
| `fixtures/` | small Flutter apps, one pattern each, with golden output |
| `scripts/` | build, helper build, schema export, checks |
| `install.sh`, `install.ps1`, `.github/workflows/release.yml` | installing and releasing |
| `.github/workflows/ci.yml` | the checks every pull request runs: lint, types, unit tests, the fixture apps, the Dart helper, and the website when it changed |
