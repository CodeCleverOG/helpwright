# CLAUDE.md

Context for AI agents working on Helpwright's code. People start with [CONTRIBUTING.md](CONTRIBUTING.md); everything here applies to them too.

## What Helpwright is

A developer tool in two parts:

- **The `helpwright` program (the CLI)** scans an app's code and **deterministically** writes the **artifacts**: the app graph of everything users can see and do (screens, actions, texts, conditions, where each tap leads) plus **gaps**, everything it couldn't work out, with `file:line`. No AI at scan time.
- **The Helpwright skill** tells an AI agent (Claude Code, Cursor, Codex) to read the artifacts, open the code where a gap would change what users see or do, and write the **knowledge base**: the app's user manual, in a fixed format. From it, the agent writes **FAQs**. A person approves them; the CLI checks, approves, finds what a code change affects, and exports.

Supported today: Flutter. The design is stack-agnostic: other stacks are planned (React Native, Kotlin, Swift, then React and Next.js).

## Read before changing code

| To change | Read first |
|---|---|
| Anything | [ARCHITECTURE.md](ARCHITECTURE.md): the pipeline, each part, the rules below in more detail |
| What a widget, call or package means | [profiles/README.md](profiles/README.md) |
| Engine behavior | [fixtures/README.md](fixtures/README.md): the conventions every fact follows (ids, sources, effects), and every pattern's fixture |
| A file format | the Zod schema in `packages/core/src/schemas/`, then `pnpm schemas` |
| What users see | [README.md](README.md) and [CHANGELOG.md](CHANGELOG.md) |

## Repository map

| Path | What |
|---|---|
| `packages/core/` | Shared library: `TOOL_NAME` (the product name lives only here) and every contract in `src/schemas/` (artifacts, NCM, the Code Query API, profiles, `helpwright.yaml`, KB and FAQ frontmatter, `content.lock`, the FAQ export) |
| `packages/cli/src/` | The CLI. `main.ts` (parsing, output envelope, exit codes), `commands.ts` (registry), `project-commands.ts` (`init`, `prepare`, `scan`), `inspect-commands.ts` (`status`, `show`), `kb-commands.ts` (`validate`, `diff`, `approve`, `export`), `skill-command.ts`, `uninstall-command.ts` |
| `packages/cli/src/engine/` | The engine: turns the helper's answers into facts and gaps |
| `packages/cli/src/profiles/` | Loads profile modules into one rulebook, matches symbols, evaluates paths |
| `packages/cli/src/artifacts/` | Builds and writes `.helpwright/artifacts/`: ids, hashes, derived paths, flows, errors and gaps, `status` and `show` |
| `packages/cli/src/kb/` | Reads the KB and FAQs: validate and `--fix`, approval and `content.lock`, `diff`, export (`faq.json`, `.md`, `.docx`) |
| `packages/cli/src/dart/` | Flutter project setup: finding apps and the SDK, the preflight, `prepare`, and `helper.ts` (launches the helper) |
| `packages/cli/src/resources/` | Files that aren't code: translations (ARB, easy_localization, slang, GetX), `Info.plist`, entitlements, `AndroidManifest.xml` |
| `analyzers/dart/` | The Dart helper (`helpwright_dart_helper`): reads code with Dart's analyzer and answers in NCM over JSON-RPC |
| `profiles/flutter/` | Profile modules: `core.yaml` for Flutter, one per package. Bundled into the binary |
| `skills/helpwright/` | The skill: `SKILL.md` and `reference/`. One text for every agent; `helpwright skill install` writes it from the binary |
| `schemas/v1/` | JSON Schema generated from the Zod schemas, with examples. Never edit by hand |
| `fixtures/` | Small Flutter apps, one pattern each, with hand-written `expected/artifacts.json` and the helper's `expected/ncm.json` |
| `scripts/` | Build (`dist/helpwright` + the helper), helper build, third-party notices, schema export, checks, global link |
| `website/` | The public website (Astro + Starlight): its own `package.json` and toolchain, outside the pnpm workspace and the root lint |
| `install.sh`, `install.ps1`, `.github/workflows/` | One-line install from a release; the checks on every pull request (`ci.yml`); release builds on a version tag; the website's deploy |
| `.planning/` | Planned work, public: the project, requirements, roadmap and state, each phase's context, plans and summaries, and the `codebase/` maps. See [Working through GSD](#working-through-gsd) |

## Commands

Node 26, pnpm 10 or later (it switches itself to the version `package.json` pins), and Flutter for the fixture and helper tests.

| Command | Does |
|---|---|
| `pnpm install` | Install |
| `pnpm helpwright <args>` | Run the CLI from source (from the repository root) |
| `pnpm test` | Unit tests, in seconds |
| `pnpm test:fixtures` | Builds the helper, then scans every fixture with real Flutter and compares with its golden files. `-t <fixture>` for one |
| `pnpm test:dart` | The helper's own tests |
| `pnpm check` | Lint, types and unit tests; the fixture and Dart tests only when their inputs changed since they last passed |
| `pnpm check:full` | Everything, plus the release build |
| `pnpm test:update` | Rewrites golden files from the current output; review the git diff |
| `pnpm schemas` | Re-exports `schemas/v1/` after a schema change |
| `pnpm build`, `pnpm build:helper` | Build the binary and the helper |
| `pnpm notices` | Writes `dist/THIRD-PARTY-NOTICES`, the licenses of what the two binaries bundle. Needs Dart (`DART_HOME`) and downloads the pinned Node once; CI and the release build run it |
| `pnpm link:global [--remove]` | Put a development `helpwright` on `PATH` |

**While working:** run `pnpm test` and only the fixtures a change touches (`pnpm test:fixtures -t no_l10n`). Run `pnpm check` before proposing a commit.

## Working through GSD

Planned work lives in `.planning/`: `ROADMAP.md` lists the phases, and `phases/<NN>-<name>/` holds each phase's decisions (`CONTEXT`), plans (`PLAN`) and what was done (`SUMMARY`). Maintainers own the scope in `PROJECT.md`, `REQUIREMENTS.md` and `ROADMAP.md`: to add, drop or change a requirement or a phase, propose it in an issue first. GSD's own progress updates to these files are fine.

If you use [GSD](https://github.com/open-gsd/gsd-core), it is the recommended way to do the work:

| Command | For |
|---|---|
| `/gsd-execute-phase <N>` | A planned phase: carries out its plans |
| `/gsd-quick` | A small fix or change, with its own plan, checks and commit |
| `/gsd-fast` | A trivial edit, done in place |
| `/gsd-debug` | A bug: finds the cause before changing code |

Without GSD, follow [CONTRIBUTING.md](CONTRIBUTING.md): a phase's `PLAN` files can be carried out by hand. The design rules and `pnpm check` apply either way.

`.planning/codebase/` describes the stack, integrations, structure, conventions, tests and known concerns in more detail. Where it disagrees with this file or ARCHITECTURE.md, this file and ARCHITECTURE.md win.

## Design rules

These are not up for change in a normal contribution.

1. **The scan is deterministic.** No AI, no clock, no randomness, sorted output. Same code, same artifacts, byte for byte. Anything that writes output has a test that runs it twice.
2. **AI only writes the docs.** The agent, following the skill, writes the KB and FAQs and may read code for gaps. Nothing else uses an LLM.
3. **Base layer and tool layer.** One helper per language answers the same Code Query API in the same shape (NCM). One engine, which knows no framework, turns answers into facts using **profiles**: YAML rulebooks shipped with Helpwright. Profiles are inputs, never scan output.
4. **One mechanism per role, never one per widget.** Every kind of element (text, button, field, switch, slider, list, tab, bar, dialog, sheet, message…), every effect (navigate, open a link, share…) and every app-level concern (routers, translations, state) is one role with one general mechanism, whoever provides the widget: the framework, an app's own component, or a package. Framework widgets are profile rows; an app's component gets a role when its root has one filled from its own parameters; packages with no profile are read the same way. A new widget kind is a profile line or nothing, never an engine branch. If a case seems to need its own engine code, find the general shape it belongs to first.
5. **Supported languages only:** Dart today; TypeScript/JavaScript, Kotlin and Swift planned. No tree-sitter or best-effort fallback for anything else.
6. **Strict preflight.** If dependencies, generated code (only the generators the app uses) or analysis are broken, the scan stops with exit code 4 and the exact fix command. Nothing is installed silently; `helpwright prepare` does it when asked.
7. **A gap, never a guess.** A fact Helpwright isn't sure of is recorded as a gap with `file:line`, including code it never explained. A wrong fact is worse than a missing one. A fact with a known tap but an unknown label or effect keeps that part marked missing.
8. **Confidence levels:** `exact` (a profile rule matched), `inferred` (worked out from source), `traced` (found through indirect links, such as state management).
9. **Not top-down from `main`.** Every file's UI is listed on its own, every screen found is a starting point, and pages are also found bottom-up (a class whose root is a page frame is a screen even when nothing opens it). One miss near `main` must never hide the rest of the app.
10. **Three layers:** the artifacts (`.helpwright/artifacts/`, written only by `helpwright scan`, never edited by hand), the KB (`.helpwright/kb/`, agent-written, person-approved), content (`.helpwright/content/`, FAQs from the KB). The KB cites facts (`[ref:<id>]`) and code (`[code:file:line]`); `content.lock` keeps the hashes of what each approved FAQ rests on.
11. **A rescan is a full rebuild,** then `helpwright diff` compares with what was approved and lists only the docs a change touched.
12. **Only a person approves.** In a terminal, or on the user's own clear yes in the chat (`helpwright approve … --yes`). The agent never approves on its own judgment.

## Terminology

| Term | Means |
|---|---|
| **Artifacts** / **app graph** | What `helpwright scan` writes: facts, relations, derived indexes and gaps. In code: `Artifacts`, `ArtifactNode`, `ArtifactEdge` |
| **Fact** / **relation** | One node / one edge of the artifacts |
| **Gap** | Something the scan saw but couldn't turn into a fact, or code it never explained, with `file:line` |
| **KB** | The user manual the agent writes. `kb`/`Kb` in code means only this, never the artifacts |
| **FAQ** | A question and answer written from the KB, approved by a person |
| **Skill** | The instructions in `skills/helpwright/` that agents follow |
| **Helper** | A per-language program that reads code with the compiler; today `helpwright_dart_helper` |
| **NCM** | The normalized code model: the shape of every helper answer |
| **Profile** | A YAML rulebook for a framework or package |

## Engineering standards

- **Accuracy first.** The goal is docs users can trust. When a fact is uncertain, record a gap.
- **Patterns, not apps.** Every engine or profile rule comes from a fixture that isolates the pattern. Handle shapes that recur across apps (project layouts, architectures, state management, routers), never one project's names. Check that apps without the pattern give byte-identical artifacts.
- **Simple and lean.** The smallest design that handles the real cases. No speculative options, dead code or duplicates. Reuse before adding.
- **Tested, edges included.** Every change ships with tests: failures, empty or broken projects, missing files, unresolvable code, non-English text, cycles, large files.
- **Formats change on purpose.** A schema change means `pnpm schemas`, updated examples, and a CHANGELOG entry. Unknown keys in profiles and `helpwright.yaml` stay errors.
- **One version.** The CLI, core, the helper and the skill share one version; a test checks they agree.
- **Public files stay public.** Don't add personal paths, private app names or internal notes to anything in this repository.
- **Suggest before building.** If a better approach than the one asked for exists, say so and agree on it first.
