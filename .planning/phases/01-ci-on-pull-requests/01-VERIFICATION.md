---
phase: 01-ci-on-pull-requests
verified: 2026-12-11T10:14:23Z
status: passed
score: 5/5 must-haves verified
covered_files:
  - .github/workflows/ci.yml
  - .github/workflows/release.yml
  - .planning/phases/01-ci-on-pull-requests/01-01-PLAN.md
  - .planning/phases/01-ci-on-pull-requests/01-01-SUMMARY.md
  - .planning/phases/01-ci-on-pull-requests/01-02-PLAN.md
  - .planning/phases/01-ci-on-pull-requests/01-02-SUMMARY.md
  - .planning/phases/01-ci-on-pull-requests/01-03-PLAN.md
  - .planning/phases/01-ci-on-pull-requests/01-03-SUMMARY.md
  - packages/cli/test/ci.test.ts
covered_digest: "v3:sha256:846eb0c1f2238ad13fa7b8113c760426cc5248921613ec42e60bcd0678ece75e"
behavior_unverified: 0
overrides_applied: 0
re_verification:
  previous_status: human_needed
  previous_score: 5/5
  gaps_closed:
    - "First GitHub run after the review fixes (WR-01 filter, WR-02 concurrency group, WR-03 test isolation): three runs on the phase PR passed, and the maintainer signed off on 2026-12-11"
  gaps_remaining: []
  regressions: []
---

# Phase 1: CI on pull requests Verification Report

**Phase Goal:** Every pull request is checked automatically, so the rest of this milestone, and every contribution after it, lands against a visible pass or fail.
**Verified:** 2026-12-11
**Status:** passed
**Re-verification:** Yes. The first report was stale: Phase 2 changed `ci.yml` (every action pinned to a commit SHA with `# vX.Y.Z`, and `pnpm install` plus `pnpm notices` in the Dart helper job) and related files.

## Goal Achievement

The goal is achieved. `ci.yml` runs on every pull request and every push to `main`, and every job runs one of the repository's own scripts. Phase 2's edits did not change what Phase 1 delivers: the same five jobs, the same triggers, the same scripts. I read the runs back from GitHub (`gh pr checks 1`, `gh run view`), not from the SUMMARY files. Three runs on the current workflow, after the review fixes and the Phase 2 pins, all passed. The earlier runs on the breaking branches still show each check failing when it should.

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Opening or updating a pull request starts CI automatically, and the PR shows pass or fail for lint, types and unit tests | VERIFIED | `ci.yml` has `on: pull_request` (no branch filter) and `push: branches: [main]` (ci.yml:14-17). The `check` job runs `pnpm lint`, `pnpm typecheck` and `pnpm test` after `pnpm install --frozen-lockfile` (ci.yml:42-45). Each push to the phase PR started a run: 48673847496, 48676652903 and 48679398476, all event `pull_request`, all `success`. `gh pr checks 1` shows "Lint, types and unit tests: pass 1m9s". A real failure showed too: run 48673635580 has the check job `failure`, from `prettier --check` warning on `scripts/third-party-notices.ts`. The next commit ("style: format the notices script"), fixed it and the run went green. |
| 2 | The same PR runs the Flutter fixture tests in a job with Flutter installed, so changing a scan's output without updating the golden files fails the check | VERIFIED | The `fixtures` job installs Flutter 3.41.8 with `subosito/flutter-action` (now pinned to a SHA, `# v2.23.0`) before `pnpm install`, and runs `pnpm test:fixtures` (ci.yml:47-69). It passed in all three recent runs (12m41s). The failure case is unchanged from the first report: on run 48655117240 (head 35cbc09) the `no_l10n` label was changed with stale golden files, and the job failed with 3 `no_l10n` tests failing. Phase 2 changed only the action reference in this job, not the steps. |
| 3 | The same PR runs `dart analyze` and the Dart helper's own tests, so a helper change that breaks either fails the check | VERIFIED | The `dart` job uses Dart SDK 3.11.5 and runs `pnpm test:dart` (ci.yml:71-89). That script is `dart pub get && dart format --output=none --set-exit-if-changed . && dart analyze --fatal-infos && dart test` (package.json:21). Phase 2 added `pnpm install --frozen-lockfile` and `pnpm notices` around it (ci.yml:88, 93); these add a check and do not weaken this one. The job passed in all three recent runs (1m49s). On run 48655117240 it failed on the format step. As before, only the format step was shown failing on GitHub. `dart analyze` and `dart test` sit in the same `&&` chain, so they fail the job the same way. |
| 4 | A PR that changes `website/` builds the site and runs its content and link checks, and a failed check fails the PR; a PR that doesn't touch the website skips that job | VERIFIED | The `website` job has `needs: changes` and `if: needs.changes.outputs.website == 'true'`, and runs `pnpm run check` in `website/` (ci.yml:119-141). That script is `astro check && astro build && node scripts/check-links.mjs && node scripts/check-content.mjs` (website/package.json:19). In the three recent runs Website ran and passed, which is right: the PR's diff against its base (the merge parent in each run's log) changes `.github/workflows/ci.yml` and four files under `website/`. The `changes` job logs show the new filter body (WR-01) running on GitHub. Run 48655128354 showed Website failing on a broken link. Runs 48655134600 and 48655117240 showed it `skipped`, not pending. The skip path was not run again on GitHub after the WR-01 edit; `ci.test.ts` runs the filter script taken from `ci.yml` itself, in temp git repositories, and covers skip, run and the failing-diff case. |
| 5 | A PR that changes nothing of its own passes every check, so CI starts green | VERIFIED | Run 48655134600 (an empty commit): every job `success`, Website `skipped`. The three recent runs on the phase PR are all `success` on every job. |

**Score:** 5/5 truths verified. Each pass or fail claim was shown on a real run, or for the filter's skip path by a test that runs the workflow's own script.

### Plan must-haves, checked against the code

| Must-have | Status | Evidence |
|-----------|--------|----------|
| Triggers on every PR (forks included) and on push to main; read-only token; no secrets or vars; no `pull_request_target` | VERIFIED | ci.yml:14-20. `permissions: contents: read` at workflow level. `pull_request_target` appears only in the header comment; no `secrets.` or `vars.`. `persist-credentials: false` on every checkout. |
| `check` job: Node from `.node-version`, frozen lockfile, lint, typecheck, test | VERIFIED | ci.yml:29-45 |
| `fixtures` job: Flutter 3.41.8 before `pnpm install`, runs `pnpm test:fixtures` | VERIFIED | ci.yml:47-69 |
| `dart` job: Dart 3.11.5, `pnpm test:dart` | VERIFIED | ci.yml:71-93. `release.yml:57` uses the same `dart-lang/setup-dart` SHA. |
| `website` job gated by a job-level `if`, never left pending | VERIFIED | Shown `skipped` on two runs and run on three |
| Every pnpm job sets up pnpm with `pnpm/action-setup` after `setup-node`, with no version input | VERIFIED | ci.yml:41, 67, 87 and 137 (the last with `package_json_file: website/package.json`); `release.yml:79`. The only pin is `packageManager` (`pnpm@12.18.0`, package.json:6). Corepack is named only in `ci.test.ts`, which forbids it, among tracked files outside `.planning`. |
| Docs say Node 26 and pnpm 10 or later, with no `corepack enable` (01-02) | VERIFIED | "pnpm 10 or later" in CONTRIBUTING.md:22, README.md:740, CLAUDE.md and website/README.md:9. |
| Repository maps name `ci.yml` (01-02) | VERIFIED | CLAUDE.md:43 and ARCHITECTURE.md:267 |
| `ci.test.ts` and `release.test.ts` pass | VERIFIED | I ran both here with a temporary TMPDIR: 2 files, 48 tests passed. `prettier --check` on `ci.yml` and `ci.test.ts` is clean. |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `.github/workflows/ci.yml` | The CI workflow with five jobs | VERIFIED | 141 lines, all jobs real. The three recent runs started from this file and ran every job. |
| `packages/cli/test/ci.test.ts` | Structural test of `ci.yml` and `release.yml`'s pnpm setup, plus the `changes` filter in temp git repos | VERIFIED | Parses `ci.yml` with `yaml`, takes the `filter` step's script from it and runs it with `bash -eo pipefail`. Git runs with no global or system config (WR-03). Passes. |
| `.github/workflows/release.yml` | `pnpm/action-setup` in place of Corepack | VERIFIED | Line 79, after `setup-node` (line 52) and before `pnpm install` (line 80) |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `ci.test.ts` | `ci.yml` | Reads and parses the workflow, runs its filter script | WIRED | Test passes against the current file |
| `ci.yml` jobs | `package.json` scripts | `pnpm lint`, `typecheck`, `test`, `test:fixtures`, `test:dart`, `notices` | WIRED | All exist in `package.json` and ran on GitHub |
| `website` job | `changes` job | `needs: changes` and `if: needs.changes.outputs.website == 'true'` | WIRED | Skip and run both seen on GitHub |
| `ci.test.ts` | `release.yml` | Asserts the same Dart SDK and pnpm step | WIRED | Both tests pass |

### Data-Flow Trace (Level 4)

Not applicable: the artifacts are a workflow and its test, with no rendered data. The one data flow is `changes` writing `website=true|false` to `$GITHUB_OUTPUT`, which `website` reads. Both values were seen on GitHub (`ran` and `skipped`).

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| ci.yml structure, filter and release pnpm step | `vitest run packages/cli/test/ci.test.ts packages/cli/test/release.test.ts` | 48 passed | PASS |
| Formatting of the workflow and its test | `prettier --check .github/workflows/ci.yml packages/cli/test/ci.test.ts` | clean | PASS |
| Current checks on the phase PR | `gh pr checks 1` | All five checks `pass` | PASS |
| Flutter fixtures, Dart helper | `pnpm test:fixtures`, `pnpm test:dart` | SKIPPED locally (no Flutter or Dart here) | Proven on GitHub, see truths 2 and 3 |

### Probe Execution

SKIPPED: the phase declares no `probe-*.sh` scripts.

### Requirements Coverage

All four IDs are declared in the `requirements:` frontmatter of the plans and in the roadmap, and match REQUIREMENTS.md. No other requirement is mapped to Phase 1, so there are no orphans.

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| CI-01 | 01-01, 01-02, 01-03 | PR runs lint, types and unit tests and shows pass or fail | SATISFIED | Truth 1 |
| CI-02 | 01-01, 01-03 | PR runs the Flutter fixture tests in a job with Flutter | SATISFIED | Truth 2 |
| CI-03 | 01-01, 01-03 | PR runs the Dart helper's tests and `dart analyze` | SATISFIED | Truth 3 |
| CI-04 | 01-01, 01-03 | A PR that changes the website builds it and runs its content and link checks | SATISFIED | Truth 4 |

### Anti-Patterns Found

I scanned `ci.yml`, `release.yml` and `ci.test.ts` for debt markers (`TBD`, `FIXME`, `XXX`, `TODO`, `HACK`, placeholders) and found none. The two warnings in the first report (the concurrency expression and the filter body, not yet run on GitHub) are closed: both ran in the three recent runs.

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `ci.yml` | n/a | No pnpm store caching (review IN-02), and test brittleness (IN-04) | Info | Speed and robustness only. |

The review's IN-01 (`.prettierignore` naming an internal tool) and IN-03 (`website/package.json` engines `>=22` against Node 26 in its README) are now fixed: the comment names GSD, and engines is `>=26`.

### Notes carried forward

- **Actions are now pinned to commit SHAs** with `# vX.Y.Z`, by Phase 2 (REL-03). The pinned workflow ran green on GitHub, so the pins did not break Phase 1's jobs.
- **The concurrency group works for pull requests.** Run 48673635580 was cancelled when the next commit was pushed to the same PR: its Dart and Flutter jobs ended `cancelled` seconds after the next run started.
- **Not exercised on GitHub:** the `push: branches: [main]` trigger and its `ci-<sha>` concurrency group, since nothing was pushed to `main`; and the Website skip path since the WR-01 edit (the local test covers it). Neither is a success criterion, which all speak of pull requests.
- **"Making checks required"** belongs to Phase 4, as the roadmap says. Phase 1 makes pass or fail visible; it does not block merging.
- **The phase PR's base is a working branch, not `main`** (recorded in 01-03-SUMMARY). `on: pull_request` has no `branches` filter, so this does not affect what was proved.
- **"Which parts changed" no longer shows as pending** in `gh pr checks`: it shows `pass 5s`. Worth a look again when Phase 4 makes checks required.
- **Flutter fixtures take 12 to 18 minutes** on the runner, inside its 60-minute limit.

## Human Verification

None left. The first report's one item (the first GitHub run after the review fixes) is closed. Runs 48673847496, 48676652903 and 48679398476 used the fixed workflow and passed, and the maintainer signed off on it on 2026-12-11.

## Gaps Summary

No gaps. All five roadmap success criteria and all four requirements (CI-01 to CI-04) are met, with evidence read back from GitHub and from the tests run here.

---

_Verified: 2026-12-11_
_Verifier: Claude (gsd-verifier)_
