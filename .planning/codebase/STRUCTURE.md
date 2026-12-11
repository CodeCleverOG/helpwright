---
last_mapped_at: 2026-12-11
---
# Codebase Structure

**Analysis Date:** 2026-12-11

## Directory Layout

```
helpwright/
├── packages/
│   ├── core/              # @helpwright/core: shared contracts (Zod schemas, TOOL_NAME)
│   └── cli/               # @helpwright/cli: the `helpwright` program (src/, test/)
├── analyzers/
│   └── dart/              # Dart helper (helpwright_dart_helper): lib/src, bin, test
├── profiles/
│   ├── flutter/           # Flutter profile modules (core.yaml + one per package)
│   └── README.md          # How to write a profile
├── fixtures/              # 32 tiny Flutter apps, one pattern each, with golden expected/ output
│   └── README.md          # ID, source and effect conventions
├── schemas/
│   └── v1/                # Generated JSON Schema (pnpm schemas) + examples/
├── skills/
│   └── helpwright/        # The agent skill: SKILL.md and reference/
├── scripts/               # Build, check, schema export and link scripts
├── website/               # Public website (Astro + Starlight), its own toolchain
├── .github/
│   ├── workflows/         # release.yml (version tags), pages.yml (website)
│   └── assets/            # README images (SVG, light and dark)
├── .planning/codebase/    # These analysis documents
├── ARCHITECTURE.md        # How Helpwright works inside
├── CONTRIBUTING.md        # How to contribute
├── CLAUDE.md              # Context for agents working on the repository
├── README.md              # User-facing documentation
├── CHANGELOG.md           # One entry per version
├── install.sh, install.ps1  # One-line installers for release downloads
├── package.json           # Root scripts (pnpm check, test, build)
├── pnpm-workspace.yaml    # Workspace: packages/*
├── tsconfig.json, vitest.config.ts, eslint.config.js, .prettierrc.json
└── LICENSE, NOTICE        # Apache 2.0
```

## Directory Purposes

**`packages/core/`:**
- Purpose: contracts shared by the CLI and any future runtime.
- Contains: `src/index.ts` (exports `TOOL_NAME` and the schemas), `src/schemas/` (one file per contract family), `test/` (schema and SQLite tests).
- Key files: `src/schemas/artifacts.ts`, `src/schemas/ncm.ts`, `src/schemas/protocol.ts`, `src/schemas/profile.ts`, `src/schemas/kb.ts`, `src/schemas/content.ts`.

**`packages/cli/src/` (top level):**
- Purpose: the CLI program.
- Contains: `bin.ts`, `main.ts`, `commands.ts`, `project-commands.ts`, `inspect-commands.ts`, `kb-commands.ts`, `skill-command.ts`, `uninstall-command.ts`, `project.ts`, `config.ts`, `output.ts`, `log.ts`, `exec.ts`.
- Subfolders: `artifacts/`, `dart/`, `engine/`, `kb/`, `profiles/`, `resources/` (see below).

**`packages/cli/src/artifacts/`:**
- Purpose: build and write `.helpwright/artifacts/`.
- Key files: `build.ts`, `files.ts`, `derived.ts`, `ids.ts`, `hash.ts`, `overview.ts`, `brief.ts`, `rename.ts`, `inspect.ts`.

**`packages/cli/src/dart/`:**
- Purpose: Flutter-specific project setup, preflight and the helper client.
- Key files: `helper.ts` (starts and talks to the helper), `preflight.ts`, `prepare.ts`, `toolchain.ts`, `detect.ts`, `analysis.ts`, `generated.ts`, `l10n.ts`, `slang.ts`, `pubspec.ts`, `version-constraint.ts`, `app-name.ts`.

**`packages/cli/src/engine/`:**
- Purpose: the stack-agnostic extraction engine.
- Key files: `extract.ts`, `values.ts`, `conditions.ts`, `text.ts`, `domains.ts`, `inventory.ts`, `code-index.ts`, `linker.ts`, `coverage.ts`, `query.ts`, `symbols.ts`.

**`packages/cli/src/kb/`:**
- Purpose: checks, approval, change detection and export of the agent's KB and FAQs.
- Key files: `validate.ts`, `fix.ts`, `approval.ts`, `diff.ts`, `git.ts`, `baseline.ts`, `code.ts`, `source.ts`, `documents.ts`, `texts.ts`, `render.ts`, `review.ts`, `export.ts`, `kb-export.ts`, `faq-docs.ts`, `docx.ts`.

**`packages/cli/src/profiles/`:**
- Purpose: load and evaluate profiles.
- Key files: `builtin.ts`, `rulebook.ts`, `match.ts`, `path.ts`.

**`packages/cli/src/resources/`:**
- Purpose: readers for translation, permission and link files.
- Key files: `strings.ts`, `json.ts`, `xml.ts`, `getx.ts`, `slang.ts`, `apple.ts`, `android.ts`, `links.ts`, `messages.ts`, `errors.ts`, `index.ts`.

**`packages/cli/test/`:**
- Purpose: unit and integration tests (Vitest).
- Key files: `engine-fixtures.test.ts`, `fixtures-flutter.test.ts` (real Flutter runs), `fixtures.test.ts`, `helper.test.ts`, `harness.ts`, `fake-project.ts`, `engine-fixture.ts`, `kb-fixture.ts`, `profile-fixture.ts`, `setup.ts`, `release.test.ts`.

**`analyzers/dart/`:**
- Purpose: the Dart helper.
- Key files: `bin/helpwright_dart_helper.dart`, `lib/src/server.dart`, `lib/src/api.dart`, `lib/src/normalizer.dart`, `lib/src/session.dart`, `lib/src/fingerprints.dart`, `lib/src/calls.dart`.
- Tests: `test/*.dart`, with `glob_cases.json` as input data. Build output goes to `analyzers/dart/build/` (ignored).

**`profiles/flutter/`:**
- Purpose: built-in Flutter rulebook modules, bundled into the binary.
- Contains: `core.yaml` (Flutter itself) and modules for `auto_route`, `go_router`, `get`, `riverpod`, `flutter_bloc`, `gen_l10n`, `easy_localization`, `slang`, `permission_handler`, `url_launcher`, `share_plus`, `image_picker`, `file_picker`, `fluttertoast`, `flutter_smart_dialog`, `animated_bottom_navigation_bar`, and the map packages (`google_maps_flutter`, `flutter_map`, `maplibre`, `maplibre_gl`, `mapbox_maps_flutter`).

**`fixtures/`:**
- Purpose: one small app per pattern, the source of every engine rule.
- Contains: one folder per fixture with `lib/`, `pubspec.yaml`, and `expected/` (`artifacts.json`, `ncm.json`). `fixtures/README.md` holds the conventions.
- Names (examples): `no_l10n`, `l10n_gen`, `l10n_slang`, `nav_go_router`, `nav_auto_route`, `nav_stack`, `nav_nested`, `tabs_state`, `tabs_pickers`, `maps`, `state_riverpod`, `inventory`, `linker`, `domains`, `effects`.

**`schemas/v1/`:**
- Purpose: JSON Schema exported from `packages/core` (never hand-edited). Generated by `pnpm schemas` (`scripts/export-schemas.ts`).
- Contains: `artifacts-*.json`, `ncm*.json`, `code-query-*.json`, `profile-module.json`, `helpwright-yaml.json`, `kb-frontmatter.json`, `faq-frontmatter.json`, `faq-export.json`, `content-lock.json`, `diff-report.json`, and `examples/` validated by tests.

**`skills/helpwright/`:**
- Purpose: the AI skill, one text for every agent host (Claude Code, Cursor, Codex).
- Contains: `SKILL.md`, `reference/` (`kb-format.md`, `faq-format.md`, `reading-artifacts.md`, `style-guide.md`, `updating.md`).

**`scripts/`:**
- Purpose: developer and build tooling.
- Key files: `check.ts` (`pnpm check`), `check-fixtures.sh`, `build.ts` (binary via Node SEA), `build-helper.ts`, `export-schemas.ts`, `link-global.ts`.

**`website/`:**
- Purpose: the public documentation site. Has its own `package.json`, `CLAUDE.md` and toolchain, and is outside the pnpm workspace.

**`.github/`:**
- `workflows/release.yml` builds downloads on version tags. `workflows/pages.yml` deploys the website. `assets/` holds README images.

## Key File Locations

**Entry Points:**
- `packages/cli/src/bin.ts`: the CLI binary.
- `analyzers/dart/bin/helpwright_dart_helper.dart`: the Dart helper.
- `skills/helpwright/SKILL.md`: the agent skill.

**Configuration:**
- `package.json`, `pnpm-workspace.yaml`, `tsconfig.json`, `vitest.config.ts`, `eslint.config.js`, `.prettierrc.json`: tooling.
- `.node-version`: pinned Node version.
- `analyzers/dart/pubspec.yaml`: helper dependencies.
- `.helpwright/helpwright.yaml` (in a user's app, created by `helpwright init`): per-app rules.

**Core Logic:**
- `packages/core/src/schemas/`: contracts.
- `packages/cli/src/engine/extract.ts`: the tree walk.
- `packages/cli/src/profiles/rulebook.ts`: rulebook assembly.
- `packages/cli/src/artifacts/build.ts`: artifact assembly.

**Testing:**
- `packages/cli/test/`: CLI tests.
- `packages/core/test/`: contract tests.
- `analyzers/dart/test/`: helper tests.
- `fixtures/*/expected/`: golden output per fixture.

## Naming Conventions

**Files:**
- TypeScript source: kebab-case, e.g. `kb-export.ts`, `code-index.ts`, `project-commands.ts`. Schema files are named after the contract, e.g. `artifacts.ts`, `content.ts`.
- Dart source: snake_case, e.g. `api.dart`, `fingerprints.dart`.
- Profiles: snake_case matching the package name, e.g. `go_router.yaml`, `easy_localization.yaml`.
- Fixtures: snake_case folder names by pattern, e.g. `nav_go_router`, `l10n_slang`.
- Tests: `<module>.test.ts`.
- Generated JSON Schema: `schemas/v1/<contract>.json`.

**Directories:**
- Packages and folders: lowercase, one word or kebab-case (`packages/cli`, `analyzers/dart`).
- Generated output: `dist/`, `analyzers/dart/build/`, `node_modules/` (gitignored).

**Identifiers in artifacts:**
- Facts: `<kind>.<scope>.<name>` (e.g. `action.intro.get_started`, `string.lit.get_started`). Content-derived and stable.

## Where to Add New Code

**A new widget, call or package (Flutter):**
- Profile row or module: `profiles/flutter/<package>.yaml` (or `core.yaml` for Flutter itself).
- Fixture that isolates the pattern: `fixtures/<pattern_name>/`, then its golden in `expected/`.
- Tests: `packages/cli/test/profile-modules-flutter.test.ts` for module-level checks.

**A new engine rule:**
- Implementation: `packages/cli/src/engine/` (the file that owns the concept: `extract.ts`, `values.ts`, `conditions.ts`, `text.ts`, `domains.ts`, `linker.ts`).
- Fixture first: `fixtures/<pattern>/` with expected artifacts. Tests: `packages/cli/test/engine.test.ts` and `engine-fixtures.test.ts`.

**A new artifact or gap kind:**
- Schema: `packages/core/src/schemas/artifacts.ts`, then `pnpm schemas`.
- Builder: `packages/cli/src/artifacts/build.ts` or `derived.ts`.
- Tests: `packages/cli/test/artifacts.test.ts`.

**A new CLI command:**
- Definition: the command module that fits (`project-commands.ts`, `inspect-commands.ts`, `kb-commands.ts`), registered in `packages/cli/src/commands.ts`.
- Tests: `packages/cli/test/main.test.ts` or the matching module test.

**A new KB or FAQ check:**
- Implementation: `packages/cli/src/kb/validate.ts` (and `fix.ts` if it can be fixed automatically).
- Contract: `packages/core/src/schemas/kb.ts`.

**A new resource reader:**
- Implementation: `packages/cli/src/resources/<format>.ts`, wired through `resources/index.ts`.
- Test: `packages/cli/test/resources.test.ts` and `resources-fixtures.test.ts`.

**A new language helper:**
- A separate directory beside `analyzers/dart/`, answering the Code Query API in the NCM shape (`packages/core/src/schemas/protocol.ts`).
- Its stack's preflight goes in a new folder beside `packages/cli/src/dart/`, plus profile folders beside `profiles/flutter/`.

**Shared utilities:**
- Contracts and types: `packages/core/src/schemas/`.
- Hashing and ids: `packages/cli/src/artifacts/hash.ts` and `ids.ts`.
- Process execution: `packages/cli/src/exec.ts`.

## Special Directories

**`.helpwright/` (in a user's app, not in this repository):**
- Purpose: artifacts, KB, content, export and `helpwright.yaml`.
- Generated: partly (`artifacts/`, `export/` by commands); `kb/` and `content/` written by the agent.
- Committed: yes, so the diff can read history (`helpwright init` keeps it in git).

**`analyzers/dart/build/`, `dist/`:**
- Purpose: compiled helper and binary.
- Generated: yes (`pnpm build:helper`, `pnpm check:full`).
- Committed: no.

**`schemas/v1/`:**
- Generated: yes, by `pnpm schemas`. Committed: yes, and a test checks it is current.

**`fixtures/*/expected/`:**
- Golden output. Updated with `pnpm test:update`; review the diff before committing.

**`node_modules/`, `website/node_modules/`, `website/dist/`:**
- Dependencies and build output. Not committed.

---

*Structure analysis: 2026-12-11*
