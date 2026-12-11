---
last_mapped_at: 2026-12-11
---
<!-- refreshed: 2026-12-11 -->

# Coding Conventions

**Analysis Date:** 2026-12-11

## Naming Patterns

**Files:**
- Source files are lowercase kebab-case: `packages/cli/src/kb-commands.ts`, `packages/cli/src/dart/preflight.ts`, `packages/cli/src/engine/code-index.ts`.
- One folder per concern under `packages/cli/src/` (`artifacts/`, `dart/`, `engine/`, `kb/`, `profiles/`, `resources/`). Top-level command files end in `-commands.ts` (`inspect-commands.ts`, `project-commands.ts`, `kb-commands.ts`) or `-command.ts` (`skill-command.ts`, `uninstall-command.ts`).
- Tests mirror the source name in `packages/cli/test/` (`approve.test.ts`, `validate.test.ts`, `values.test.ts`). Shared test helpers have no `.test` suffix: `fake-project.ts`, `harness.ts`, `kb-fixture.ts`, `profile-fixture.ts`, `engine-fixture.ts`, plus `setup.ts` (vitest `setupFiles`).
- Fixture apps are snake_case folders under `fixtures/`, named after the one pattern they isolate: `nav_go_router`, `l10n_slang`, `tabs_pickers`.
- Dart sources under `analyzers/dart/lib/src/` are snake_case, Dart's convention (`analyzers/dart/test/fingerprints_test.dart`).
- Profile modules are YAML files named after the package or area: `profiles/flutter/core.yaml`, `profiles/flutter/...` (see `profiles/README.md`).
- Generated JSON Schema lives in `schemas/v1/` and is never hand-edited (`pnpm schemas` regenerates it).

**Functions:**
- camelCase for every function and method: `spawnCommand`, `processRunner`, `tempDir`, `fileHash`, `readFullLock` (`packages/cli/src/exec.ts`, `packages/cli/test/fake-project.ts`, `packages/cli/src/kb/approval.ts`).
- Command objects are factories or constants named `<name>Command`: `approveCommand`, `diffCommand`, `exportCommand`, `validateCommand` (`packages/cli/src/kb-commands.ts`), collected in the registry `COMMANDS` in `packages/cli/src/commands.ts`.
- Test helpers that build a scenario take a verb-like name: `writeProject`, `goodFiles`, `runIn`, `example`, `fakeSdk`.

**Variables:**
- camelCase locals; module-level constants in SCREAMING_SNAKE_CASE for paths and env names: `ARTIFACTS_DIR`, `HELPWRIGHT_DIR`, `LOCK_FILE`, `KB_DIR` (`packages/cli/src/config.ts`, `packages/cli/src/kb/documents.ts`), and `UPDATE_ENV` in the harness.
- Test constants at the top of a test file: `const LOCK = '.helpwright/content.lock';`, `const ID = 'faq.reset_your_password';` (`packages/cli/test/approve.test.ts`).
- Environment variables are prefixed `HELPWRIGHT_` (`HELPWRIGHT_DEBUG`, `HELPWRIGHT_DART_HELPER`, `HELPWRIGHT_FLUTTER_TESTS`).

**Types:**
- PascalCase for interfaces, type aliases, classes and Zod schemas: `CommandContext`, `CommandResult`, `HelpwrightError`, `ErrorItem`, `Envelope`, `ArtifactNode`.
- Zod schemas are PascalCase constants and their TypeScript types share the name: `export const Platform = z.enum([...]); export type Platform = z.infer<typeof Platform>;` (`packages/core/src/schemas/common.ts`).
- Enum-like objects use `as const` with a PascalCase name and a derived union type: `export const ExitCode = {...} as const; export type ExitCode = ...` (`packages/cli/src/output.ts`).
- Schema files in `packages/core/src/schemas/` are named by contract (`artifacts.ts`, `kb.ts`, `content.ts`, `profile.ts`, `ncm.ts`, `helpwright-yaml.ts`).

## Code Style

**Formatting:**
- Prettier 3 (`.prettierrc.json`): `singleQuote: true`, `printWidth: 100`, otherwise defaults (semicolons, trailing commas, 2-space indent).
- Run through `pnpm lint` (`prettier --check`) and `pnpm format` (`prettier --write`).
- Generated and golden files are excluded (see `.prettierignore`); golden JSON is written in canonical, sorted form by the code itself.
- Line endings are LF for every Helpwright file (`.gitattributes`: `* text=auto eol=lf`); only `*.ps1` is CRLF.

**Linting:**
- ESLint 10 flat config in `eslint.config.js`: `@eslint/js` recommended plus `typescript-eslint` `strictTypeChecked`, with `projectService: true`. Prettier rules come last to switch off style conflicts.
- Override: `@typescript-eslint/restrict-template-expressions` allows numbers (`allowNumber: true`).
- `**/*.js` files skip type-checked rules.
- Ignored by ESLint: `analyzers/`, `website/`, build output, plus leftover entries for folders not in this repository (see CONCERNS.md).
- No `eslint-disable` comments and no `as any` in `packages/*/src` or `packages/*/test`. Type assertions appear only where a parser's output is checked later (`JSON.parse(...) as Envelope` in tests).
- Dart: `analyzers/dart/analysis_options.yaml` includes `package:lints/recommended.yaml` with `strict-casts`, `strict-inference`, `strict-raw-types`; `pnpm test:dart` runs `dart format --set-exit-if-changed` and `dart analyze --fatal-infos`.

**TypeScript module style:**
- ESM throughout (`"type": "module"` in `package.json`), Node 26.
- Imports use the `.ts` extension for local files: `import { ExitCode } from './output.ts';`, `import { run } from '../src/main.ts';`.
- Node built-ins always use the `node:` prefix: `import { readFileSync } from 'node:fs';`, `import { parseArgs } from 'node:util';`.
- Type-only imports use `import type`: `import type { Logger, TextSink } from './log.ts';`, and mixed imports inline the marker: `import { ExitCode, type Envelope } from '../src/output.ts';`.
- Shared package imports use the workspace name: `@helpwright/core` (the contracts) from `packages/cli`.
- `import.meta.dirname` and `import.meta.url` for file locations (`packages/cli/test/harness.ts`, `scripts/check.ts`), no `__dirname`.
- Package JSON imports use attributes: `import pkg from '../package.json' with { type: 'json' };` (`packages/cli/src/main.ts`).
- Doc comments open each module with a `/** ... */` block that says what the file does and why, in plain sentences. Exported functions get a short `/** */` above them; inline `//` comments explain a non-obvious choice.

## Import Organization

**Order (as observed):**
1. Node built-ins (`node:child_process`, `node:fs`, `node:path`, `node:util`).
2. Third-party packages (`vitest`, `yaml`, `zod`).
3. Workspace package (`@helpwright/core`).
4. Local modules, relative, sorted roughly from parent to sibling (`../src/...` in tests, `./output.ts`, `./commands.ts` in source).

Blank lines separate the groups in most files; ESLint does not enforce the order.

**Path Aliases:**
- None. Imports are relative paths with `.ts`, or the `@helpwright/core` package name.

## Error Handling

**Expected failures use `HelpwrightError`:**
- `HelpwrightError` (`packages/cli/src/output.ts`) carries `code`, `message`, `fix` and an `exitCode`. Every expected error names the next step in `fix`, so an agent or a person can act on it.
- Throw it with a stable snake_case code: `invalid_config`, `unknown_command`. Example from `packages/cli/src/config.ts`:
  ```typescript
  throw new HelpwrightError(
    'invalid_config',
    `${CONFIG_FILE} is invalid at ${where}: ${issue?.message ?? 'unknown problem'}.`,
    `Fix ${CONFIG_FILE} (its schema is schemas/v1/helpwright-yaml.json).`,
  );
  ```
- Several problems found together go into `HelpwrightError.of([...items], exitCode)`; the first is the error, the rest go in `more`.
- Exit codes are fixed by `ExitCode` in `packages/cli/src/output.ts`: 0 ok, 1 error, 2 stale (docs to update), 3 validation failed, 4 preflight failed. Use these names, never bare numbers.
- Commands that check something but still have data to show return `CommandResult.errors` and `exitCode` instead of throwing (`packages/cli/src/commands.ts`).

**Plain `Error` is for bugs and impossible states:**
- `throw new Error('skill folder not found')`, `throw new Error('no packages')` (`packages/cli/src/skill-command.ts`, `packages/cli/src/dart/preflight.ts`). A user should not normally see these; they are not wrapped.

**Parsing external input:**
- Zod `safeParse` for every config or contract file; a failure becomes a `HelpwrightError` naming the path (`config.ts`). Broken YAML is caught separately and reported with its first line.
- Missing optional files return `null` (`if (!existsSync(file)) return null;`) rather than throwing.

**Subprocesses:**
- `processRunner` (`packages/cli/src/exec.ts`) resolves with an exit code and rejects only on spawn errors. A signal-ended process maps to 128.
- Never use a shell, except Windows batch files, which go through `cmd.exe` with arguments checked by `spawnCommand`.

## Logging

**Framework:** a small in-house logger (`packages/cli/src/log.ts`), not a library.

**Patterns:**
- Stdout is reserved for the result. In `--json` mode it carries only one envelope: `{ ok, command, data, errors, warnings }`.
- Progress and tool output go to `ctx.stderr` (`TextSink`); debug logs appear with `--verbose` or `HELPWRIGHT_DEBUG=1`.
- Use `ctx.log` for debug output, not `console.log`. The source has no direct `console.*` calls.

## Comments

**When to Comment:**
- Module header: what the file is for, and any decision it encodes (`packages/cli/src/kb-commands.ts` explains which command does what).
- Non-obvious rules point at the design doc: "Same code, same output, byte for byte." Comments say why, not what.
- Test files open with a sentence stating the contract under test (`packages/cli/test/validate.test.ts`).

**JSDoc/TSDoc:**
- `/** */` blocks on exported functions, interfaces and their fields when the meaning is not in the name (e.g. `CommandContext.args`, `ErrorItem`). Plain sentences, no `@param` tags.
- Keep comments short. Names and types carry most of the meaning.

## Function Design

**Size:** Small pure helpers at the top of a module, a command's `run` function calling them. Long engine stages are split into files by stage (`engine/extract.ts`, `engine/values.ts`, `engine/conditions.ts`, `engine/linker.ts`).

**Parameters:**
- Positional for one or two required values; an options object or a `Partial`-style interface for more. `HelpwrightError` takes `(code, message, fix, exitCode?, more?)`.
- Commands receive one `CommandContext` (`args`, `options`, `log`, `cwd`, `env`, `stderr`, `ask?`).
- Dependencies that touch the outside world are injected, so tests replace them: `Runner` for processes, `ask` for the terminal, `Io` for stdin/stdout in `main.ts`.

**Return Values:**
- Commands return a `CommandResult` (`data`, `text`, `warnings?`, `errors?`, `exitCode?`) and never print.
- Functions that can be absent return `null` or `undefined` explicitly; no sentinel strings.
- Async only where I/O or the Dart helper is involved; the engine is synchronous.

## Module Design

**Exports:**
- Named exports only. No default exports in source (the one default import is the `package.json` attribute import).
- Each module exports the few functions other modules need; internal helpers stay unexported.

**Barrel Files:**
- `packages/core/src/schemas/index.ts` re-exports the contracts; `packages/core/src/index.ts` exposes `TOOL_NAME` and the public surface. Elsewhere, modules import from the file that defines the symbol.

**Contracts:**
- Persisted and cross-language formats are Zod schemas in `packages/core/src/schemas/`, strict (unknown keys rejected), with `schema_version` on each document (`SCHEMA_VERSION` in `common.ts`). Changing one means `pnpm schemas` and a note in the decision record.
- Additive changes keep the version; breaking changes bump it.

**Determinism:**
- Anything that writes output sorts its keys and lists, uses canonical JSON for hashes (`packages/cli/src/artifacts/hash.ts`), and never reads the clock or the environment into an artifact. Tests check byte-identical reruns.

## Adding new engine rules

These are conventions the project states in `CONTRIBUTING.md` and `CLAUDE.md`, and the code follows them:
- A rule comes with a small fixture folder under `fixtures/` that shows only that pattern, plus its golden output.
- A widget or package is a profile row in `profiles/` before it is code in `packages/cli/src/engine/`. A new branch in the engine for one named widget is not accepted.
- No rule is keyed to a project's own names.
