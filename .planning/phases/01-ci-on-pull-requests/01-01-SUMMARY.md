---
phase: 01-ci-on-pull-requests
plan: 01
subsystem: infra
tags: [github-actions, ci, pnpm, flutter, dart, vitest]

requires: []
provides:
  - ".github/workflows/ci.yml: jobs check, fixtures, dart, changes and website on every pull request and every push to main"
  - "packages/cli/test/ci.test.ts: structural test of ci.yml and release.yml's pnpm setup, and a run of the changes filter in real git repositories"
  - "release.yml sets up pnpm with pnpm/action-setup, with no Corepack step"
affects: [01-02 docs without Corepack, 01-03 first run on GitHub, 02 release trust (SHA pinning of actions)]

actuals:
  tokens: 4600
  tasks: 3
  commits: 3

tech-stack:
  added: []
  patterns:
    - "pnpm comes from pnpm/action-setup with no version input; the only pin is packageManager (website/package.json for the website job, through package_json_file)"
    - "A job-level if on a changes job (not a paths filter), so a skipped website job reports as skipped, never pending"
    - "Workflow tests parse the YAML with the yaml package and run the real filter script in temporary git repositories"

key-files:
  created:
    - .github/workflows/ci.yml
    - packages/cli/test/ci.test.ts
  modified:
    - .github/workflows/release.yml

key-decisions:
  - "ci.yml and release.yml reference the same pnpm/action-setup@v6; ci.test.ts requires one identical ref so the later SHA pinning changes both together"
  - "persist-credentials: false on every checkout, so no job leaves the token in .git/config"
  - "The website pnpm setup passes package_json_file: website/package.json, since the input is relative to the repository root and not to the job's working directory"

patterns-established:
  - "Every job runs a repository script after the pinned setup; no command is re-implemented in YAML"
  - "No ${{ }} inside any run: step; the filter reads GITHUB_EVENT_NAME from the environment"

requirements-completed: [CI-01, CI-02, CI-03, CI-04]

duration: 8min
completed: 2026-12-11
status: complete
commits: 3
---

# Phase 1 Plan 01: CI workflow, its test, and pnpm setup in the release build Summary

**Read-only CI on every pull request and push to main: lint, types and unit tests; Flutter 3.41.8 fixtures; Dart 3.11.5 helper checks; and the website checks only when `website/` or the workflow changed, with pnpm from `pnpm/action-setup` pinned only by `packageManager`.**

## Performance

- **Duration:** about 8 min
- **Completed:** 2026-12-11
- **Tasks:** 3 of 3
- **Files:** 2 created, 1 modified

## Accomplishments

- `.github/workflows/ci.yml` runs on `pull_request` (forks included) and on `push` to `main`, with workflow-level `permissions: contents: read`, no secrets or variables, no `pull_request_target`, and a concurrency group that cancels superseded pull request runs only.
- Five jobs on `ubuntu-24.04`, each with a time limit: `check` ("Lint, types and unit tests"), `fixtures` ("Flutter fixtures", Flutter 3.41.8 installed before `pnpm install`), `dart` ("Dart helper", Dart 3.11.5, no install), `changes` ("Which parts changed") and `website` ("Website").
- The `website` job has `needs: changes` and `if: needs.changes.outputs.website == 'true'`. The filter diffs `HEAD^1 HEAD` on `website` and `.github/workflows/ci.yml` for pull requests and always answers true on a push.
- `release.yml`: the Corepack step is replaced by `pnpm/action-setup@v6` (comment plus one step, nothing else touched). `release.test.ts` passes unchanged.
- `ci.test.ts` (13 tests) pins triggers, permissions, concurrency, scripts, Flutter and Dart versions, website gating, pnpm setup in both workflows, a time limit, a pinned Ubuntu and `persist-credentials: false`, and runs the real `changes` script in five temporary git repositories (merge commits shaped like a pull request checkout).

## Task Commits

1. **Task 1: ci.yml with the check job, guarded by ci.test.ts** - `ci: check every pull request and push to main with lint, types and unit tests`
2. **Task 2: fixtures, dart, changes and website jobs, and the filter run in real git repositories** - `ci: add Flutter fixtures, Dart helper and website jobs`
3. **Task 3: pnpm/action-setup in release.yml, and a test that both workflows match** - `ci: set up pnpm in the release build with pnpm/action-setup`

## Verification run here

| Job's command | Result |
|---|---|
| `check`: `pnpm lint`, `pnpm typecheck`, `pnpm test` | Ran. Typecheck and tests pass (36 files passed, 4 skipped; 1351 tests). Lint's two halves, eslint and `prettier --check`, pass; see the first deviation for the one file prettier flags. |
| `website`: `pnpm run check` in `website/` | Ran, passes; ends with "check:content: ok", with the expected "skipped the private patterns" line. |
| `changes` filter | Ran for real in five temporary git repositories (see `ci.test.ts`). |
| `fixtures`: `pnpm test:fixtures` | **Not run.** No Flutter or Dart on this machine and no downloads allowed. Left to the CI run in plan 01-03. |
| `dart`: `pnpm test:dart` | **Not run**, for the same reason. Left to plan 01-03. |
| `actionlint` | Not run (not installed; no downloads). |

The negative check of Task 3 was done: changing release.yml's action-setup ref to another major made `ci.test.ts` fail; the file was restored.

## Deviations from Plan

### Auto-fixed Issues

None in the code.

### Environment notes (not code changes)

**1. [Out of scope] `pnpm lint` reports an untracked tool file**
- **Found during:** Task 1, and again in Tasks 2 and 3
- **Issue:** `pnpm lint` ends with `prettier --check` failing on `.gsd/dispatch-isolation-sentinel.json`. That file is written by the dispatching tool at the start of the run; it is git-ignored through `.gsd/.gitignore`, which prettier does not read because it is nested. It is not part of this plan's changes and will not exist in a clean clone or on a CI runner.
- **Handling:** Not touched. I ran the same two halves of `pnpm lint` by hand, `eslint` and `prettier --check . '!.gsd'`; both pass, as do `pnpm typecheck` and `pnpm test`.

**2. [Format] SHAs left out of this file's frontmatter**
- The execution protocol asks for `plan_head_before` and `plan_head_after` in the frontmatter; this plan forbids commit SHAs in the SUMMARY (public planning files). `commits: 3` is measured (`git rev-list --count` from the plan's start ledger, kept in the repository's git directory as `gsd-plan-head-before-01-01`), and the two SHAs are omitted here. The ledger file holds the base for any later same-instrument check.

**3. [Order] Task 2 followed the plan's test-first order**
- The new tests were written first and run against Task 1's `ci.yml`: 9 of 12 failed, as expected. The full workflow was then restored and all passed. Tests and jobs were committed together, as the plan asks for one commit.

---

**Total deviations:** 0 code deviations (2 notes about the environment and the frontmatter).
**Impact on plan:** None.

## Authentication gates

None.

## Known Stubs

None.

## Threat Flags

None. No new network endpoint, auth path or trust boundary beyond the plan's threat model. Its mitigations are in place and asserted by `ci.test.ts`: only `pull_request` and `push` to `main`, workflow-level read-only token, no job permissions, no `secrets.` or `vars.`, no `${{ }}` in any `run:`, `persist-credentials: false`, time limits, no Corepack and no pnpm version input. Major-tag actions are an accepted risk until the SHA pinning phase.

## Issues Encountered

None beyond the notes above.

## Next Phase Readiness

- Plan 01-02 (docs without Corepack) is independent of these files.
- Plan 01-03's checkpoint is the first real run on GitHub: it must confirm the Flutter fixtures and the Dart helper on Linux, that the `changes` job sees the whole pull request through the merge commit (`HEAD^1`), and that `pnpm/action-setup` with no `version:` input picks up `packageManager` for the root and (through `package_json_file`) for `website/`.

## Self-Check: PASSED

- `.github/workflows/ci.yml`, `packages/cli/test/ci.test.ts`, `.github/workflows/release.yml`: present.
- Three task commits exist on the current branch since the plan's start; working tree clean apart from the untracked `.github/assets/logo-drafts/`.
