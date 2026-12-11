---
last_mapped_at: 2026-12-11
---
<!-- refreshed: 2026-12-11 -->

# Architecture

**Analysis Date:** 2026-12-11

## Pattern Overview

**Overall:** Layered pipeline with a deterministic core and one AI step at the end. A TypeScript CLI (`helpwright`) drives a language-specific helper process, runs a stack-agnostic engine over it using YAML profiles, writes file-based artifacts, and hands them to an AI agent (the skill) that writes the user manual. Checking, approval, diffing and export are further CLI commands over those files.

**Key Characteristics:**
- Deterministic scan: no AI, no clock, no randomness; sorted output, byte-identical across runs. Anything that writes output has a determinism test.
- Split by responsibility: the helper answers questions about code (what a call is, what a tree builds), the engine decides what it means, profiles hold the framework knowledge as data.
- Gaps instead of guesses: anything the engine cannot resolve is recorded as a gap with `file:line`, never turned into a fact.
- Contracts live in one place: Zod schemas in `packages/core/src/schemas/`, exported as JSON Schema to `schemas/v1/`.
- Stack-specific parts are isolated: the Flutter helper (`analyzers/dart/`), Flutter preflight (`packages/cli/src/dart/`), Flutter profiles (`profiles/flutter/`), and resource readers for gen-l10n, slang, GetX, plist and manifest files.

## Layers

**Core contracts (`@helpwright/core`):**
- Purpose: the tool name (`TOOL_NAME` in `packages/core/src/index.ts`) and every format the other parts exchange.
- Location: `packages/core/src/`, with `schemas/` holding `artifacts.ts`, `ncm.ts`, `protocol.ts`, `profile.ts`, `helpwright-yaml.ts`, `kb.ts`, `article.ts`, `content.ts`, `common.ts`.
- Contains: Zod schemas and inferred types, one file per contract family.
- Depends on: Zod only.
- Used by: `packages/cli/` (every module that reads or writes a format), and the JSON Schema export in `schemas/v1/`.

**CLI and command layer:**
- Purpose: parse arguments, run commands, print the result envelope (`--json`), map failures to exit codes.
- Location: `packages/cli/src/bin.ts` (entry), `main.ts` (parsing, envelope, exit codes), `commands.ts` (registry), `project-commands.ts` (`init`, `prepare`, `scan`), `inspect-commands.ts` (`status`, `show`), `kb-commands.ts` (`validate`, `diff`, `approve`, `export`), `skill-command.ts`, `uninstall-command.ts`.
- Contains: command definitions and option parsing; each command returns a `CommandResult`.
- Depends on: `project.ts`, `config.ts`, `output.ts`, `log.ts`, `exec.ts`, and the domain modules below.
- Used by: the `helpwright` binary (built by `scripts/build.ts` through Node SEA).

**Flutter setup and preflight:**
- Purpose: find the app and its SDK, make sure it builds before reading it, and run the explicit fix commands for `helpwright prepare`.
- Location: `packages/cli/src/dart/` (`detect.ts`, `toolchain.ts`, `preflight.ts`, `prepare.ts`, `generated.ts`, `l10n.ts`, `slang.ts`, `pubspec.ts`, `analysis.ts`, `helper.ts`).
- Contains: SDK discovery (FVM, `FLUTTER_ROOT`, `PATH`), dependency and generated-code checks, and `helper.ts`, the client that starts the helper process and talks to it.
- Depends on: `exec.ts`, the helper over JSON-RPC.
- Used by: `project-commands.ts` (`scan` stops with exit 4 when preflight fails).

**Helper (per language):**
- Purpose: the only code that parses and resolves the app's source. Answers the Code Query API in the NCM shape.
- Location: `analyzers/dart/`. Entry `bin/helpwright_dart_helper.dart`; library in `lib/src/`: `server.dart` (JSON-RPC over stdio), `api.dart` (query methods), `normalizer.dart` (Dart AST to NCM), `session.dart` (analysis session), `calls.dart`, `fingerprints.dart`, `strings.dart`, `symbols.dart`, `ncm.dart`, `glob.dart`, `rpc_error.dart`.
- Contains: the Dart analyzer wrapper. Compiled ahead of time by `scripts/build-helper.ts` into `analyzers/dart/build/`, shipped next to the binary.
- Depends on: the app's own Dart SDK and analyzer.
- Used by: `packages/cli/src/dart/helper.ts` and `packages/cli/src/kb/code.ts` (fingerprints).

**Engine (shared):**
- Purpose: turn NCM answers into facts (screens, actions, fields, texts, effects, conditions, edges) and gaps.
- Location: `packages/cli/src/engine/`.
- Contains: `extract.ts` (tree walk, rule matching, screen discovery), `values.ts` (argument binding into components and helpers), `conditions.ts`, `text.ts`, `domains.ts` (value domains for menus chosen by a field), `inventory.ts` (every shown or unexplained string), `code-index.ts` (every declaration and call in the app's own code), `linker.ts` (walks back from unreached UI to the tap that shows it), `coverage.ts`, `query.ts` (Code Query calls with caching), `symbols.ts`.
- Depends on: `profiles/` (rulebook), `resources/` (translated texts), the helper through `dart/helper.ts`.
- Used by: `project-commands.ts` (`scan`), which passes the result to `artifacts/build.ts`.

**Profiles (per stack):**
- Purpose: framework and package knowledge as YAML rows and modules. A widget, call or router is a profile line, not an engine branch.
- Location: `profiles/flutter/*.yaml` (core plus one module per package), loaded by `packages/cli/src/profiles/` (`builtin.ts` bundled list, `rulebook.ts` merge and activation, `match.ts` symbol matching, `path.ts` path evaluation such as `arg.child.text`). Per-project additions come from `.helpwright/helpwright.yaml`.
- Contains: role definitions (`roles.button` lists `ElevatedButton`, `TextButton`, `InkWell`…), navigate and trigger rules, state and map sections, `not_ui` lists.
- Depends on: the schema in `packages/core/src/schemas/profile.ts`.
- Used by: the engine. Modules activate only when the app's lock file lists their package.

**Resources (per stack):**
- Purpose: read the non-code files that change what users see.
- Location: `packages/cli/src/resources/` (`strings.ts`, `json.ts`, `xml.ts`, `getx.ts`, `slang.ts`, `apple.ts`, `android.ts`, `links.ts`, `messages.ts`, `errors.ts`, `index.ts`).
- Contains: ARB and easy_localization JSON, slang tables, GetX translations, `Info.plist`, entitlements, `AndroidManifest.xml`. Broken files stop the scan with exit 4.
- Used by: the engine and `artifacts/build.ts` (strings per locale, permissions, deep links).

**Artifacts (shared):**
- Purpose: the scan's written output, the app graph, plus derived indexes and gaps.
- Location: `packages/cli/src/artifacts/` (`build.ts` engine output to artifacts, `files.ts` writer and reader, `ids.ts` id and slug rules, `hash.ts`, `derived.ts` paths, flows, errors and gaps, `overview.ts`, `brief.ts` the compact per-screen view, `rename.ts` renamed-id matching, `inspect.ts` status and show reports).
- Written to: `.helpwright/artifacts/` (only by `helpwright scan`).
- Used by: the skill (reads them directly), `kb/` (validate, diff), and `inspect-commands.ts`.

**Knowledge base, approval and export (shared):**
- Purpose: check the agent's written KB and FAQs, approve FAQs, detect what a code change affects, and export.
- Location: `packages/cli/src/kb/`: `validate.ts`, `fix.ts`, `approval.ts` (`content.lock` states), `diff.ts`, `git.ts`, `baseline.ts`, `code.ts`, `source.ts`, `documents.ts`, `texts.ts`, `render.ts`, `review.ts`, `export.ts`, `kb-export.ts`, `faq-docs.ts`, `docx.ts`.
- Reads: `.helpwright/kb/` and `.helpwright/content/`. Writes: `.helpwright/export/` (`faq.json` for the app, support files for support platforms).

**Skill (shared, AI step):**
- Purpose: the instructions an AI agent follows to write the KB and FAQs from the artifacts, reading source only at gaps.
- Location: `skills/helpwright/` (`SKILL.md`, `reference/*.md`). Installed by `helpwright skill install` from text embedded in the binary (`skill-command.ts`).

## Data Flow

### Primary Request Path: `helpwright scan`

1. `bin.ts` parses arguments and dispatches to the command registry (`commands.ts`, `main.ts`).
2. `project.ts` locates `.helpwright/helpwright.yaml` and the app; `dart/detect.ts` finds the Flutter app and `dart/toolchain.ts` its SDK.
3. `dart/preflight.ts` checks dependencies, generated code and resources; on failure the command exits 4 with the exact fix (`prepare` runs fixes only when asked).
4. `dart/helper.ts` starts `helpwright_dart_helper --stdio`, and `dart/analysis.ts` asks for analyzer diagnostics (exit 4 on errors).
5. `profiles/rulebook.ts` builds the rulebook from the active modules and `helpwright.yaml`.
6. `engine/extract.ts` walks each screen's tree through the helper's `uiTree` answers, applying rules from `profiles/match.ts`; `engine/values.ts` binds arguments; `engine/conditions.ts` and `engine/text.ts` record conditions and texts; `resources/` supplies translations.
7. `engine/linker.ts`, `engine/inventory.ts` and `engine/code-index.ts` handle UI and strings no screen reached and produce coverage gaps.
8. `artifacts/build.ts` assembles facts, edges, derived indexes and gaps with content-based ids and two hashes each; `artifacts/files.ts` writes `.helpwright/artifacts/`.

### Secondary Flow: Agent writes the KB

1. The agent reads `overview.json`, then `helpwright show --brief <screen>` per screen (`artifacts/brief.ts`).
2. It opens source only where a gap would change the manual, and writes `.helpwright/kb/` and `.helpwright/content/` with citations `[ref:…]` and `[code:file:line]`.
3. `helpwright validate` (`kb/validate.ts`) checks citations, coverage and format; `--fix` fills `grounded_in`.

### Tertiary Flow: Approve, diff, export

1. `helpwright approve` (`kb/approval.ts`) writes each approved FAQ's hashes and code reasons into `content.lock`.
2. After a code change, `helpwright diff` (`kb/diff.ts`) uses git (`kb/git.ts`) for changed files, helper fingerprints (`kb/code.ts`) to confirm real changes, and `reaches` and citations to find stale pages, FAQs and checks.
3. `helpwright export` (`kb/export.ts`) writes `faq.json` and, through `kb/kb-export.ts` and `kb/faq-docs.ts` with `kb/docx.ts`, the support-platform files.

**State Management:**
- The scan is stateless apart from the files it writes. Artifacts are the state; they are rebuilt from scratch each scan, with diffs done against git history and `content.lock`.
- Helper process state is per scan: started, asked, stopped.

## Key Abstractions

**Fact (artifact node):**
- Purpose: one user-visible thing (screen, action, field, text, message, path, flow, error, permission).
- Examples: `packages/core/src/schemas/artifacts.ts`, `packages/cli/src/artifacts/build.ts`.
- Pattern: content-derived id (`action.intro.get_started`), `source` with `file`, `line`, `confidence` (`exact`, `inferred`, `traced`), and two hashes (`meaning`, `text`).

**Edge:**
- Purpose: a relation between facts (`navigates_to` with `mode`, `gated_by`, `opens`).
- Examples: `packages/core/src/schemas/artifacts.ts`, `artifacts/edges.jsonl`.
- Pattern: `{from, type, to, …}` one JSON object per line.

**Gap:**
- Purpose: something the scan saw but could not turn into a fact, with place and kind (`unresolved_effect`, `unreached_ui`, `orphan_screen`, `unexplained_string`, `unreached_declaration`).
- Examples: `packages/cli/src/engine/coverage.ts`, `artifacts/derived.ts`, `derived/gaps.json`.

**Rulebook and role:**
- Purpose: a profile's roles (button, field, text, tab, dialog…) and effects (navigate, close, open URL…) are the vocabulary the engine uses.
- Examples: `packages/cli/src/profiles/rulebook.ts`, `profiles/flutter/core.yaml`.
- Pattern: data-driven; a new widget is one profile row, per the design rule "one mechanism per role".

**NCM (normalized code model):**
- Purpose: a language-neutral answer shape from the helper (`invoke`, `closure`, `literal`, `expr`, `conditional`).
- Examples: `packages/core/src/schemas/ncm.ts`, `analyzers/dart/lib/src/ncm.dart`.

**Code Query API:**
- Purpose: the questions the engine asks the helper, over JSON-RPC.
- Examples: `packages/core/src/schemas/protocol.ts`, `analyzers/dart/lib/src/api.dart`.

## Entry Points

**`helpwright` binary:**
- Location: `packages/cli/src/bin.ts` (source), `scripts/build.ts` (standalone build to `dist/helpwright`).
- Triggers: a user or agent runs the command.
- Responsibilities: parse, dispatch, print, exit with a code.

**Helper process:**
- Location: `analyzers/dart/bin/helpwright_dart_helper.dart`.
- Triggers: started by `packages/cli/src/dart/helper.ts` for `scan` and `diff`; speaks JSON-RPC over stdin and stdout.

**Skill:**
- Location: `skills/helpwright/SKILL.md`.
- Triggers: `/helpwright` (or `$helpwright` in Codex, `@helpwright` in Cursor) in an agent.

**Install scripts:**
- Location: `install.sh`, `install.ps1`. They download a release's two files, check checksums, and may install the skill.

## Architectural Constraints

- **Threading:** single-threaded Node.js event loop for the CLI; the helper is a separate process. Fixture checks run in parallel at the test level only.
- **Global state:** the profile rulebook and the built-in profiles are loaded once per process (`profiles/builtin.ts`). The helper session is per process.
- **Circular imports:** none known to the maintainers; keep `engine/` free of `kb/` imports and `kb/` free of `engine/` imports, except through artifacts.
- **Determinism:** no clock, random or host-dependent values in the scan path; the CLI writes sorted output.
- **Platforms:** the CLI and helper build for macOS, Linux and Windows (`.github/workflows/release.yml`).
- **Ids:** content-based and checked every scan (`engine` reports `id_collision` warnings).

## Anti-Patterns

### A framework branch in the engine

**What happens:** code that checks for a specific widget or package name inside `packages/cli/src/engine/`.
**Why it's wrong:** the engine must stay framework-free; each new widget then costs engine code and breaks the one-mechanism rule.
**Do this instead:** add a profile row or module in `profiles/<framework>/`, with a fixture that isolates the pattern (`fixtures/README.md`).

### Facts from guesses

**What happens:** resolving an unknown name to the most likely candidate.
**Why it's wrong:** the KB and FAQs cite these facts; a wrong fact is worse than a missing one.
**Do this instead:** record a gap with its `file:line` (see `engine/coverage.ts`).

### Hand-editing artifacts

**What happens:** changing `.helpwright/artifacts/` by hand.
**Why it's wrong:** the next `scan` overwrites it and the determinism guarantee is void.
**Do this instead:** change the engine or a profile, then rescan.

## Error Handling

**Strategy:** every command returns a `CommandResult` with an exit code and, on failure, a `fix` line naming the next command (`output.ts`, `main.ts`).

**Patterns:**
- Preflight failures: exit 4, with the exact command to run (`dart/preflight.ts`).
- Analyzer errors: exit 4 (`dart/analysis.ts`).
- Format errors in resources: exit 4 (`resources/errors.ts`).
- Unknown keys in profiles or `helpwright.yaml`: errors (strict schemas).
- Newer format than the CLI reads: stop with `newer_format`.

## Cross-Cutting Concerns

**Logging:** `packages/cli/src/log.ts`, debug output on demand.
**Validation:** Zod schemas in `packages/core` at every boundary (files, helper answers, profiles, config).
**Authentication:** not applicable to the CLI. The helper and tools run locally; no service calls exist in the scan path.

---

*Architecture analysis: 2026-12-11*
