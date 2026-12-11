---
last_mapped_at: 2026-12-11
---
# Codebase Concerns

**Analysis Date:** 2026-12-11

Findings from reading the tracked code, scripts and workflows. Each item names the file and line it comes from. Severity is a judgement on impact for users and contributors, not a measured rate.

## Tech Debt

**Engine is one very large file:**
- Issue: The extraction engine is a single class-based module of about 6,950 lines. Tree walking, effect tracing, state links, routers, value domains and fallbacks all live in it.
- Files: `packages/cli/src/engine/extract.ts` (budget at line 631, loop cap at line 309)
- Impact: Hard to review and to change safely. A change in one pass can alter facts in unrelated fixtures. The fixture suite catches this, but reviewing a diff is slow.
- Fix approach: Split by pass (tree walk, effects, state, routers, value domains) behind the existing internal interfaces. Keep each fixture golden unchanged during the split so the split is behaviour-neutral.

**Bare `catch {}` blocks hide the cause of failures:**
- Issue: About 20 `catch` blocks discard the error and return `null`, `[]` or `continue`.
- Files: `packages/cli/src/kb/git.ts` (line 13, `git()` returns `null` for every failure), `packages/cli/src/kb/diff.ts` (lines 199, 220, 283), `packages/cli/src/kb/export.ts` (lines 101, 116), `packages/cli/src/kb/documents.ts` (line 150), `packages/cli/src/dart/helper.ts` (lines 124, 179), `packages/cli/src/dart/preflight.ts` (line 106), `packages/cli/src/project-commands.ts` (line 270), `packages/cli/src/dart/generated.ts` (lines 58, 78), `packages/cli/src/dart/analysis.ts` (line 31)
- Impact: A missing `git` binary, a corrupt lock or an unreadable file can look the same as a legitimate "no baseline" or "nothing changed" result. Change detection is the most affected, because `git()` returns `null` both when git is absent and when a commit is unknown.
- Fix approach: Keep the fallback, but record the reason (for example as a warning with a `code`) so the command output says why a fallback was taken.

**`uncommitted()` treats a git failure as a clean tree:**
- Issue: `uncommitted()` returns `[]` when `git status` fails.
- Files: `packages/cli/src/kb/git.ts` (lines 43-47), caller `packages/cli/src/kb/baseline.ts` (line 178)
- Impact: The `uncommitted_code` warning is skipped silently. The baseline commit is also `null` in that case, so the saved lock has no commit. Low impact today, but the same pattern would be wrong in any new caller.
- Fix approach: Return `null` on failure (as `changedSince()` does) and have callers choose the warning.

**Legacy folder migration deletes a directory by name:**
- Issue: After a successful scan, the old artifacts folder is removed with `rmSync(..., { recursive: true, force: true })`.
- Files: `packages/cli/src/project-commands.ts` (lines 477-478), `packages/cli/src/config.ts` (line 16, `OLD_ARTIFACTS_DIR = .helpwright/model`)
- Impact: Any folder named `.helpwright/model/` is deleted without checking that it holds Helpwright artifacts. The warning `old_artifacts_removed` is returned, but the deletion is not reversible from the tool.
- Fix approach: Delete only when the folder holds a `manifest.json` that Helpwright wrote, or retire the migration after one release.

**Tests that depend on Flutter are skipped by default:**
- Issue: Four test files and the profile-module suites run only with `HELPWRIGHT_FLUTTER_TESTS=1`. The rest use `describe.skipIf`, so a run without Flutter reports them as skipped, not passed.
- Files: `packages/cli/test/engine-fixtures.test.ts` (line 24), `packages/cli/test/fixtures-flutter.test.ts` (line 40), `packages/cli/test/helper-fixtures.test.ts` (line 23), `packages/cli/test/profile-modules-flutter.test.ts` (line 18; `describe.skipIf` blocks at lines 64-251)
- Impact: Contributors without Flutter can pass `pnpm test` while the golden artifacts for the fixture apps are unverified.
- Fix approach: Print the skipped count at the end of `pnpm test`, and state in `CONTRIBUTING.md` which command covers the fixtures.

**Lint and format do not cover the Dart helper or the website:**
- Issue: `eslint.config.js` ignores `analyzers/` (the Dart helper), and `website/`. The helper has its own `analysis_options.yaml` (`strict-casts`, `strict-inference`), but no workflow runs it.
- Files: `eslint.config.js` (ignores list), `analyzers/dart/analysis_options.yaml`, `scripts/check.ts` (the `dart` step at line ~70)
- Impact: Dart code is checked only when a contributor runs `pnpm check` locally with the Dart SDK installed.
- Fix approach: Run `dart analyze` and `dart test` as part of `pnpm check:full` documentation, or add the step to a workflow.

**Stale ignore entries:**
- Issue: `eslint.config.js` and `.prettierignore` ignore `placeholder-packages/`, which is not in this repository.
- Files: `eslint.config.js`, `.prettierignore`
- Impact: Noise only.
- Fix approach: Remove the entries.

**One lint suppression:**
- Files: `packages/cli/src/resources/json.ts` (one `eslint-disable` comment)
- Impact: Low. Check that the suppressed rule is still needed.

## Known Bugs and Crash Risks

**File writes are not atomic (artifacts):**
- Symptoms: A crash or interrupt during `helpwright scan` can leave some artifact files new and others old, with a manifest that does not match them.
- Files: `packages/cli/src/artifacts/files.ts` (`writeFiles`, starting at line 175; the write loop at lines 183-189)
- Trigger: Process killed, disk full or a permission error part-way through the write loop.
- Workaround: Run `helpwright scan` again. Artifacts are deterministic, so a rerun rewrites every file that differs.

**Approval writes FAQs before the lock:**
- Symptoms: If the process stops between the two writes, the FAQ files hold the new approved text but `content.lock` still has the old hashes. The FAQs then show as changed or waiting for approval, although the user approved them.
- Files: `packages/cli/src/kb-commands.ts` (lines 235-236), `packages/cli/src/kb/fix.ts` (lines 135, 144, the same pattern for `--fix`)
- Trigger: Interrupt between line 235 and line 236.
- Workaround: Run `helpwright approve` again for the affected ids.
- Fix approach: Write each file to a temporary name and rename, and write the lock last, after every FAQ has been renamed into place.

**Export and approval read the lock without a file lock:**
- Issue: Two concurrent `helpwright` commands in the same app (for example a scan and an approve started from two agents) both read and write `.helpwright/` without coordination.
- Files: `packages/cli/src/artifacts/files.ts`, `packages/cli/src/kb-commands.ts`
- Impact: Low likelihood in normal use, but the result is a mixed state that is hard to see.
- Fix approach: Refuse to run while a lock file exists, or detect a concurrent write by comparing the lock's hash before writing.

## Security Considerations

**Release binaries are not code-signed or attested:**
- Risk: A downloaded `helpwright` or `helpwright_dart_helper` is not signed by a known developer identity. On macOS, Gatekeeper may block a file that was downloaded by a browser. Nothing in the workflow lets a user verify who built the file.
- Files: `.github/workflows/release.yml` (no signing or attestation step; the Pack step at line 70, the publish step at line 118)
- Current mitigation: `SHA256SUMS` is generated in the release job and the install scripts check each archive against it.
- Recommendations: Sign and notarize the macOS builds, sign the Windows build, and publish build attestations so a user can check the origin.

**Checksums come from the same origin as the binaries:**
- Risk: `install.sh` and `install.ps1` download `SHA256SUMS` from the same release as the archive. A compromised release would publish a matching checksum, so the check proves integrity against the release, not who built it.
- Files: `install.sh` (lines 177-181), `install.ps1` (checksum comparison near line 131)
- Current mitigation: The check fails before anything is installed when the archive does not match the list.
- Recommendations: Add a signature over `SHA256SUMS` once signing exists (see above).

**Workflow actions are pinned to tags, not commit SHAs:**
- Risk: A moved or compromised tag changes the code the release and Pages workflows run.
- Files: `.github/workflows/release.yml` (lines 38-103: `actions/checkout@v4`, `actions/setup-node@v4`, `dart-lang/setup-dart@v1`, `actions/upload-artifact@v4`, `actions/download-artifact@v4`), `.github/workflows/pages.yml` (lines 25-38: `actions/checkout@v7`, `withastro/action@v6`, `actions/deploy-pages@v5`)
- Recommendations: Pin each action to a full commit SHA, and keep `permissions:` at the least needed (the release job already uses `contents: write` only in its own job).

**Windows command lines are built as strings:**
- Risk: Batch files on Windows are started through `cmd.exe` with `shell: true`. The quoting rule rejects `"%^&|<>` in arguments, which is correct for arguments, but the program path is wrapped in quotes without escaping an embedded quote.
- Files: `packages/cli/src/exec.ts` (`spawnCommand`, lines 20-30; `shell: true` at line 29)
- Current mitigation: Arguments come from Helpwright's own calls (Flutter's tool paths and fixed flags), not from app content. Unit tests in `packages/cli/test/exec.test.ts` cover the quoting.
- Recommendations: Reject a program path that contains `"` the same way arguments with `"` are rejected.

**Uninstall builds a `cmd.exe` string from install paths:**
- Risk: `uninstall` runs `ping ... & del /f /q "<binary>" & rmdir "<dir>"` through `cmd.exe`. A path containing `&` or `"` changes what runs.
- Files: `packages/cli/src/uninstall-command.ts` (lines 99-104)
- Current mitigation: The path is the folder the user installed Helpwright into, so the exposure is local and small.
- Recommendations: Delete the files from a script with arguments passed as an array, or reject paths with those characters before building the string.

**Skill install deletes the whole skill folder first:**
- Risk: `writeSkill` removes the destination folder (`.claude/skills/helpwright`, `.cursor/...`, `.agents/skills/helpwright`) before writing the new files, so any edit a user made inside that folder is lost without a prompt.
- Files: `packages/cli/src/skill-command.ts` (`writeSkill`, lines 91-97)
- Current mitigation: The folder is Helpwright's own, and the comment says that is intended.
- Recommendations: Document it in the install output, or keep a copy of files that differ.

**The Dart helper receives the app path from the CLI:**
- Risk: The helper reads `pubspec.yaml`, `lib/` and the SDK version file under the path it is given (`analyzers/dart/lib/src/session.dart` lines 47-76, 127). It normalizes the path but does not confine it to the app.
- Files: `analyzers/dart/lib/src/session.dart`, `packages/cli/src/dart/helper.ts` (line 99: the helper gets the whole environment, `env: opts.env`)
- Current mitigation: The helper talks only over stdio to the CLI that started it, and does not listen on a network port.
- Recommendations: Low priority. Keep stdio-only communication and do not add a network mode without a review.

**Output escaping is handled for DOCX:**
- Files: `packages/cli/src/kb/docx.ts` (`xml()` at lines 45-49) removes control characters and escapes `& < >`. No action needed; the test suite should keep covering it.

## Performance Bottlenecks

**Dependency-following budget can cut coverage silently:**
- Problem: Following calls into dependency code stops after a fixed budget.
- Files: `packages/cli/src/engine/extract.ts` (line 631, `this.budget = input.budget ?? 5000`; the spend checks around lines 4843-5292)
- Cause: The budget bounds work per screen. A large app can run out, and the cut-off is recorded as a gap rather than an error.
- Improvement path: Report the budget used per run in `helpwright status`, so users see when a result was limited.

**Loops over lists are capped at 30 items:**
- Problem: A loop over a constant list of more than 30 items gives one element, not one per item.
- Files: `packages/cli/src/engine/extract.ts` (`MAX_LOOP_ITEMS = 30`, line 309)
- Cause: Keeps the artifacts small and bounded.
- Improvement path: Make the cap a profile or `helpwright.yaml` setting, with the default unchanged.

**Change detection runs one `git show` per commit:**
- Problem: `snapshotOf()` walks every commit that touched the lock since the baseline and calls `git show` for each one.
- Files: `packages/cli/src/kb/diff.ts` (lines 192-205), `packages/cli/src/kb/git.ts` (`commitsChanging` lines 95-99, `showAt` lines 101-103)
- Cause: One subprocess per commit. A repository with thousands of commits since the last approval will be slow.
- Improvement path: Read the lock versions with one `git log -p` for the lock file, or with `git cat-file --batch`.

**Git output is buffered whole:**
- Problem: `git()` allows up to 256 MB of output per call and returns it as one string.
- Files: `packages/cli/src/kb/git.ts` (line 12, `maxBuffer: 256 * 1024 * 1024`)
- Cause: Simple to call, but large `git diff` output is held in memory.
- Improvement path: Stream the output, or limit the query to the app folder (the `--relative` and `--` path arguments already do this for `diff`).

**Synchronous file access in the scan:**
- Problem: The CLI reads and writes with `readFileSync`, `readdirSync` and `writeFileSync` throughout, including the whole artifact set on every scan.
- Files: `packages/cli/src/artifacts/files.ts` (`readArtifacts`, line 112), `packages/cli/src/dart/preflight.ts`, `packages/cli/src/dart/generated.ts`
- Cause: Simple and deterministic. Fine for a single app; a monorepo with many apps reads the whole tree per command.
- Improvement path: Measure on the largest app before changing. The determinism tests make a later change safe to check.

## Fragile Areas

**Artifact ids are a contract:**
- Files: `packages/cli/src/artifacts/ids.ts`, `packages/cli/src/artifacts/hash.ts`, `packages/cli/src/engine/symbols.ts`
- Why fragile: Ids are built from names, content and expressions (for example opaque condition ids are built from a hash of the expression). Changing a rule renames every fact that uses it, which marks every KB section and FAQ that cites it as stale.
- Safe modification: Add a fixture for the new rule, run `pnpm test:update` only for the golden files that change, and state the id change in `CHANGELOG.md`. The collision check in `packages/cli/src/engine/extract.ts` (around line 4381) must still report none.
- Test coverage: Fixture goldens cover the ids in each of the 32 fixtures. The collision check is in `packages/cli/src/engine/extract.ts` (around line 4381).

**Approval hashes:**
- Files: `packages/cli/src/kb/approval.ts`, `packages/cli/src/artifacts/hash.ts`, `packages/cli/src/kb/texts.ts`
- Why fragile: `content.lock` stores hashes of facts, code and FAQ text. Changing the canonical JSON or the hash input invalidates every approval in every user's app.
- Safe modification: Bump `SCHEMA_VERSION` and handle the older hash in `diff` and `approve` before changing the hash. The schema versions live in `packages/core/src/schemas/common.ts`.
- Test coverage: `packages/cli/test/approve.test.ts` and `packages/cli/test/diff.test.ts`.

**Fingerprints depend on token normalization:**
- Files: `analyzers/dart/lib/src/fingerprints.dart`, `analyzers/dart/lib/src/normalizer.dart`
- Why fragile: A change in what counts as a token (comments, trailing commas, layout) changes every function fingerprint, and each unchanged function would show as changed in `helpwright diff`.
- Safe modification: Compare fingerprints on a real app's commit history before release. `CONTRIBUTING.md` does not describe a procedure for this, so one should be added.

**Version numbers in five places:**
- Files: `packages/cli/package.json` (source), `packages/core/package.json`, `analyzers/dart/pubspec.yaml` (`version: 0.1.0`), `skills/helpwright/SKILL.md`, `CHANGELOG.md`
- Why fragile: They must match. `packages/cli/test/release.test.ts` checks the consistency, and the release workflow checks the tag against `packages/cli/package.json` and `CHANGELOG.md` (`.github/workflows/release.yml`, the version step).
- Safe modification: Change the version only with `CHANGELOG.md` in the same commit, and run the release test.

**Protocol between the CLI and the helper:**
- Files: `packages/core/src/schemas/protocol.ts` (`PROTOCOL_VERSION`), `packages/cli/src/dart/helper.ts`, `analyzers/dart/lib/src/server.dart`, `analyzers/dart/lib/src/api.dart`
- Why fragile: Both sides are maintained in this repo, and the helper is compiled for a fixed Dart SDK (`.github/workflows/release.yml` installs SDK `3.11.5`). A method added on one side without the other fails at runtime with a protocol error.
- Safe modification: Change `schemas/v1/code-query-*.json` with `pnpm schemas`, and run the Dart protocol tests (`analyzers/dart/test/protocol_test.dart`).

**Skill text is the agent's contract:**
- Files: `skills/helpwright/SKILL.md`, `skills/helpwright/reference/*.md`
- Why fragile: The agent follows these files, so a wording change changes the agent's behaviour, and no test measures the result. Tests check the format and the installer only (`packages/cli/test/skill.test.ts`).
- Safe modification: Test the change in an agent on a fixture app before merging, and record the result in the pull request.

## Scaling Limits

**Single process, single app per scan:**
- Current capacity: One scan at a time, one helper process per scan (`packages/cli/src/dart/helper.ts`).
- Limit: Large monorepos are handled by scanning each app in turn. Memory use grows with the artifact set, which is held whole in `readArtifacts`.
- Scaling path: Scan apps in parallel, each with its own helper, and write per-app artifact folders (the layout already supports several apps).

**Flutter only:**
- Current capacity: The engine and profiles cover Flutter and its packages (`profiles/flutter/`, 22 files).
- Limit: `README.md` and `CHANGELOG.md` say other stacks are planned (React Native, Kotlin, Swift, React and Next.js). The engine code is structured around Dart's analyzer.
- Scaling path: Each stack needs its own analyzer that answers the same Code Query API (`schemas/v1/code-query-*.json`).

## Dependencies at Risk

**Exact-pinned runtime and build dependencies:**
- Package: `zod` 4.6.7 (`packages/cli/package.json`, `packages/core/package.json`); `typescript` 6.0.3 and `vitest` 5.1.0 (root `package.json`); `yaml` 2.9.1.
- Risk: Exact pins avoid silent upgrades, but each upgrade has to be made by hand. `zod` defines the schemas that generate `schemas/v1/`.
- Impact: Schema export changes would show up as a diff in `schemas/v1/`.
- Migration plan: Upgrade with `pnpm schemas` and the full `pnpm check:full`.

**Node version:**
- Package: Node 26 (`.node-version`). The standalone binary is built with Node SEA (`scripts/build.ts`).
- Risk: The SEA build depends on the Node release. A Node change can break the binary build without changing Helpwright's code.
- Impact: `pnpm check:full` and the release workflow (`node-version-file: .node-version`).
- Migration plan: Change `.node-version` in one commit with a passing `pnpm check:full`.

**Dart SDK coupling for the helper:**
- Package: `analyzers/dart/pubspec.yaml` (`sdk: ^3.11.0`), with the release build on Dart `3.11.5` (`.github/workflows/release.yml`).
- Risk: The helper analyzes each app with the app's own SDK, so analyzer API changes between SDK versions can break it for some apps. The repository's Flutter tests run only with `HELPWRIGHT_FLUTTER_TESTS=1` on one installed SDK.
- Impact: Apps on other SDK versions may fail in the helper with an error that names no version.
- Migration plan: Add a note to `CONTRIBUTING.md` naming the tested SDK, and test one older and one newer SDK before each release.

## Missing Critical Features

**No automated tests on pull requests:**
- Problem: `.github/workflows/` contains `release.yml` (builds on a version tag, runs no tests) and `pages.yml` (builds the website). No workflow runs `pnpm check` or the Dart tests on a push or pull request.
- Blocks: A contribution is verified only when the contributor runs `pnpm check:full` locally, and the Flutter fixture tests need Flutter installed.
- Priority: High for contributors. A workflow that runs `pnpm check` on pull requests would close the gap without touching the release.

**No Windows test run:**
- Problem: `release.yml` builds on `windows-2022` but runs no tests there. `packages/cli/test/exec.test.ts` and `uninstall.test.ts` run on the contributor's platform only.
- Blocks: The Windows quoting and uninstall paths (`packages/cli/src/exec.ts`, `packages/cli/src/uninstall-command.ts`) are verified by reading, not by running on Windows.
- Priority: Medium.

## Test Coverage Gaps

**Fixture apps need Flutter:**
- What's not tested: The golden artifacts for the 32 fixture apps are checked only when `HELPWRIGHT_FLUTTER_TESTS=1` is set, and the fixture apps must resolve, generate code and analyze clean first (`scripts/check-fixtures.sh`).
- Files: `packages/cli/test/fixtures-flutter.test.ts`, `packages/cli/test/engine-fixtures.test.ts`, `scripts/check-fixtures.sh`
- Risk: An engine change can alter a golden artifact without any test failing on a machine without Flutter.
- Priority: High before a release, medium otherwise.

**Dart helper has its own test suite outside the TypeScript checks:**
- What's not tested: `pnpm test:dart` runs `analyzers/dart/test/*.dart`. `pnpm check` runs it only when the helper's inputs changed (`scripts/check.ts`), and only if the Dart SDK is present.
- Files: `analyzers/dart/test/api_test.dart` (2,063 lines), `analyzers/dart/test/fingerprints_test.dart`, `analyzers/dart/test/protocol_test.dart`
- Risk: A helper change that breaks a method is found only when the TypeScript side or a fixture fails.
- Priority: Medium.

**Dependency-following paths have few cases:**
- What's not tested: Calls through a package with no profile, a call that reaches the budget limit, and generic callbacks passed through several components. `fixtures/README.md` lists the fixtures for these shapes (`package_widgets`, `custom_components`, `linker`), but each covers one shape.
- Files: `fixtures/package_widgets/`, `fixtures/custom_components/`, `fixtures/linker/`, `packages/cli/src/engine/linker.ts`
- Risk: A new shape can fail silently as a missing effect instead of a gap.
- Priority: Medium.

**Crash and partial-write paths are not tested:**
- What's not tested: An interrupted `writeFiles` or an interrupted approval (see Known Bugs). The tests run writes to completion.
- Files: `packages/cli/src/artifacts/files.ts`, `packages/cli/src/kb-commands.ts`
- Risk: The mixed states described above are not reproduced by the suite.
- Priority: Medium.

---

*Concerns audit: 2026-12-11*
