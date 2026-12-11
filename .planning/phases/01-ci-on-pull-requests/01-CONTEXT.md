# Phase 1: CI on pull requests - Context

**Gathered:** 2026-12-11
**Status:** Ready for planning

<domain>
## Phase Boundary

A GitHub Actions workflow that checks every pull request (and every push to `main`): lint, type checks and unit tests; the Flutter fixture tests (golden artifacts); the Dart helper's own checks; and the website's build, content and link checks when `website/` changes. Covers CI-01 to CI-04. It does not change the release workflow (`release.yml`) or the website deploy (`pages.yml`), except where they must stay consistent with the new workflow.

</domain>

<decisions>
## Implementation Decisions

### Workflow shape (infrastructure phase: defaults chosen, no discussion)
- One new workflow file, `.github/workflows/ci.yml`, triggered on `pull_request` and on `push` to `main`, with `permissions: contents: read` and a `concurrency` group that cancels superseded runs of the same branch.
- Separate jobs so each check shows on its own line in the PR: `check` (lint, typecheck, unit tests), `fixtures` (Flutter fixture tests), `dart` (the helper's tests), `website` (build, content and link checks).
- Linux runners (`ubuntu-latest` or the same Ubuntu as `release.yml`) for all jobs; a Windows or macOS test run is out of scope for this phase.
- Node from `.node-version` via `actions/setup-node`, pnpm through `corepack enable`, `pnpm install --frozen-lockfile`, as `release.yml` does.
- The commands are the repository's own scripts, never re-implemented in YAML: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:fixtures`, `pnpm test:dart`; the website job runs `pnpm install --frozen-lockfile` and `pnpm run check` inside `website/`.
- Flutter is pinned to the version the helper and fixtures are built against (Flutter 3.41.8, whose Dart SDK is 3.11.5, as noted in `release.yml`). The `dart` job may use `dart-lang/setup-dart` with SDK 3.11.5, as `release.yml` does.
- The `website` job runs only when `website/` changed (a `paths` filter or a changes-detection step), and is reported as skipped or passed otherwise, so a PR that doesn't touch the website isn't blocked.
- Action versions follow `release.yml`'s current style (major tags). Pinning every action to a commit SHA is REL-03, in Phase 2.

### Revision from the user (2026-12-11, after research)
- pnpm comes from `pnpm/action-setup` (current major, `@v6`), placed after `actions/setup-node` and before `pnpm install`, with no `version:` input: the only pin is `packageManager` in `package.json` (`website/package.json` for the website job, through `package_json_file`). This replaces "pnpm through `corepack enable`" above, in `ci.yml` and in `release.yml`. No workflow mentions Corepack.
- The docs drop `corepack enable` in this phase (CONTRIBUTING.md, README.md, CLAUDE.md, website/README.md, and the codebase map): they say Node 26 and pnpm 10 or later, which switches itself to the version `package.json` pins (pnpm's default `pmOnFail: download`, formerly `managePackageManagerVersions: true`).

### Planning amendments (after the plan check)
- Runners are pinned to `ubuntu-24.04` (today's `ubuntu-latest`) instead of following `ubuntu-latest`, so an image change never alters CI silently. `release.yml` keeps `ubuntu-22.04` for its Linux builds, which target older systems.
- The website filter diffs `HEAD^1 HEAD`. On `pull_request`, `actions/checkout` checks out the test merge commit, whose first parent is the base branch, so that diff is the whole pull request, not just its last commit. On a push to `main` the website job always runs. The first real run (01-03) confirms this.

### Claude's Discretion
- Exact job names, caching (pnpm store, pub cache, Flutter), timeouts, and whether path filtering uses `on.pull_request.paths` in a separate workflow or a changes-detection job.
- Whether a test checks `ci.yml` (as `release.test.ts` checks `release.yml`), e.g. that it runs the same scripts.

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `.github/workflows/release.yml`: setup-node with `.node-version`, `corepack enable`, `pnpm install --frozen-lockfile`, `dart-lang/setup-dart` with SDK 3.11.5.
- `.github/workflows/pages.yml`: the website's install and build in `website/`.
- `package.json` scripts: `lint`, `typecheck`, `test`, `test:fixtures` (builds the helper, runs `scripts/check-fixtures.sh`, then the Flutter tests with `HELPWRIGHT_FLUTTER_TESTS=1`), `test:dart`, `check`, `check:full`.
- `website/package.json` script `check`: `astro check`, build, link check, content check.

### Established Patterns
- Workflows explain themselves in a header comment and keep commands in the repository's scripts.
- `packages/cli/test/release.test.ts` reads `release.yml` and checks it against the install scripts.

### Integration Points
- `.github/workflows/` (new `ci.yml`); possibly `packages/cli/test/` for a workflow test; `CONTRIBUTING.md` may mention that CI runs these checks (Phase 3 covers contributor docs).

</code_context>

<specifics>
## Specific Ideas

- `website/scripts/check-content.mjs` looks for the private patterns in a test file that isn't in this repository and prints "skipped the private patterns"; CI must pass with that skip.
- A PR with no changes of its own must pass every job, so CI starts green.

</specifics>

<deferred>
## Deferred Ideas

- Windows and macOS test runs (the concerns list notes no Windows test run).
- Pinning actions to commit SHAs (Phase 2, REL-03).

</deferred>
