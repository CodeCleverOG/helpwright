---
last_mapped_at: 2026-12-11
---
<!-- refreshed: 2026-12-11 -->

# Testing Patterns

**Analysis Date:** 2026-12-11

## Test Framework

**Runner:**
- Vitest 5.1.0 (`devDependencies` in `package.json`).
- Config: `vitest.config.ts` at the repository root.
  - `include`: `packages/*/test/**/*.test.ts` and `scripts/**/*.test.ts`.
  - `setupFiles`: `packages/cli/test/setup.ts`, which removes temporary folders after each test file (`afterAll(removeTempDirs)`).
- Dart helper tests use `package:test` (`analyzers/dart/test/*_test.dart`), configured by `analyzers/dart/pubspec.yaml`.

**Assertion Library:**
- Vitest's built-in `expect` (`toBe`, `toEqual`, `toMatch`, `toThrow`). `it` is the block name used everywhere; `describe` groups them.

**Run Commands:**

```bash
pnpm test                 # Unit tests (seconds): vitest run
pnpm test:update          # Rewrite golden files from current output (HELPWRIGHT_UPDATE_GOLDEN=1)
pnpm test:dart            # Dart helper: pub get, format check, analyze, dart test
pnpm test:fixtures        # Builds the helper, runs fixture checks and the Flutter-backed suites (needs Flutter)
pnpm check                # Lint, typecheck, unit tests; fixture and Dart tests only when their inputs changed
pnpm check:full           # Everything, plus the binary build
node scripts/check.ts     # Same as pnpm check, with --full as an option
```

Single test file or pattern:

```bash
pnpm exec vitest run packages/cli/test/validate.test.ts
pnpm exec vitest run -t "rejects a repeated citation"
```

Watch mode: `pnpm exec vitest` (vitest's default watch mode when no `run`).

Coverage: no coverage command or threshold is configured.

## Test File Organization

**Location:**
- Separate from source. Unit tests live in `packages/cli/test/` and `packages/core/test/`; the source they cover lives in `packages/cli/src/` and `packages/core/src/`.
- Fixture apps live in `fixtures/<pattern>/` (32 folders, each a small Flutter project with `pubspec.yaml` and `lib/`).
- Golden files sit next to each fixture: `fixtures/<pattern>/expected/artifacts.json` and `fixtures/<pattern>/expected/ncm.json` (helper output, generated).
- Dart tests live in `analyzers/dart/test/`.

**Naming:**
- `<subject>.test.ts`, one per source area: `approve.test.ts`, `diff.test.ts`, `linker.test.ts`, `values.test.ts`, `symbols.test.ts`.
- Suites that run every fixture end to end are named by what they check: `fixtures.test.ts` (golden files are valid), `engine-fixtures.test.ts`, `helper-fixtures.test.ts`, `resources-fixtures.test.ts`, `profile-modules-flutter.test.ts`, `fixtures-flutter.test.ts`.
- Shared helpers have no `.test` suffix (see CONVENTIONS.md).

**Structure:**

```
packages/cli/test/
├── setup.ts                 # vitest setupFiles: removes temp folders
├── fake-project.ts          # tempDir, fakeSdk, write: small projects in temp folders
├── harness.ts               # runHelpwright, expectGolden, goldenView
├── kb-fixture.ts            # example artifacts, goodFiles, writeProject, runIn
├── engine-fixture.ts        # helpers for engine tests on fixture output
├── profile-fixture.ts       # helpers for profile tests
├── approve.test.ts          # one file per source area
└── ...
packages/core/test/
├── schemas.test.ts          # contracts: examples validate, JSON Schema is current
└── sqlite.test.ts           # node:sqlite with FTS5
```

**Counts (at the time of analysis):**
- About 580 `it(...)` blocks in `packages/cli/test/`, in 37 files.
- 2 test files in `packages/core/test/`.
- 32 fixture apps under `fixtures/`.
- 5 Dart `_test.dart` files under `analyzers/dart/test/`, plus `temp_project.dart` (shared helper) and `glob_cases.json` (shared cases).

## Test Structure

**Suite Organization:**

```typescript
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { tempDir } from './fake-project.ts';
import { FAQ, TASK, goodFiles, runIn, writeProject } from './kb-fixture.ts';

describe('helpwright approve', () => {
  let dir: string;
  beforeEach(() => {
    dir = tempDir();
    writeProject(dir, goodFiles());
  });
  afterEach(() => {
    rmSync(dir, { recursive: true });
  });

  it('records the approval and writes the lock', async () => {
    const r = await approve(FAQ_ID);
    expect(r.code).toBe(ExitCode.ok);
  });
});
```

(Adapted from `packages/cli/test/approve.test.ts`.)

**Patterns:**
- A file-level comment states the contract under test before any code.
- `describe` names the command or module (`'helpwright approve'`); `it` names one behaviour in plain English, ending with the expected result ("records the approval and writes the lock", "rejects a repeated citation").
- Setup in `beforeEach`, cleanup in `afterEach` (`rmSync(dir, { recursive: true })`) or once per file through `setup.ts`.
- Module-level constants for ids and paths (`const LOCK = '.helpwright/content.lock';`).
- Small local helpers wrap the common call: `const approve = (...args) => runIn(dir, ['approve', ...args], yes);`.

**Assertions on the CLI envelope:**
- Commands are tested through `runIn` / `run` with `--json`; assert on the envelope and the exit code, not on stdout text.
  ```typescript
  const e = await json('validate');
  expect(codes(e)).toEqual(['unknown_fact']);
  expect(e.code).toBe(ExitCode.validationFailed);
  ```
- Helper `codes(e)` maps errors to their codes so tests check codes, not messages.

**Golden tests:**
- `expectGolden(actual, file)` in `packages/cli/test/harness.ts` compares a value to a golden JSON file and prints a readable diff.
- With `HELPWRIGHT_UPDATE_GOLDEN=1` (`pnpm test:update`) the golden is rewritten; the intended change is then reviewed in the git diff.
- `goldenView(artifacts)` picks the part of an artifacts file that goldens pin down.

**Fixture-driven tests:**
- `packages/cli/test/fixtures.test.ts` checks every golden for: schema validity, integrity, sorting, and that every `file:line` points at code that matches.
- `engine-fixtures.test.ts` runs the engine on each fixture's NCM and compares to its golden artifacts.
- `fixtures-flutter.test.ts` copies each fixture, runs `helpwright init`, `prepare`, `scan` on it with real Flutter, and compares to the golden. It runs only with `HELPWRIGHT_FLUTTER_TESTS=1`.
- `helper-fixtures.test.ts` checks `expected/ncm.json` against the built Dart helper (also Flutter-gated).

**Determinism:**
- Anything that writes output has a determinism test: scan twice, compare bytes. The full determinism rescan runs on one fixture per kind of preparation (`no_l10n`, `l10n_gen`, `nav_auto_route`) in the Flutter suite.

## Mocking

**Framework:** None. The suite uses no `vi.mock`, `vi.fn` or `vi.spyOn`; the project's approach is real files in temporary folders and injected parameters instead.

**Patterns:**
- Build a small real project in a temp folder: `tempDir()`, `write(file, text)`, `fakeSdk(root)` (`packages/cli/test/fake-project.ts`). The fake SDK writes a `bin/flutter` shell stub and `bin/cache/flutter.version.json`, enough for version detection.
- Inject the outside world through parameters, not module mocks. Examples:
  - `Runner` in `packages/cli/src/exec.ts` is a function type; tests pass a fake that records calls.
  - `ask` in `CommandContext` is optional; tests pass `() => Promise.resolve('yes')` to answer the terminal prompt.
  - `fakeFingerprint(file, content)` in `packages/cli/test/kb-fixture.ts` replaces the Dart helper's token fingerprints with a small line-based stand-in, so change detection is tested without Flutter.

**What to Mock:**
- Processes, the terminal prompt (`ask`), and the Dart helper's fingerprints for tests that don't need real Dart (these are passed in as parameters or helper functions, not module mocks).
- The clock and random values, if a test needs them; the engine has none.

**What NOT to Mock:**
- The filesystem: use `tempDir()` and real files.
- The CLI itself: tests call `run(argv, io)` from `packages/cli/src/main.ts` or spawn `packages/cli/src/bin.ts` through `runHelpwright`.
- Zod contracts: validate real example documents (`schemas/v1/examples/`).
- The engine: run it on a fixture, don't stub its output.

## Fixtures and Factories

**Test Data:**
- `example(change?)` in `packages/cli/test/kb-fixture.ts` builds a valid artifacts object from `schemas/v1/examples/artifacts.json`, applying an optional change function. Break one thing per test:
  ```typescript
  rescan((a) => { a.nodes.push(...); });
  ```
- `goodFiles()` returns the file map for a small KB and FAQs that pass `helpwright validate` (`packages/cli/test/kb-fixture.ts`). Tests copy it and change one file: `{ ...goodFiles(), [RECEIPT]: receipt }`.
- `writeProject(dir, files, artifacts?)` writes that map into a temp project.
- `runIn(dir, args, ask?)` runs the CLI in that folder.
- Inline fixture text is common for small markdown or YAML documents (a `const receipt = \`---\n...\`` template string at the top of a test file).

**Location:**
- Shared factories: `packages/cli/test/kb-fixture.ts`, `packages/cli/test/fake-project.ts`, `packages/cli/test/harness.ts`.
- Schema examples: `schemas/v1/examples/` (validated by `packages/core/test/schemas.test.ts`).
- Pattern fixtures: `fixtures/<pattern>/`, documented in `fixtures/README.md`, which also states the ID, source and effect conventions the engine follows.

**Fixture apps (what they are):**
- One folder per pattern, each a minimal Flutter project: `nav_go_router`, `nav_auto_route`, `l10n_gen`, `l10n_slang`, `state_riverpod`, `maps`, `tabs_pickers`, `custom_components`, `linker`, and others. Edge cases are listed per fixture in `fixtures/README.md`.
- Rule: a new engine or profile rule needs a fixture that isolates its pattern, and its golden output. Corpus apps measure results; they never define a rule.

## Coverage

**Requirements:** None enforced. No coverage tool is configured in `vitest.config.ts` or `package.json`.

**Substitute measures:**
- Golden artifacts on every fixture (exact output).

**View Coverage:** not available as a script. To add it, use vitest's `--coverage` with a provider installed.

## Test Types

**Unit Tests:**
- Most of the suite (`packages/cli/test/*.test.ts`, `packages/core/test/*.test.ts`).
- Scope: one function or one command, with real temp files, and the CLI's `--json` envelope as the observable result.
- Typical cases: the happy path, each error code, broken input (missing files, invalid YAML, a wrong schema version), and edge cases (empty projects, repeated names, non-English text, cycles, very large inputs where relevant).

**Integration Tests:**
- Command-level tests run the real CLI in a temp project (`runIn`, `runHelpwright`, `run`).
- Fixture tests run the whole pipeline on a fixture: `init` → `prepare` → `scan` → golden compare. The unit-test version (`fixtures.test.ts`) does not need Flutter; the Flutter version does.
- Binary and install checks: `release.test.ts`, `bin.test.ts`, `uninstall.test.ts`, `skill.test.ts` (the skill folder and the installer; the install scripts' contents).

**Dart helper tests:**
- `analyzers/dart/test/`: `api_test.dart` (Code Query methods), `ncm_test.dart` (AST to NCM), `protocol_test.dart` (JSON-RPC framing), `fingerprints_test.dart` (token fingerprints), `helpwright_dart_helper_test.dart` (the server end to end).
- `temp_project.dart` builds small Dart projects for those tests; `glob_cases.json` holds shared pattern cases.

**E2E Tests:**
- Not used as a separate framework. The fixture tests (`pnpm test:fixtures`) are the closest: they run the real helper on real Flutter projects.

**Check gating (`scripts/check.ts`):**
- `pnpm check` always runs lint, typecheck and the unit tests.
- Fixture and Dart tests run only when their inputs changed since they last passed. The pass is stamped with a hash of those inputs in `node_modules/.cache/helpwright-check/`.
- `scripts/check-fixtures.sh` skips each fixture unchanged since it last passed; `HELPWRIGHT_FIXTURES_FORCE=1` rechecks all.

## Common Patterns

**Async Testing:**

```typescript
async function json(...argv: string[]) {
  const r = await runIn(dir, [...argv, '--json'], yes);
  return { code: r.code, ...(JSON.parse(r.stdout) as Envelope) };
}

it('stops with exit 3 on a broken citation', async () => {
  const e = await json('validate');
  expect(e.code).toBe(ExitCode.validationFailed);
});
```

- Tests are `async` when they call the CLI; the Flutter-backed suites use `runHelpwrightAsync` so fixtures scan in parallel.

**Error Testing:**

```typescript
const e = await json('export');
expect(e.errors.map((x) => x.code)).toContain('approval_pending');
```

- Assert the error code (stable), not the message text. Every error must also carry a `fix` line; add that to the assertion when the fix text matters.
- Engine and helper errors are checked by code and by the `file:line` they point at.

**Golden file pattern:**

```typescript
expectGolden(goldenView(artifacts), 'fixtures/nav_go_router/expected/artifacts.json');
```

Change a golden only through `pnpm test:update`, then review the diff.

**Edge cases to cover for every new feature (from CONTRIBUTING.md and CLAUDE.md):**
- Empty or broken projects, missing files, unresolvable code.
- Non-English strings.
- Cycles in the call graph.
- Very large files (performance-sensitive code has a test).
- A determinism test whenever the output is written to disk.

**Running the suite on a new machine:** `pnpm test` needs only Node and pnpm. `pnpm test:fixtures` needs Flutter; without it the Flutter-gated tests are skipped (`HELPWRIGHT_FLUTTER_TESTS` not set to `1`).

---

*Testing analysis: 2026-12-11*
