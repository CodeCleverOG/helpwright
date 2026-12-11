---
phase: 02-release-trust
plan: 03
subsystem: release-workflows
tags: [github-actions, third-party-notices, attestation, docs]
requires: ["02-01", "02-02"]
provides:
  - THIRD-PARTY-NOTICES, LICENSE and NOTICE in every release archive
  - pnpm notices on every pull request (Dart helper job)
  - README and website text on checking a download, the archive's contents and pre-releases
affects: [release workflow, CI, README, website installation page, CHANGELOG]
key-files:
  modified:
    - .github/workflows/ci.yml
    - .github/workflows/release.yml
    - packages/cli/test/ci.test.ts
    - packages/cli/test/release.test.ts
    - README.md
    - website/src/content/docs/docs/getting-started/installation.mdx
    - CHANGELOG.md
    - website/src/content/docs/docs/changelog.md
status: complete
commits: 2
actuals:
  tokens: 9000
  tasks: 2
  commits: 2
---

# Phase 2 Plan 03: Notices in every archive, and how to check a download Summary

The release build now runs `pnpm notices` and packs `LICENSE`, `NOTICE` and `THIRD-PARTY-NOTICES` into every archive, the CI `Dart helper` job runs the same step on every pull request, and the README and website say how to verify a download. Task 3: the CI run on GitHub passed every check.

## What was built

1. **Task 1: notices in the archives and in CI.**
   - `release.yml`: `pnpm notices` runs right after `pnpm build`. Pack copies `LICENSE`, `NOTICE` and `dist/THIRD-PARTY-NOTICES` into the archive folder under `-e`, so a missing file fails the step and no archive is written. The attest and upload steps are unchanged. The header comment names the three files.
   - `ci.yml`: the `dart` job (still "Dart helper", same time limit) now runs `pnpm install --frozen-lockfile`, `pnpm test:dart` and `pnpm notices`, in that order. The comment explains why the workspace is installed. The header comment names the notices.
   - Tests (written first, failing against the old workflows): the `dart` job's runs and order, the lockfile install in the `dart` job, `scripts.notices`; in `release.test.ts` the step order (build, notices, Pack), the real Pack step run with bash (`-eo pipefail`) listing exactly the folder plus five files, Pack failing with no archive when `dist/THIRD-PARTY-NOTICES` is missing, and `fakeRelease` archives that now carry the three notice files while the first install test asserts the install folder holds only `helpwright` and `helpwright_dart_helper`.
2. **Task 2: docs.**
   - README: a "Downloads you can check" bullet under Trust and privacy; a "Check a download" details block in the install guide (the `gh attestation verify helpwright-macos-arm64.tar.gz --repo CodeCleverOG/helpwright` command, what a pass proves and what it doesn't, the archive's five files and that the installer copies only two); the pre-release sentence under Update; a paragraph under License.
   - Website installation page: the archive-contents sentence under "What the installer does", a new "Check a download" section, and the pre-release sentence under "Update". Only markdown and existing components.
   - CHANGELOG Unreleased: three bullets (licenses in every archive, downloads you can check, pre-releases). `pnpm sync` rewrote only the website's changelog page; the two data files came out unchanged.

## Verification run here

- `vitest` on `ci.test.ts`, `release.test.ts`, `workflows.test.ts`: pass. Full `pnpm test`: 1430 passed, 108 skipped (the fixture and Dart suites that need Flutter).
- `pnpm lint` and `pnpm typecheck`: clean. Website `pnpm run check`: links valid, `check:content: ok`.
- The leak grep over the changed files (personal paths, plan ids, `.planning`) prints nothing.
- `pnpm notices` and `pnpm build` were not run here (they download Node and need Dart).

## Task 3: CI on GitHub

The orchestrator pushed the phase branch to the private development repository (no tag) and read the run on its draft pull request.

| Check | Result | Time |
|---|---|---|
| Lint, types and unit tests | pass | 1m10s |
| Flutter fixtures | pass | 12m13s |
| Dart helper | pass | 1m24s |
| Which parts changed | pass | 6s |
| Website | pass (ran: `ci.yml` and `website/` changed) | 26s |

The `pnpm notices` step printed:

```
notices: wrote dist/THIRD-PARTY-NOTICES
notices: helpwright: yaml 2.9.1, zod 4.6.7, Node.js 26.13.0
notices: helpwright_dart_helper: _fe_analyzer_shared 109.0.0, analyzer 14.5.0, async 2.13.1, collection 1.19.1, convert 3.1.2, crypto 3.0.8, file 7.0.1, glob 2.2.0, meta 1.19.0, package_config 3.0.0, path 1.9.1, pub_semver 2.2.1, source_span 1.10.2, string_scanner 1.4.1, term_glyph 1.2.2, typed_data 1.4.0, watcher 1.2.1, yaml 3.1.4, Dart SDK 3.11.5
```

Exactly the 18 expected Dart packages, none of `test`, `lints`, `shelf` or `vm_service`. "Run pnpm install --frozen-lockfile" passed, and "Set up job" downloaded each action at its pinned commit (for example `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1`, `pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115`).

This run also closes phase 1's open item: its review fixes (the `changes` filter, the concurrency group, test isolation) ran on GitHub and every job behaved as before.

## Deviations from Plan

None - Tasks 1 and 2 executed as written. Two environment notes: the vitest and website temporary folders were placed under the scratch directory in `/private/tmp` rather than `node_modules/.cache/tmp`, because `node_modules` in this worktree is a symlink to the main checkout's; and `prettier --write` found nothing to change.

## Remains for Phase 4

The attestation step, the pre-release flag and the notices in each archive are structure- and behaviour-tested only; the release workflow has never run on a tag. The first public release proves `gh attestation verify` end to end.

## Known Stubs

None.

## Threat Flags

None. The `dart` job's added `pnpm install` and `pnpm notices` keep the job read-only (workflow-level `contents: read`, no secrets, no `pull_request_target`, `persist-credentials: false`, frozen lockfile), and `ci.test.ts` still asserts it.

## Self-Check: PASSED

Both task commits are on the branch; the changed files exist and the tests above pass.
