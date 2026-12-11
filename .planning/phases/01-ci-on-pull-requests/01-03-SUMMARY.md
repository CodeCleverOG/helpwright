---
phase: 01-ci-on-pull-requests
plan: 03
subsystem: infra
tags: [ci, github-actions, verification]

requires:
  - phase: 01-ci-on-pull-requests
    provides: "ci.yml and ci.test.ts (01-01), docs without Corepack (01-02)"
provides:
  - "First real CI runs on GitHub: every job proven to pass on a clean change and to fail on a broken one"
affects: [phase 2 release trust, phase 4 required checks]

actuals:
  tokens: 0
  tasks: 2
  commits: 0

key-files:
  created: []
  modified: []

key-decisions:
  - "The CI proof ran in the private development repository only (the user's decision); nothing went to the public repository"
  - "The phase pull request targets the branch the phase branch was cut from, not main: main in the development repository has no history in common with the phase branch. CI triggers on pull requests into any branch, so the proof is the same"

requirements-completed: [CI-01, CI-02, CI-03, CI-04]

coverage:
  - id: D1
    description: "A clean pull request passes every job"
    requirement: CI-01
    verification:
      - kind: e2e
        ref: "pull request from the phase branch: lint/types/tests, Flutter fixtures, Dart helper, Which parts changed, Website"
        status: pass
  - id: D2
    description: "A stale golden file fails Flutter fixtures; an unformatted helper file fails Dart helper"
    requirement: CI-02
    verification:
      - kind: e2e
        ref: "throwaway pull request ci-verify-fixtures-dart"
        status: pass
  - id: D3
    description: "A broken website link fails Website; a pull request without website changes skips it"
    requirement: CI-04
    verification:
      - kind: e2e
        ref: "throwaway pull requests ci-verify-website-link and ci-verify-green-skip"
        status: pass
---

# Plan 01-03 Summary: CI proven on GitHub

## Task 1: local checks and throwaway branches

- `git grep -i corepack` outside the phase folder and `ci.test.ts`: no hits in tracked public files (STATE.md's activity line mentions the plan's name only).
- `pnpm lint`, `pnpm typecheck`, `pnpm test` (36 files passed, 4 skipped; 1351 tests) and the website's `pnpm run check` passed on the phase branch.
- One local `pnpm test` run failed once, without its output being kept; eight reruns (four after `pnpm lint`, as in that run) and all four CI runs passed. Not reproduced; watch for a flaky test.
- `pnpm test:fixtures` and `pnpm test:dart` were left to CI: no Flutter or Dart on this machine, and downloads are not allowed.
- Throwaway branches, each one commit on the phase branch:
  - `ci-verify-fixtures-dart`: the `no_l10n` fixture's `save` label changed to "Save now" (golden files left stale), and an unformatted function appended to the helper's entry file.
  - `ci-verify-website-link`: a link to `/helpwright/docs/no-such-page/` appended to the troubleshooting page. Locally the website check failed on it ("starlight-links-validator: Links validation failed").
  - `ci-verify-green-skip`: one empty commit.

## Task 2: results on GitHub (private development repository)

| Pull request | Lint, types and unit tests | Flutter fixtures | Dart helper | Which parts changed | Website |
|---|---|---|---|---|---|
| Phase branch | pass (1m15s) | pass (15m50s) | pass (1m41s) | pass | pass (ran: ci.yml changed) |
| ci-verify-fixtures-dart | pass | **fail** (17m47s): only `no_l10n` golden tests | **fail** at `dart format` | pass | skipped |
| ci-verify-website-link | pass | pass | pass | pass | **fail** on the broken link |
| ci-verify-green-skip | pass | pass (18m7s) | pass | pass | skipped |

- Every other fixture's golden files match on Linux: the scan is byte-identical across macOS and Linux.
- Website shows as skipped (not pending) when nothing under `website/` or `ci.yml` changed.
- On the phase pull request, GitHub's checks list kept "Which parts changed" as pending; the API reports the job completed with conclusion success in 5 seconds, and the Website job that needs it ran. A display glitch, not a CI failure.
- Flutter fixtures takes 13 to 18 minutes on a 2-vCPU runner, well inside its 60-minute limit.

## Clean-up

The three throwaway pull requests were closed and their branches deleted on the remote and locally. The phase pull request stays open as a draft; what happens to it is the maintainer's decision.

## Deviations

- The maintainer checkpoint was carried out by the orchestrator, with the user's permission to push to the private development repository for this session.
- The phase pull request's base is not `main` (see key decisions).
