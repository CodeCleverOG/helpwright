---
phase: 02-release-trust
verified: 2026-12-11T05:00:00Z
status: passed
score: 4/4 must-haves verified
covered_files:
  - .github/dependabot.yml
  - .github/workflows/ci.yml
  - .github/workflows/pages.yml
  - .github/workflows/release.yml
  - .planning/phases/02-release-trust/02-01-PLAN.md
  - .planning/phases/02-release-trust/02-01-SUMMARY.md
  - .planning/phases/02-release-trust/02-02-PLAN.md
  - .planning/phases/02-release-trust/02-02-SUMMARY.md
  - .planning/phases/02-release-trust/02-03-PLAN.md
  - .planning/phases/02-release-trust/02-03-SUMMARY.md
  - CHANGELOG.md
  - CONTRIBUTING.md
  - README.md
  - packages/cli/test/ci.test.ts
  - packages/cli/test/release.test.ts
  - packages/cli/test/workflows.test.ts
  - scripts/build-helper.ts
  - scripts/bundle.ts
  - scripts/pinned-node.ts
  - scripts/third-party-notices.ts
  - website/src/content/docs/docs/getting-started/installation.mdx
covered_digest: "v3:sha256:d1d1e61da563bc0cda62d27ee0b500240d29c0b8b6734fcb82c6380c2fa7275d"
behavior_unverified: 0
overrides_applied: 0
deferred:
  - truth: "The release workflow has run on a real tag: attestations are created and `gh attestation verify` succeeds on a downloaded archive"
    addressed_in: "Phase 4"
    evidence: "Phase 4 success criterion 5: 'gh attestation verify succeeds on an archive downloaded from that release, which proves Phase 2's attestations end to end.' Phase 2 criterion 2 says the same."
  - truth: "`pnpm notices`, the artifact v7/v8 round trip and the Pack step run on macOS and Windows (review WR-06)"
    addressed_in: "Phase 4"
    evidence: "Phase 4 success criterion 4: pushing the v0.1.0 tag publishes archives for all five platforms. The first run of release.yml is the first run on macOS and Windows."
human_verification:
  - test: "Read the generated THIRD-PARTY-NOTICES once (take it from the Dart helper CI run, or run `pnpm notices` on a machine with Dart and DART_HOME set) and the Dart SDK entry's note"
    expected: "Every package named in the notices step output has an entry with real licence text. The Dart SDK entry's note about runtime third-party code not listed one by one (decision D-17) is acceptable for a public release."
    why_human: "The generator has never been run here (no Dart). CI prints only the names of what it wrote, not the file's text. Whether an SDK-level entry plus a stated limit satisfies 'every third-party component bundled in the binaries' for the Dart runtime is a maintainer's call."
---

# Phase 2: Release trust Verification Report

**Phase Goal:** Anyone who downloads a release can see what is bundled in the binaries and check that this repository's release workflow built them.
**Verified:** 2026-12-11
**Status:** passed (maintainer sign-off)
**Re-verification:** No, initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | `THIRD-PARTY-NOTICES` lists every third-party component bundled in both binaries with its licence, and a reader can match any bundled dependency to an entry | VERIFIED (one human item) | `scripts/third-party-notices.ts` builds the CLI section from esbuild's metafile (bundled packages only), plus the pinned Node.js `LICENSE`. It builds the helper section from the non-dev closure of `analyzers/dart/pubspec.yaml` (analyzer, crypto, path) and adds the Dart SDK `LICENSE`. A missing licence stops it with the package's name. The unit tests in `scripts/third-party-notices.test.ts` pass, including the real bundle as the tracer. The real run on CI (run 48673847496, "Dart helper" job, after the `--enforce-lockfile` and `checkSameDart` changes) printed `notices: helpwright: yaml 2.9.1, zod 4.6.7, Node.js 26.13.0` and `notices: helpwright_dart_helper: ` followed by the 18 Dart packages and `Dart SDK 3.11.5`. The Dart package list matches what the helper's pubspec pulls in, with no `test`, `lints` or `shelf`. See the human item for the Dart runtime's own bundled code. |
| 2 | The release workflow creates a GitHub build attestation for every archive, and the docs show the `gh attestation verify` command | VERIFIED (scoped by roadmap) | `release.yml` has an `attest` job with `needs: build`. It has no checkout and no `run:` steps, and it is the only job with `id-token: write` and `attestations: write`. It downloads all archives and runs `actions/attest@1e69f48a... # v4.2.2` with `subject-path: release/helpwright-*` and no `if:` guard. `release` has `needs: [build, attest]`. `release.test.ts` asserts all of this and passes. README (lines 343 and 478-492) and the installation page show `gh attestation verify ... --repo ... --signer-workflow ...release.yml` and `--source-ref refs/tags/v...`. The end-to-end check on a real release is Phase 4 by design. |
| 3 | Every `uses:` line in every workflow names a full 40-character commit SHA with its version in a comment | VERIFIED | A grep over `.github/workflows/*.yml` found 27 `uses:` lines (ci 15, release 9, pages 3) and 0 that fail `owner/repo@<40 hex> # vX.Y.Z`. `workflows.test.ts` scans `/\.ya?ml$/` files (WR-05 fix), and passes. `.github/dependabot.yml` groups weekly `github-actions` updates. No local composite actions exist. |
| 4 | `CONTRIBUTING.md` has a "Versioning" section with the REL-04 rules, user-visible PRs add a line under `## Unreleased`, and a pre-release tag is published as a GitHub pre-release | VERIFIED | `CONTRIBUTING.md` line 36 onward covers semver before 1.0, what counts as breaking, scan-output changes in the changelog, `schema_version`, the Unreleased line, the 1.0 rule and pre-releases. `release.yml` "Create the release" sets `--prerelease=true` when the version has a `-`. `install.sh` fetches `releases/latest/download`, which GitHub does not point at pre-releases, and `HELPWRIGHT_VERSION` installs one on purpose. `release.test.ts` runs the step with a fake `gh` and runs the version-check step with a pre-release version. |

**Score:** 4/4 truths verified (0 behavior-unverified)

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | Attestation created on a real tag and checked with `gh attestation verify` | Phase 4 | Phase 4 criterion 5 |
| 2 | Release workflow's first run on macOS and Windows (notices, artifact v7/v8, attest), review WR-06 | Phase 4 | Phase 4 criterion 4 |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `scripts/third-party-notices.ts` | notices generator | VERIFIED | Substantive and wired: `package.json` has `"notices"`, `ci.yml` and `release.yml` call `pnpm notices`. It has `checkSameDart` and `--enforce-lockfile`. |
| `scripts/pinned-node.ts`, `scripts/bundle.ts` | shared Node download and esbuild options | VERIFIED | Imported by `build.ts` and the notices script. |
| `.github/workflows/release.yml` | notices in archives, attest job, pre-release flag | VERIFIED | `cp LICENSE NOTICE dist/THIRD-PARTY-NOTICES` in Pack; the three jobs above. |
| `.github/workflows/ci.yml` | Dart job runs `pnpm notices` | VERIFIED | Order: install, `test:dart`, `notices`. |
| `.github/workflows/pages.yml` | pinned; token not left behind; deploy rights on the deploy job only | VERIFIED | WR-02 fixed. |
| `.github/dependabot.yml` | weekly grouped action updates | VERIFIED | |
| `packages/cli/test/{workflows,release,ci}.test.ts` | structure tests | VERIFIED | 118 tests pass across these three files and `third-party-notices.test.ts`. |
| `CONTRIBUTING.md`, `README.md`, installation page, `CHANGELOG.md` | docs | VERIFIED | Content read, see truths 2 and 4. |

### Key Link Verification

| From | To | Status | Details |
|------|----|--------|---------|
| `release.yml` build | `pnpm notices` then Pack with `cp` | WIRED | Step order is tested; a missing file fails Pack. |
| `release.yml` build | `attest` | WIRED | Through `upload-artifact` and `download-artifact` with `merge-multiple`. |
| `attest` | `release` | WIRED | `needs: [build, attest]`. |
| `ci.yml` dart job | notices | WIRED | Proven on CI: the log shows `Run pnpm notices`. |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Workflow, release, CI and notices tests | `pnpm vitest run` on the 4 files | 118 passed | PASS |
| Lint and types | `pnpm lint`, `pnpm typecheck` | exit 0 | PASS |
| Pins | grep for any `uses:` not matching 40 hex plus `# vX.Y.Z` | 0 of 27 | PASS |
| CI after review fixes | `gh run view 48673847496` | all 5 jobs success; the code outside `.planning` has not changed since, so CI covers the current code. | PASS |
| CI on the phase's main code | run 48669091961 | success | PASS |

An earlier `pnpm lint` run reported 23 problems and two later runs passed with exit 0. The working tree had changed in between: `.claude/` was untracked at the start and was gone by the end. That points at the untracked `.claude/` folder. It is not a phase finding.

### Probe Execution

Step 7c: SKIPPED (the phase declares no `probe-*.sh`).

### Requirements Coverage

| Requirement | Source Plan | Status | Evidence |
|-------------|-------------|--------|----------|
| REL-01 | 02-01, 02-03 | SATISFIED (see human item) | Truth 1 |
| REL-02 | 02-02, 02-03 | SATISFIED structurally; end-to-end deferred to Phase 4 | Truth 2 |
| REL-03 | 02-02 | SATISFIED | Truth 3 |
| REL-04 | 02-02 | SATISFIED | Truth 4 |

No orphaned requirements. `REQUIREMENTS.md` still shows REL-01 to REL-04 as Pending, and the roadmap shows the phase as Planned, 0/3. These are bookkeeping for the orchestrator to update.

### Anti-Patterns Found

None. There are no TBD, FIXME or XXX markers in the files changed by this phase. Review findings WR-01 to WR-05 and WR-07 are fixed in the code (separate `attest` job, Pages permissions, `--signer-workflow` docs, `checkSameDart`, `.ya?ml` scan, `--enforce-lockfile`). WR-06 is deferred to Phase 4. IN-01 to IN-05 are Info items left by decision; IN-01 means `pnpm check:full` still does not run `pnpm notices`.

### Human Verification Required

1. **Read the generated notices and accept the Dart runtime limit.**
   **Test:** Open a generated `THIRD-PARTY-NOTICES` (run `pnpm notices` with Dart and `DART_HOME` set, or read it in the first release archive). Check one npm entry, one Dart package entry, the Node.js entry and the Dart SDK entry with its note.
   **Expected:** Each has real licence text. The Dart SDK entry says the compiled runtime holds third-party code listed in the SDK source (D-17), and you accept that as meeting "every third-party component bundled".
   **Why human:** The script has never run on this machine and CI shows names, not text. Whether one entry for the Dart runtime is enough is a judgement call.

### Gaps Summary

No gaps. All four roadmap success criteria hold in the code and the tests. The two end-to-end checks (a real attestation, and the first release run on macOS and Windows) are Phase 4 criteria by design and are listed as deferred. The status is `human_needed` only for the generated notices' text and the accepted Dart runtime limit.

---

_Verified: 2026-12-11_
_Verifier: Claude (gsd-verifier)_

## Maintainer Sign-off

2026-12-11: the human item is closed. The maintainer accepted the Dart SDK entry, with its note and link to Dart's own notices, as the record of the Dart runtime's bundled code (D-17). The deferred items stay with Phase 4.
