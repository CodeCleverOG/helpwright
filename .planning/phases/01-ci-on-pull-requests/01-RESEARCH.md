# Phase 1: CI on pull requests - Research

**Researched:** 2026-12-11
**Domain:** GitHub Actions CI for a Node 26 / pnpm 12 monorepo with a Dart helper, Flutter fixture apps and an Astro website
**Confidence:** HIGH for the non-Flutter jobs (run end to end on a clean clone); MEDIUM for the Flutter fixtures job (cannot run Flutter or Linux here)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Workflow shape (infrastructure phase: defaults chosen, no discussion)**
- One new workflow file, `.github/workflows/ci.yml`, triggered on `pull_request` and on `push` to `main`, with `permissions: contents: read` and a `concurrency` group that cancels superseded runs of the same branch.
- Separate jobs so each check shows on its own line in the PR: `check` (lint, typecheck, unit tests), `fixtures` (Flutter fixture tests), `dart` (the helper's tests), `website` (build, content and link checks).
- Linux runners (`ubuntu-latest` or the same Ubuntu as `release.yml`) for all jobs; a Windows or macOS test run is out of scope for this phase.
- Node from `.node-version` via `actions/setup-node`, pnpm through `corepack enable`, `pnpm install --frozen-lockfile`, as `release.yml` does.
- The commands are the repository's own scripts, never re-implemented in YAML: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:fixtures`, `pnpm test:dart`; the website job runs `pnpm install --frozen-lockfile` and `pnpm run check` inside `website/`.
- Flutter is pinned to the version the helper and fixtures are built against (Flutter 3.41.8, whose Dart SDK is 3.11.5, as noted in `release.yml`). The `dart` job may use `dart-lang/setup-dart` with SDK 3.11.5, as `release.yml` does.
- The `website` job runs only when `website/` changed (a `paths` filter or a changes-detection step), and is reported as skipped or passed otherwise, so a PR that doesn't touch the website isn't blocked.
- Action versions follow `release.yml`'s current style (major tags). Pinning every action to a commit SHA is REL-03, in Phase 2.

### Claude's Discretion
- Exact job names, caching (pnpm store, pub cache, Flutter), timeouts, and whether path filtering uses `on.pull_request.paths` in a separate workflow or a changes-detection job.
- Whether a test checks `ci.yml` (as `release.test.ts` checks `release.yml`), e.g. that it runs the same scripts.

### Deferred Ideas (OUT OF SCOPE)
- Windows and macOS test runs (the concerns list notes no Windows test run).
- Pinning actions to commit SHAs (Phase 2, REL-03).

### Added constraint from the coordinator (after CONTEXT.md)
This repository's content will be moved to the public repository (`CodeCleverOG/helpwright`) as one squashed commit. The CI design must therefore not depend on anything specific to the current repository: no commit SHAs or branch names (other than the `main` convention the repo already documents) in files, no repository secrets or variables, no repository settings that won't exist there, nothing keyed to this repository's name. It must work as-is once pushed to the public repository (public-repository runner limits and fork-PR permissions apply). See "Public-repository portability" below.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CI-01 | A contributor's pull request automatically runs lint, type checks and the unit tests, and shows pass or fail on the PR | `check` job. Verified on a clean clone with Node 26.15.0 and pnpm 12.18.0: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck` and `pnpm test` all pass (35 test files passed, 4 skipped; about 50 s) |
| CI-02 | A pull request also runs the Flutter fixture tests (golden artifacts) in a job with Flutter installed | `fixtures` job: `subosito/flutter-action@v2` with Flutter 3.41.8, then `pnpm test:fixtures`. Flutter 3.41.8 exists on the stable channel with Dart 3.11.5 |
| CI-03 | A pull request also runs the Dart helper's own tests and `dart analyze` | `dart` job: `dart-lang/setup-dart@v1` SDK 3.11.5, then `pnpm test:dart` (runs `dart pub get`, `dart format --set-exit-if-changed`, `dart analyze --fatal-infos`, `dart test`). Verified green on a clean clone with a cold pub cache, in about 1 minute, without `pnpm install` |
| CI-04 | A pull request that changes the website builds it and runs its content and link checks | `changes` + `website` jobs. `pnpm run check` in `website/` verified green on a clean clone (about 13 s warm) |
</phase_requirements>

## Summary

All four requirements are met by one new file, `.github/workflows/ci.yml`, with five jobs: `check`, `fixtures`, `dart`, `changes` (path detection) and `website`. Every job runs the repository's own scripts. I ran the `check`, `dart` and `website` commands on a fresh `git clone` of the committed tree using Node 26.15.0 (the version `.node-version` resolves to) and a cold Dart pub cache, and all three pass, so "a pull request that changes nothing passes every check" holds for those jobs. The Flutter fixtures job could not be run here (no Flutter on this machine, and the full suite was out of scope), so it is the one place the first real CI run may surface Linux-only differences; the plan should include running it on a branch and iterating.

**One finding changes the locked "pnpm through `corepack enable`" step.** Node 25 and later no longer ship Corepack, and the Node 26.15.0 tarball contains no corepack files. On a clean PATH with Node 26, `corepack` is "not found". The workflow therefore needs `npm install --global corepack@0.36.0` before `corepack enable`. I verified that exact sequence on Node 26.15.0: corepack 0.36.0 installs, `corepack enable` works, and pnpm 12.18.0 (the `packageManager` pin) downloads and runs. `release.yml` has the same `run: corepack enable` after `setup-node` with `.node-version` (Node 26), so the release build is probably affected too (Open Question 1).

**SUPERSEDED (user revision, 2026-12-11):** no Corepack. pnpm comes from `pnpm/action-setup` with no `version:` input, in `ci.yml` and `release.yml`; see 01-CONTEXT.md, "Revision from the user".

**Path filtering:** use a `changes` job plus a job-level `if` on `website`, not a separate workflow with `on.pull_request.paths`. A workflow skipped by path filtering leaves its checks "Pending" forever, which blocks a PR where those checks are required; a job skipped by an `if` is reported as skipped and counts as passing. The diff is computed with plain `git` (no third-party action), and I verified the logic on simulated merge commits.

**Primary recommendation:** Add `ci.yml` as drafted in "Code Examples" (already `prettier --check` clean and parsed), add `packages/cli/test/ci.test.ts` (drafted and passing under lint and typecheck), and plan an explicit first-run-on-a-branch task for the `fixtures` job.

## Public-repository portability (added constraint)

The draft `ci.yml` and test contain nothing keyed to this repository:

- No repository name, owner, SHAs, secrets (`secrets.*`), variables (`vars.*`) or environments. The test asserts there are no `secrets.` or `vars.` references.
- `main` is the only branch name. It is the convention the repo already documents: `install.sh` and the README use `.../main/install.sh`, and `pages.yml` triggers on `main`. [VERIFIED: .github/workflows/pages.yml:8: `branches: [main]`] If the public repository's default branch were not `main`, `push: branches: [main]` would need to follow it.
- `concurrency.group` is `ci-${{ github.ref }}`: no repository name.
- Triggers `pull_request` and `push` only, `permissions: contents: read`, no `pull_request_target`. A fork PR therefore runs the same jobs with a read-only token and no secrets; nothing in the workflow needs a secret, so nothing degrades for forks. [CITED: docs.github.com Actions security guidance, general behaviour of `pull_request` from forks] (ASSUMED: wording not re-fetched this session; see A4.)
- Public repositories get standard Linux runners with 4 vCPU, 16 GB RAM and 14 GB SSD (private: 2 vCPU, 8 GB). [CITED: docs.github.com/en/actions/reference/runners/github-hosted-runners] The jobs are written so they work on either: the long timeouts (60 min for fixtures) cover the 2 vCPU case, and 14 GB of disk comfortably holds the Flutter SDK plus 32 small fixture apps (A3).
- Settings that will NOT exist after the squash and that CI must not rely on: branch protection, required status checks, "require approval for first-time contributors" (a default repository setting, not part of the workflow), Actions cache contents (the public repo starts with an empty cache, so the first runs are cold), and Pages configuration. Making the checks required is a maintainer action in repository settings (Phase 4), not part of `ci.yml`. Job names set here (`Lint, types and unit tests`, `Flutter fixtures`, `Dart helper`, `Website`) are what the maintainer will see when choosing required checks.
- Squashed history: the `changes` job uses `fetch-depth: 2` and `HEAD^1`, which needs no history beyond the PR's own merge commit, so a one-commit history is fine. `check-fixtures.sh` and the fixture tests use `git ls-files` only (working tree and index), not history.
- The workflow must not be referenced by `.planning/` ids or personal paths (public file rule from CLAUDE.md): the draft has none.
- `.planning/` may or may not be included in the squash. CI passes either way: `.md` is excluded from prettier by `.prettierignore` (`*.md`), and `.planning/config.json` already passes `prettier --check` (the clean-clone lint run included it).

## Architectural Responsibility Map

This phase has no browser/API/DB tiers; the "tiers" are the CI jobs. Each check belongs to exactly one job.

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Lint, types, unit tests | `check` job (Node only) | none | Needs no Flutter or Dart; 4 test files that need Flutter skip themselves without `HELPWRIGHT_FLUTTER_TESTS=1` |
| Golden-artifact fixture tests | `fixtures` job (Flutter + Node) | none | The scan runs on real Flutter; `pnpm test:fixtures` builds the helper and needs `dart` and `flutter` on PATH |
| Helper format, analyze, tests | `dart` job (Dart + Node) | none | Plain Dart SDK is enough; `test:dart` is a shell script, no workspace install needed |
| Website build, link and content checks | `website` job (Node, in `website/`) | `changes` job decides whether it runs | `website/` is its own toolchain outside the pnpm workspace |
| Changed-files detection | `changes` job (git only) | none | Job-level `if` keeps "skipped = passing" for required checks |

## Standard Stack

### Core (GitHub Actions used)

| Action | Version (major tag) | Purpose | Why |
|--------|---------------------|---------|-----|
| `actions/checkout` | `@v7` (latest release v7.0.1) | Checkout | `pages.yml` already uses `@v7`; `release.yml` uses `@v4`. Use the current major [VERIFIED: gh api repos/actions/checkout/releases/latest = v7.0.1] |
| `actions/setup-node` | `@v7` (latest v7.2.0) | Node from `.node-version` | Supports `node-version-file: .node-version`; README example uses v7 [VERIFIED: gh api = v7.2.0; CITED: github.com/actions/setup-node README]. `release.yml` uses `@v4` |
| `subosito/flutter-action` | `@v2` (latest v2.23.0) | Install pinned Flutter | The de-facto action; exact `flutter-version` plus `channel: stable`; SDK and pub cache built in [VERIFIED: gh api = v2.23.0; CITED: github.com/subosito/flutter-action README and action.yaml] |
| `dart-lang/setup-dart` | `@v1` (latest v1.8.2) | Dart SDK 3.11.5 | Same as `release.yml` [VERIFIED: gh api = v1.8.2; .github/workflows/release.yml:45-47 `uses: dart-lang/setup-dart@v1` / `sdk: '3.11.5'`] |

### Tools installed by steps

| Tool | Version | Purpose | Note |
|------|---------|---------|------|
| Node | 26.x from `.node-version` (file content `26`) | Runs the repo's `.ts` scripts directly | [VERIFIED: .node-version contents: `26`; nodejs.org index: latest v26.15.0, 2026-12-07] |
| pnpm | 12.18.0 via Corepack (`packageManager` in `package.json` and `website/package.json`) | Install and scripts | [VERIFIED: package.json `"packageManager": "pnpm@12.18.0"`; npm registry has pnpm 12.18.0] |
| corepack | 0.36.0 (npm) | Needed because Node 26 does not ship it | [VERIFIED: ran on Node 26.15.0, see Summary; npm engines `^22.22.2 \|\| ^24.15.0 \|\| >=26.0.0`] |
| Flutter | 3.41.8 stable, Dart 3.11.5 | Fixtures | [VERIFIED: flutter releases_linux.json lists 3.41.8, stable, dart_sdk_version 3.11.5, released 2026-04-27] |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `npm install -g corepack` + `corepack enable` | `pnpm/action-setup@v6` (reads `packageManager`; README says it supports pnpm 11 and 12) | Fewer steps and enables `setup-node` `cache: pnpm`, but a new third-party action to pin in Phase 2, and departs from the locked "corepack" decision. Use only if corepack proves flaky |
| `changes` job with `git diff` | `dorny/paths-filter@v4` (latest v4.0.3) | Handles pushes and paginated file lists, but needs `pull-requests: read` on private repos and one more action to pin. Not needed here |
| `changes` job + job-level `if` | separate `website.yml` with `on.pull_request.paths` | Checks stay Pending forever when skipped, which blocks PRs if required. Avoid |
| `ubuntu-24.04` | `ubuntu-latest` | `-latest` can move to a new Ubuntu under you. `release.yml` pins versions per platform, so pin 24.04 here |
| pnpm store cache (`setup-node` `cache: pnpm`) | no cache | Warm install takes about 1 s here; cold is tens of seconds. Skipped to keep the workflow lean (Claude's discretion) |

**Installation:** none for the repository; `corepack@0.36.0` is installed by a workflow step.

**Version verification:** action versions from `gh api repos/<repo>/releases/latest` (checkout v7.0.1, setup-node v7.2.0, flutter-action v2.23.0, setup-dart v1.8.2, paths-filter v4.0.3, pnpm/action-setup v6.1.1); corepack from `npm view corepack` (0.36.0 published 2026-08-28; 0.37.0 published 2026-12-05).

## Package Legitimacy Audit

The only package this phase installs is `corepack`, in a workflow step. No dependency of the repository changes. GitHub Actions are not npm/PyPI/crates packages and are outside the seam.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| corepack | npm | years (0.34.x in 2025; 0.37.0 on 2026-12-05) | about 12.5M/week | github.com/nodejs/corepack | SUS (seam reason: `too-new`, because its latest version 0.37.0 was published 2026-12-05) | Approved with pin to 0.36.0 (published 2026-08-28, the version bundled with the Node 24 used locally). The "too-new" signal is about the newest release, not the package; the package is the official Node.js project's |

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** `corepack` `[WARNING: flagged as suspicious by the seam (too-new latest release); official nodejs/corepack, pinned to the older 0.36.0 — planner may add a checkpoint:human-verify before the first use if it wants to confirm]`. No `postinstall` script (seam signal `postinstall: null`).

**SUPERSEDED:** the user's revision drops Corepack, so this phase installs no npm package; pnpm 12.18.0 is the existing `packageManager` pin, installed by `pnpm/action-setup`.

## Architecture Patterns

### System Architecture Diagram

```
 pull_request (any branch, forks included)          push to main
            │                                            │
            └──────────────────┬─────────────────────────┘
                               ▼
              .github/workflows/ci.yml  (contents: read, no secrets)
              concurrency: ci-<ref>  (cancel older runs on PRs only)
                               │
   ┌───────────────┬───────────┴───────────┬───────────────────────┐
   ▼               ▼                       ▼                       ▼
 check           fixtures                dart                   changes
 Node 26         Flutter 3.41.8          Dart 3.11.5            git diff HEAD^1 HEAD
 corepack→pnpm   + Node 26 + pnpm        + Node 26 + pnpm       -- website, ci.yml
 install         install                 (no install)                │ output: website=true|false
 lint            pnpm test:fixtures      pnpm test:dart              ▼
 typecheck       (build helper,          (pub get, format,        website  (if website=true)
 test            check-fixtures.sh,       analyze, dart test)     Node 26, cd website/
                 4 Flutter vitest files)                           pnpm install, pnpm run check
                                                                   (astro check, build, links,
                                                                    content)
   │               │                       │                       │
   └───────────────┴───────────────────────┴───────────────────────┘
                 each job = one check line on the PR
                 website skipped (not pending) when website/ untouched
```

### Recommended Project Structure

```
.github/workflows/
├── ci.yml           # new: this phase
├── pages.yml        # unchanged
└── release.yml      # unchanged by this phase (see Open Question 1)
packages/cli/test/
└── ci.test.ts       # new: structural test of ci.yml, like release.test.ts for release.yml
```

### Pattern 1: Each job runs one repository script
**What:** Jobs contain only setup steps plus the script (`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:fixtures`, `pnpm test:dart`, `pnpm run check`). No command is re-implemented in YAML, as the locked decision requires.
**When to use:** always here.

### Pattern 2: Changes job plus job-level `if`
**What:** `changes` outputs `website=true|false`; `website` has `needs: changes` and `if: needs.changes.outputs.website == 'true'`. On push to main the output is always `true`, so main is fully checked. The path list includes `.github/workflows/ci.yml`, so a PR that edits the workflow also exercises the website job.
**Why:** skipped-by-`if` jobs report as skipped, which counts as passing for required checks. [CITED: docs.github.com troubleshooting required status checks: workflows skipped by path/branch filtering stay Pending; jobs skipped by a conditional report Success (via search summary, not full page)]
**Verified:** `git diff --name-only HEAD^1 HEAD -- website .github/workflows/ci.yml` on a simulated merge commit lists `website/x/a.txt` for a website PR and prints nothing for a PR that only touches other files (run on a scratch clone).

### Pattern 3: Flutter before `pnpm install`
`flutter-action` computes its pub-cache key as `<key>-${{ hashFiles('**/pubspec.lock') }}` (action.yaml). Running the action before `pnpm install` keeps `node_modules` out of that glob, avoiding a slow or timing-out `hashFiles`. `cache: true` alone enables both the SDK cache and the pub cache (`pub-cache` defaults to the value of `cache`). [VERIFIED: subosito/flutter-action action.yaml, read via gh api]

### Anti-Patterns to Avoid
- **Workflow-level `on.pull_request.paths` for the website:** a skipped workflow leaves its required checks Pending.
- **`pull_request_target`:** runs with a write token and secrets against fork code. Not needed; do not use.
- **`cancel-in-progress: true` unconditionally:** would cancel a run on `main` when another push lands. Use `${{ github.event_name == 'pull_request' }}`.
- **Re-implementing scripts in YAML** (for example calling `dart analyze` directly): `test:dart` also runs `dart format --set-exit-if-changed` and `dart pub get`; stay on the script.
- **`grep -q` after a pipe under `pipefail`:** SIGPIPE can fail the step. The draft uses `[ -z "$(git diff ... -- pathspec)" ]` instead.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Installing a pinned Flutter plus caching | curl + tar + cache steps | `subosito/flutter-action@v2` | Resolves the version from the releases manifest, caches SDK and pub cache with the lockfile hash in the key |
| Dart SDK | manual download | `dart-lang/setup-dart@v1` | Already used in `release.yml` |
| Running checks | duplicated commands in YAML | the repo scripts | Keeps local `pnpm check` and CI identical |
| Parsing `ci.yml` in its test | regex on YAML | the `yaml` package (already a devDependency, 2.9.1, used by `packages/cli/src/config.ts`) | Structural assertions (jobs, `needs`, `if`, `with`) instead of string matching |

**Key insight:** CI here is glue. The value is in picking the right pins and avoiding the three traps (Corepack on Node 26, path-filter Pending, `hashFiles` over `node_modules`).

## Runtime State Inventory

Not a rename, refactor or migration phase. Omitted.

## Common Pitfalls

### Pitfall 1: `corepack: command not found` on Node 26
**What goes wrong:** `corepack enable` fails right after `setup-node` with Node 26.
**Why:** Node 25+ no longer distributes Corepack; the Node 26.15.0 tarball contains no corepack entry (checked: zero matches in `tar -t`, and `bin/` has only `node`, `npm`, `npx`).
**How to avoid:** `npm install --global corepack@0.36.0` first (verified on Node 26.15.0). Set `COREPACK_ENABLE_DOWNLOAD_PROMPT=0`, because Corepack otherwise prints "about to download" prompts.
**SUPERSEDED (user revision, 2026-12-11):** no Corepack. pnpm comes from `pnpm/action-setup` with no `version:` input, in `ci.yml` and `release.yml`; see 01-CONTEXT.md, "Revision from the user".
**Warning signs:** `corepack: command not found` in the first job step after setup-node. On a hosted runner a different Node's `corepack` may happen to be on PATH, which would hide the problem; installing it explicitly works either way (A2).

### Pitfall 2: Path-filtered workflow leaves required checks Pending
Covered in Pattern 2.

### Pitfall 3: `hashFiles('**/pubspec.lock')` over `node_modules`
Run `flutter-action` before `pnpm install` (Pattern 3).

### Pitfall 4: `ci.yml` itself must pass `pnpm lint`
`prettier --check .` covers `.github/workflows/*.yml` (`.prettierignore` does not exclude them; `release.yml` passes today). Config: `singleQuote: true`, `printWidth: 100`. The draft passes; any edit must be re-run through `pnpm exec prettier --check .github/workflows/ci.yml`. Use `pnpm format` to fix. [VERIFIED: .prettierrc.json `{"singleQuote": true, "printWidth": 100}`; clean-clone prettier run on the draft]

### Pitfall 5: First Linux run of the Flutter fixtures
**What goes wrong:** the goldens and `check-fixtures.sh` were developed on macOS. Possible Linux differences: `shasum` (present with Perl on Ubuntu runners), analyzer or `dart format` output, case sensitivity, slower 2-vCPU machines hitting the 300 s per-test timeout.
**How to avoid:** the plan must include a task that pushes a branch, opens a draft PR and iterates on the `fixtures` job until green, before the phase counts as done. Timeout 60 minutes for the job. If tests time out on 2 vCPU, that is a runner-size issue that disappears when the repository is public (4 vCPU) (A3).
**Warning signs:** `check-fixtures.sh` prints `✖ fixtures failing: ...`; a vitest golden mismatch shows a diff.

### Pitfall 6: Flutter first-run output
`check-fixtures.sh` reads the first line of `flutter --version` only to build a stamp key, and the CLI reads the SDK version from files, not stdout, so a first-run analytics banner is harmless. [VERIFIED: scripts/check-fixtures.sh:15-18 (`flutter_version="${flutter_version%%$'\n'*}"`) used only in `key`]

### Pitfall 7: `needs` plus failure
A job that `needs` a failed job is skipped. If `changes` fails, `website` is skipped and could look passing; `changes` is a one-step git script, so this is unlikely. If a single aggregate required check is ever wanted, add a final job with `if: always()` that fails when any `needs.*.result` is `failure` or `cancelled`. Not needed for this phase.

## Code Examples

### `.github/workflows/ci.yml` (candidate; passes `prettier --check`, parses with `yaml`)

**SUPERSEDED (user revision, 2026-12-11):** no Corepack. pnpm comes from `pnpm/action-setup` with no `version:` input, in `ci.yml` and `release.yml`; see 01-CONTEXT.md, "Revision from the user". The plans replace the draft's `env:` block and its two pnpm setup run lines in each job with one `pnpm/action-setup@v6` step after setup-node.

```yaml
# Checks every pull request, and every push to main, with the repository's own scripts.
#
#   check     lint, types and the unit tests            (pnpm lint, typecheck, test)
#   fixtures  the Flutter fixture apps, golden files    (pnpm test:fixtures)
#   dart      the Dart helper: format, analyze, tests   (pnpm test:dart)
#   website   the site's build, link and content checks (pnpm run check in website/), only when
#             website/ changed
#
# Read-only: no secrets, no `pull_request_target`, so a pull request from a fork runs the same checks
# with the same read-only token. Runs only on Linux; release.yml builds the other platforms.
name: CI

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: ci-${{ github.ref }}
  # A newer push to a pull request replaces its older run; a run on main always finishes.
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

env:
  # No download prompt in a non-interactive job.
  COREPACK_ENABLE_DOWNLOAD_PROMPT: '0'

jobs:
  check:
    name: Lint, types and unit tests
    runs-on: ubuntu-24.04
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .node-version
      # Node 25 and later no longer ship Corepack.
      - run: npm install --global corepack@0.36.0
      - run: corepack enable
      - run: pnpm install --frozen-lockfile
      - run: pnpm lint
      - run: pnpm typecheck
      - run: pnpm test

  fixtures:
    name: Flutter fixtures
    runs-on: ubuntu-24.04
    timeout-minutes: 60
    steps:
      - uses: actions/checkout@v7
      # Before pnpm install: the pub cache key hashes every pubspec.lock under the checkout, and
      # node_modules would make that slow.
      # Flutter 3.41.8 is Dart 3.11.5, the SDK release.yml builds the helper with.
      - uses: subosito/flutter-action@v2
        with:
          channel: stable
          flutter-version: 3.41.8
          cache: true
      - uses: actions/setup-node@v7
        with:
          node-version-file: .node-version
      - run: npm install --global corepack@0.36.0
      - run: corepack enable
      - run: pnpm install --frozen-lockfile
      - run: pnpm test:fixtures

  dart:
    name: Dart helper
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v7
      # The Dart SDK of Flutter 3.41.8, as in release.yml.
      - uses: dart-lang/setup-dart@v1
        with:
          sdk: '3.11.5'
      - uses: actions/setup-node@v7
        with:
          node-version-file: .node-version
      - run: npm install --global corepack@0.36.0
      - run: corepack enable
      # test:dart is a plain shell script: the workspace's packages are not needed.
      - run: pnpm test:dart

  changes:
    name: Which parts changed
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    outputs:
      website: ${{ steps.filter.outputs.website }}
    steps:
      # On a pull request, HEAD is the merge of the pull request into its base: its first parent is
      # the base, so the diff HEAD^1..HEAD is what the pull request changes.
      - uses: actions/checkout@v7
        with:
          fetch-depth: 2
      - id: filter
        run: |
          website=true
          if [ "$GITHUB_EVENT_NAME" = pull_request ] &&
            [ -z "$(git diff --name-only HEAD^1 HEAD -- website .github/workflows/ci.yml)" ]; then
            website=false
          fi
          echo "website=$website" >> "$GITHUB_OUTPUT"

  website:
    name: Website
    needs: changes
    if: needs.changes.outputs.website == 'true'
    runs-on: ubuntu-24.04
    timeout-minutes: 15
    defaults:
      run:
        working-directory: website
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: website/.node-version
      - run: npm install --global corepack@0.36.0
      - run: corepack enable
      - run: pnpm install --frozen-lockfile
      - run: pnpm run check
```

Notes for the planner on the draft:
- `GITHUB_EVENT_NAME`, `GITHUB_OUTPUT` are standard runner variables. `HEAD^1`/`fetch-depth: 2` relies on `actions/checkout` checking out the PR merge commit on `pull_request` events (A1).
- The `fixtures` job needs no `HELPWRIGHT_FLUTTER_TESTS` env: `pnpm test:fixtures` sets it itself. [VERIFIED: package.json `test:fixtures`: `... && HELPWRIGHT_FLUTTER_TESTS=1 vitest run --testTimeout=60000 packages/cli/test/fixtures-flutter.test.ts ...`]
- If the maintainer prefers `ubuntu-latest`, replace the label everywhere; behaviour is the same today (Ubuntu 24.04).
- `website/.node-version` contains `26` [VERIFIED: file content `26`]; the root `.node-version` is also `26`.

### `packages/cli/test/ci.test.ts` (candidate; passes vitest, `pnpm lint` and `pnpm typecheck` in a scratch clone)

```ts
/**
 * The CI workflow: every pull request runs the repository's own scripts, on the Flutter and Dart
 * versions the helper and the fixtures are built against.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const root = join(import.meta.dirname, '../../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

interface Step {
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
}
interface Job {
  needs?: string;
  if?: string;
  steps: Step[];
}
const text = read('.github/workflows/ci.yml');
const ci = parse(text) as {
  on: { pull_request: unknown; push: { branches: string[] }; [event: string]: unknown };
  permissions: Record<string, string>;
  jobs: Record<string, Job>;
};
const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;

/** The `run` lines of a job, in order. */
const runs = (job: string) => (ci.jobs[job]?.steps ?? []).flatMap((s) => (s.run ? [s.run] : []));

describe('the CI workflow', () => {
  it('runs on pull requests and on pushes to main, read-only, and never on pull_request_target', () => {
    expect(ci.on.pull_request).toBeNull();
    expect(ci.on.push).toEqual({ branches: ['main'] });
    expect(Object.keys(ci.on)).toEqual(['pull_request', 'push']);
    expect(ci.permissions).toEqual({ contents: 'read' });
    expect(text).not.toMatch(/secrets\.|vars\./);
  });

  it('runs the repository’s own scripts, which exist', () => {
    expect(runs('check')).toEqual(
      expect.arrayContaining(['pnpm lint', 'pnpm typecheck', 'pnpm test']),
    );
    expect(runs('fixtures')).toContain('pnpm test:fixtures');
    expect(runs('dart')).toContain('pnpm test:dart');
    expect(runs('website')).toContain('pnpm run check');
    for (const name of ['lint', 'typecheck', 'test', 'test:fixtures', 'test:dart'])
      expect(scripts[name]).toBeDefined();
    expect(read('website/package.json')).toContain('"check":');
  });

  it('installs from the lockfile with the pinned Node', () => {
    for (const job of ['check', 'fixtures', 'website'])
      expect(runs(job)).toContain('pnpm install --frozen-lockfile');
    expect(text).toContain('node-version-file: .node-version');
    expect(text).toContain('node-version-file: website/.node-version');
  });

  it('uses the Flutter and Dart versions of the release build', () => {
    const flutter = ci.jobs.fixtures?.steps.find((s) => s.uses?.startsWith('subosito/'));
    expect(flutter?.with?.['flutter-version']).toBe('3.41.8');
    const dart = ci.jobs.dart?.steps.find((s) => s.uses?.startsWith('dart-lang/setup-dart'));
    expect(dart?.with?.sdk).toBe('3.11.5');
    expect(read('.github/workflows/release.yml')).toContain("sdk: '3.11.5'");
  });

  it('runs the website job only when website/ changed, and skips it otherwise', () => {
    expect(ci.jobs.website?.needs).toBe('changes');
    expect(ci.jobs.website?.if).toBe("needs.changes.outputs.website == 'true'");
    expect(text).toContain('git diff --name-only HEAD^1 HEAD -- website .github/workflows/ci.yml');
  });
});
```

The test is a unit test in `pnpm test` (seconds). It is not an input of the fixture step in `scripts/check.ts`, so it does not trigger Flutter reruns. The test reads `release.yml` for `sdk: '3.11.5'`, the same string `release.test.ts` already asserts, so a Dart bump forces both files to change together. When Phase 2 pins actions to SHAs, the `uses:` checks (`startsWith('subosito/')`, `startsWith('dart-lang/setup-dart')`) still work; keep them prefix-based. If Phase 2 changes the `corepack` step, update this test's expectations (it currently does not assert the corepack step).

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `corepack enable` straight after setup-node | install `corepack` from npm first on Node 25+ | Node 25 (Corepack no longer distributed; TSC vote 2025-03-19) | Required here because `.node-version` is 26 [CITED: nodejs.org docs corepack page, Socket blog on the TSC vote] |
| Separate workflow with `paths:` | changes job + job `if` | long-standing GitHub behaviour | Avoids Pending required checks |
| `actions/checkout@v4`, `setup-node@v4` | `@v7` | current latest majors | `release.yml` is on v4; `pages.yml` already v7 |

**Deprecated/outdated:** `pnpm/action-setup` v2 (stopped working with new Node versions per its README). Not used here.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `actions/checkout` on `pull_request` checks out the merge commit (`refs/pull/N/merge`), so `fetch-depth: 2` gives both parents and `HEAD^1` is the base. Logic verified on simulated merge commits locally, not on a real runner | Pattern 2, ci.yml draft | `website` would run (or skip) wrongly. Mitigation: a first-run test PR touching only a non-website file must show the website job skipped, and one touching `website/` must run it |
| A2 | `release.yml`'s `run: corepack enable` fails (or only works by accident) on a hosted runner with Node 26. Verified only that the Node 26.15.0 tarball has no corepack and a clean PATH finds none; not run on a GitHub runner | Summary, Pitfall 1, Open Question 1 | If hosted runners put another Node's corepack on PATH it might work; the explicit install in `ci.yml` is harmless either way |
| A3 | The Flutter fixtures pass on Linux with Flutter 3.41.8 (goldens made on macOS) and finish within the 60-minute job timeout on a 2 vCPU runner; 14 GB disk is enough. Not run here (no Flutter, full suite out of scope) | Pitfall 5, fixtures job | First CI run may show Linux-only diffs or timeouts; needs an iteration task |
| A4 | A `pull_request` run from a fork gets a read-only token and no secrets, and a first-time contributor's run may wait for maintainer approval by default | Public-repository portability | Only affects contributor experience; the workflow uses no secrets either way |
| A5 | The public repository's default branch is `main` | Public-repository portability | `push: branches: [main]` would not fire; adjust one line |
| A6 | The `ubuntu-24.04` image has `shasum` (Perl), `git`, `xargs`, `xz` that `check-fixtures.sh` and `flutter-action` need | fixtures job | First run would fail early with a clear message |
| A7 | Caching the Flutter SDK and pub cache (`cache: true`) is worth it; the pub cache key invalidates entirely when any `pubspec.lock` changes (no restore keys) | fixtures job | Slower runs only, not wrong results |
| A8 | `corepack` 0.36.0 keeps working with pnpm 12.x after future pnpm bumps (verified for 12.18.0 only) | ci.yml | A pnpm bump may require a corepack bump; Dependabot-style updates are out of scope |

## Open Questions (RESOLVED)

1. **Does `release.yml` need the same Corepack fix?**
   - What we know: it has `run: corepack enable` after `setup-node` with `node-version-file: .node-version` (Node 26) on five platforms, and Node 26 does not ship Corepack. [VERIFIED: .github/workflows/release.yml:40-42 `- uses: actions/setup-node@v4` with `node-version-file: .node-version`; :66 `- run: corepack enable`] The release workflow has probably never run (repository not public, no tags).
   - What's unclear: whether a hosted runner's PATH happens to supply a corepack.
   - Recommendation: CONTEXT says `release.yml` is not changed by this phase. Plan a small, separately-committed edit of `release.yml` to add the same `npm install --global corepack@0.36.0` step (it has no test depending on it: `release.test.ts` asserts `node-version-file`, `sdk: '3.11.5'` and `pnpm install --frozen-lockfile`, not the corepack line), or hand it to Phase 2, which already edits `release.yml`. Ask the coordinator which.
   - RESOLVED: superseded by the user's revision. `release.yml` gets the same pnpm setup as CI in this phase: `pnpm/action-setup` in place of the Corepack step, no Corepack anywhere (see 01-CONTEXT.md, "Revision from the user"; plan 01-01 Task 3).

2. **Should the checks become required?**
   - What we know: required status checks are repository settings, which do not travel with a squashed content move.
   - Recommendation: out of scope for `ci.yml`; Phase 4's maintainer checklist should list the four job names. Skipped website job is safe to require.
   - RESOLVED: out of this phase. Making the checks required is a maintainer step in repository settings, in Phase 4 (launch checklist), using the job names from `ci.yml`.

3. **Flutter fixtures first-run outcome.**
   - Recommendation: plan a task "push a branch, open a draft PR, fix what the Linux run shows". Keep the golden-file expectation: if a golden differs on Linux, treat it as a real finding (the scan must be deterministic), not something to paper over.
   - RESOLVED: plan 01-03 Task 2 is a blocking checkpoint where the maintainer pushes, opens the pull requests and reports the first Linux run; a Linux-only golden difference goes to `/gsd-plan-phase 1 --gaps`.

## Environment Availability

Probed on the research machine (macOS, Intel); CI itself runs on GitHub-hosted Ubuntu, so this table is about what the research could verify.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node 26 | all jobs | ✓ (downloaded 26.15.0 into a scratch folder; system Node is 24.22.2) | 26.15.0 | none needed |
| pnpm 12.18.0 | all jobs | ✓ | 12.18.0 | corepack path verified |
| Dart SDK 3.11.5 | `dart` job | ✓ (downloaded into scratch) | 3.11.5 | none needed |
| Flutter 3.41.8 | `fixtures` job | ✗ on this machine | — | not run here; see A3 |
| `gh` CLI | version lookups | ✓ | — | — |

**Missing dependencies with no fallback:** none for the plan itself.
**Missing dependencies with fallback:** Flutter locally (the fixtures job is verified by its first CI run).

## Validation Architecture

Skipped: `workflow.nyquist_validation` is `false` in `.planning/config.json`. (The structural test for `ci.yml` above is a normal unit test, not a Nyquist artefact.) How the phase is verified in practice:

| Success criterion | How to confirm |
|-------------------|----------------|
| 1. PR runs lint/types/unit tests | Open a PR; the `Lint, types and unit tests` check appears and passes |
| 2. Fixtures job fails on stale goldens | On a throwaway branch, edit a fixture's `expected/artifacts.json` or a fixture's Dart file; `Flutter fixtures` must fail; revert |
| 3. Dart helper checks | On a throwaway branch, break formatting in `analyzers/dart/lib/...`; `Dart helper` must fail |
| 4. Website job conditional | PR touching only a non-website file: `Website` shows skipped; PR touching `website/`: it runs; add a broken link to see it fail |
| 5. CI starts green | A PR with only the `ci.yml` and `ci.test.ts` addition passes every job (this PR also touches `ci.yml`, so the website job runs and must pass too) |

Local commands: `pnpm test packages/cli/test/ci.test.ts` (or `pnpm exec vitest run packages/cli/test/ci.test.ts`), `pnpm lint`, `pnpm typecheck`.

## Security Domain

`security_enforcement` is enabled (ASVS level 1). This phase adds no application code; the relevant surface is workflow security.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | no credentials used |
| V3 Session Management | no | — |
| V4 Access Control | yes | least-privilege `permissions: contents: read` at workflow level; no job asks for more |
| V5 Input Validation | partly | no `${{ github.event.* }}` text is interpolated into `run:` scripts (only `GITHUB_EVENT_NAME` read as an environment variable), avoiding script injection from PR titles or branch names |
| V6 Cryptography | no | pnpm/corepack verify package signatures; nothing hand-rolled |
| V14 Config / supply chain | yes | actions on major tags now; pinning to full SHAs is REL-03 (Phase 2). `corepack` pinned to an exact version |

### Known Threat Patterns for GitHub Actions

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Fork PR code running with secrets (`pull_request_target`) | Elevation of privilege | Use `pull_request`; no secrets; the test asserts no `secrets.`/`vars.` and exactly the `pull_request` and `push` triggers |
| Script injection via `${{ github.event.pull_request.title }}` in `run:` | Tampering | Not used; keep it that way (pass values via `env:` if ever needed) |
| Over-broad `GITHUB_TOKEN` | Elevation of privilege | `contents: read` only |
| Compromised or retagged third-party action | Tampering | Major tags for now; SHA pinning in Phase 2 (REL-03) |
| Cache poisoning from a fork PR | Tampering | Fork PR caches are not used by `main`; SDK and pub caches hold only downloaded SDK/pub packages, not build outputs trusted by releases (release.yml uses no cache) |
| Unpinned global install (`npm i -g corepack@latest`) | Tampering | Exact version `0.36.0` |

## Sources

### Primary (HIGH confidence)
- Repository files read this session: `.github/workflows/release.yml`, `.github/workflows/pages.yml`, `package.json`, `website/package.json`, `scripts/check-fixtures.sh`, `scripts/check.ts`, `scripts/build-helper.ts`, `packages/cli/test/release.test.ts`, `packages/cli/test/fixtures-flutter.test.ts` (head), `website/scripts/check-content.mjs`, `.prettierignore`, `.prettierrc.json`, `eslint.config.js`, `vitest.config.ts`, `.gitignore`, `analyzers/dart/pubspec.yaml`, `.node-version`, `.planning/config.json`
- Direct runs: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm run check` in `website/`, `pnpm run test:dart` (with and without a prior `pnpm install`) on fresh clones with Node 26.15.0 and Dart 3.11.5 and a cold pub cache; `npm install --global corepack@0.36.0` + `corepack enable` + pnpm 12.18.0 on Node 26.15.0
- `gh api repos/<action>/releases/latest` for action versions; `gh api repos/subosito/flutter-action/contents/action.yaml` (inputs, cache key `-${{ hashFiles('**/pubspec.lock') }}`)
- Flutter releases manifest (`releases_linux.json`): 3.41.8 stable, Dart 3.11.5
- nodejs.org dist index and the Node 26.15.0 tarball listing (no corepack)
- `npm view corepack` / `npm view pnpm@12.18.0`; `gsd-tools query package-legitimacy check corepack`

### Secondary (MEDIUM confidence)
- github.com/subosito/flutter-action README (via WebFetch): v2, `flutter-version`, `cache`, `pub-cache`
- github.com/actions/setup-node README (via WebFetch): v7, `node-version-file`
- github.com/pnpm/action-setup README (via gh api): supports pnpm 12
- docs.github.com GitHub-hosted runners page: public repos 4 vCPU/16 GB; private 2 vCPU/8 GB
- docs.github.com troubleshooting required status checks (via search summary): path-filtered workflows stay Pending; conditional job skips report Success

### Tertiary (LOW confidence)
- Web search on Corepack removal from Node 25 (nodejs.org corepack docs, Socket.dev TSC vote): consistent with the tarball check

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH, versions read from registries and releases
- Architecture: HIGH for check/dart/website (run on clean clones), MEDIUM for the `changes` job (simulated merge commits, not a real runner)
- Pitfalls: MEDIUM, Flutter-on-Linux items are unverified

**Research date:** 2026-12-11
**Valid until:** about 2026-12-25 (action majors and Flutter stable move fast; the pins in the draft are exact and do not drift)
