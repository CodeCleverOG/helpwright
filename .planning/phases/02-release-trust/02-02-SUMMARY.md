---
phase: 02-release-trust
plan: 02
subsystem: release-workflows
tags: [github-actions, supply-chain, attestation, dependabot, semver]
requires: []
provides:
  - every workflow action pinned to a commit with its version
  - build attestation for every release archive
  - pre-release publishing that the install scripts skip
  - the written versioning rules
affects: [release workflow, CI, CONTRIBUTING.md, website engines]
key-files:
  created:
    - .github/dependabot.yml
    - packages/cli/test/workflows.test.ts
  modified:
    - .github/workflows/ci.yml
    - .github/workflows/release.yml
    - .github/workflows/pages.yml
    - packages/cli/test/release.test.ts
    - CONTRIBUTING.md
    - website/package.json
status: complete
commits: 4
actuals:
  tokens: 4400
  tasks: 3
  commits: 4
---

# Phase 2 Plan 02: Pinned actions, attestation and pre-releases Summary

Every action in the three workflows is an exact upstream commit, each release archive is attested by the job that built it, a version with a hyphen is published as a GitHub pre-release, and CONTRIBUTING.md says what each version number promises.

## What was built

1. **Pins and Dependabot.**
   - All `uses:` lines in `ci.yml`, `release.yml` and `pages.yml` read `owner/repo@<40-hex> # vX.Y.Z`.
   - `release.yml` moved from the v4 actions to the same checkout and setup-node as `ci.yml`, to upload-artifact v7 and to download-artifact v8.
   - `.github/dependabot.yml` checks `github-actions` weekly and groups every update into one pull request.
   - `workflows.test.ts` reads each workflow as raw text (a YAML parser drops the version comments). It fails on a tag, a branch, a short SHA, a quoted value, a missing or short version comment, or two refs for one action. It also checks the raw scan against the parsed steps and the shape of the Dependabot file.
2. **Attestation.**
   - The build job has its own permissions: `contents: read`, `id-token: write`, `attestations: write`. No other place in the file grants the last two.
   - `actions/attest` runs after Pack and before the upload, with the upload's archive glob and no `if:` guard, so a release is never published without an attestation.
   - Both checkouts have `persist-credentials: false`.
3. **Pre-releases.**
   - "Create the release" sets `--prerelease=true` when the version from the tag has a `-`, else `--prerelease=false`.
   - The version-check step needed no change: tests run it for a pre-release version and it passes, and it fails for the final version's section only, a wrong tag and an unreleased heading.
4. **Docs.**
   - A "Versioning" section in CONTRIBUTING.md (what a minor and a patch mean before 1.0, what counts as breaking, scan-output changes in the changelog, `schema_version`, the Unreleased line, when 1.0 comes, pre-releases).
   - The Releasing steps cover a pre-release version.
   - `website/package.json` engines.node is `>=26`.

## Pins used

| Action | Version |
|---|---|
| actions/checkout | v7.0.1 |
| actions/setup-node | v7.2.0 |
| pnpm/action-setup | v6.1.1 |
| subosito/flutter-action | v2.23.0 |
| dart-lang/setup-dart | v1.8.2 |
| actions/upload-artifact | v7.0.2 |
| actions/download-artifact | v8.0.2 |
| actions/deploy-pages | v5.0.1 |
| withastro/action | v6.1.4 |
| actions/attest | v4.2.2 |

`gh api repos/<repo>/releases/latest` returned exactly these tags for all ten actions, so none is newer than the planned table, and no new major appeared. The SHA check (each SHA against the commit its tag points to, annotated tags dereferenced) printed `pins ok: 10`.

## Tests

- New `workflows.test.ts`: 6 tests.
- `release.test.ts`: 3 attestation tests, 3 tests of the publish step, 4 tests of the version-check step (10 new, 29 in the file).
- The attestation and publish tests failed before their workflow edits (red), then passed. The version-check tests passed on first run, which is the proof that the step already handles a pre-release version.
- Full unit suite: 37 files passed, 4 skipped (the fixture and Dart tests, which need Flutter); 1369 tests passed, 108 skipped. ESLint, Prettier and `tsc` are clean.

## Deviations from Plan

None in the work itself. Environment notes:

- The worktree had no `node_modules`, so the main checkout's three `node_modules` folders were symlinked (not committed). Tools were run from `./node_modules/.bin` and temporary folders went under the session scratchpad, not inside the repository, so nothing was written through the symlinks.
- `pnpm check` was not run (it needs Flutter); `eslint`, `prettier --check`, `tsc` and `vitest run` were run directly instead.

## Not provable here

`release.yml` runs only on a version tag, so the attestation step and the pre-release flag are covered by structure tests and runs of the shell steps with a fake `gh`. The attestation itself, and `gh attestation verify`, are proven by the first public release (Phase 4). Attestations also need a public repository or a plan that offers them.

## Known Stubs

None.

## Threat Flags

None beyond the plan's threat model. Two items stay accepted as written there: code in the build job runs while it holds the signing token, and `pages.yml` still grants its write permissions at workflow level.

## Self-Check: PASSED

- Created files exist: `.github/dependabot.yml`, `packages/cli/test/workflows.test.ts`.
- Four task commits are in the branch history.
- The leak scan (personal paths, planning ids, `.planning`) over the changed public files prints nothing.
