---
phase: 02-release-trust
reviewed: 2026-12-10T23:23:43Z
depth: standard
files_reviewed: 21
files_reviewed_list:
  - .github/dependabot.yml
  - .github/workflows/ci.yml
  - .github/workflows/pages.yml
  - .github/workflows/release.yml
  - CHANGELOG.md
  - CLAUDE.md
  - CONTRIBUTING.md
  - README.md
  - package.json
  - packages/cli/test/ci.test.ts
  - packages/cli/test/release.test.ts
  - packages/cli/test/workflows.test.ts
  - scripts/build-helper.ts
  - scripts/build.ts
  - scripts/bundle.ts
  - scripts/pinned-node.ts
  - scripts/third-party-notices.test.ts
  - scripts/third-party-notices.ts
  - website/package.json
  - website/src/content/docs/docs/changelog.md
  - website/src/content/docs/docs/getting-started/installation.mdx
findings:
  critical: 0
  warning: 7
  info: 5
  total: 12
status: issues_found
---

# Phase 2: Code Review Report

**Reviewed:** 2026-12-10T23:23:43Z
**Depth:** standard
**Files Reviewed:** 21
**Status:** issues_found (fixes applied: WR-01 to WR-05; WR-06 and WR-07 deferred; Info left)

## Narrative Findings (AI reviewer)

## Summary

Scope: the phase's changes outside `.planning` (21 files). The notices generator, the shared Node download and esbuild options, the pinned actions, the attestation step, the pre-release flag, and the docs.

What holds up:
- The notices script fails closed on every missing input it names (license file, package_config entry, pub root, `DART_HOME` files). It gathers both sections before it writes anything, and its output has no path, date or host name.
- Every `uses:` is a 40-character SHA with a version comment. `persist-credentials: false` is set on every checkout in `ci.yml` and `release.yml`. `id-token`/`attestations` are granted only on the release build job.
- The leak scan of the added lines found no personal paths, private names, planning ids or commit SHAs of this repository. The only SHAs are upstream action pins. `CodeCleverOG/helpwright` is the intended public name (D-06).

No finding is a blocker: nothing here produces wrong output today or exposes a secret. The concerns are in four areas:
- Where the signing token is exposed (WR-01, WR-02).
- A verification command that checks less than the docs say (WR-03).
- One unchecked assumption in the notices script (WR-04).
- Gaps in what the tests and CI actually enforce or exercise (WR-05, WR-06, WR-07).

## Warnings

### WR-01: The attestation signing token is available to every untrusted build step

**Status:** fixed: a separate `attest` job (needs: build) downloads the archives and signs them; it has no checkout and no `run:` steps, and is the only job with `id-token`/`attestations`. The build job is back to `contents: read`; `release` needs `[build, attest]`. Tests and the header comment updated.

**File:** `.github/workflows/release.yml:38-44` (permissions), `:81-84` (steps that run under them)
**Issue:** `id-token: write` and `attestations: write` are granted to the whole `build` job. That job also runs:
- `pnpm install --frozen-lockfile`, which runs dependency lifecycle scripts such as esbuild's postinstall;
- `pnpm build`, which downloads and runs a Node tarball;
- `pnpm notices`, which runs `dart pub get` and esbuild;
- the freshly built binaries themselves.

Any one of these can read `ACTIONS_ID_TOKEN_REQUEST_URL`/`ACTIONS_ID_TOKEN_REQUEST_TOKEN` from the environment and request an OIDC token. With that token it can sign provenance for arbitrary bytes under `CodeCleverOG/helpwright/.github/workflows/release.yml@refs/tags/v*`, the same identity the docs tell users to trust. SLSA build level 3 requires provenance generation to be isolated from the build steps for this reason. The plan's threat model records this as accepted, but nothing in the workflow limits it.
**Fix:** Move signing into its own job that runs no repository or dependency code:
```yaml
  build:
    permissions:
      contents: read          # no id-token, no attestations
    steps:
      # ...build, notices, Pack, upload-artifact (unchanged)...

  attest:
    needs: build
    runs-on: ubuntu-24.04
    permissions:
      id-token: write
      attestations: write
      actions: read
    steps:
      - uses: actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333 # v8.0.2
        with: { path: release, merge-multiple: true }
      - uses: actions/attest@1e69f48acb82d1966a394da916b4c1698aa569d6 # v4.2.2
        with:
          subject-path: release/helpwright-*

  release:
    needs: attest
```
The signer workflow and ref stay the same, so `gh attestation verify` is unaffected. Update `release.test.ts` (`gives only the build job the token…`) to assert the token sits on the `attest` job, and that this job has no `checkout` and no `run:` steps.

### WR-02: pages.yml gives its build job deploy rights and leaves the token in .git/config

**Status:** fixed: workflow default `contents: read`, `pages`/`id-token` on the deploy job only, `persist-credentials: false` on the checkout. workflows.test.ts now checks every checkout in every workflow, and the Pages permissions.

**File:** `.github/workflows/pages.yml:12-15`, `:25`
**Issue:** The `pages: write` and `id-token: write` permissions are set at workflow level, so the `build` job holds them too. That job runs `withastro/action`, which installs and runs the website's npm dependencies and Astro build. A compromised website dependency can mint an OIDC token and call the Pages deployment API directly, without going through the `deploy` job and its `github-pages` environment.

Also, the `actions/checkout` on line 25 has no `persist-credentials: false`, unlike every other checkout this phase touched. The checkout-credentials test (`ci.test.ts:132`, `release.test.ts` "checks out without leaving the token") covers `ci.yml` and `release.yml` only, so nothing catches it.

This phase edited the file to pin its actions, and 02-02-SUMMARY records the permissions as accepted, but it is the same "signing token next to untrusted code" pattern WR-01 describes.
**Fix:**
```yaml
permissions:
  contents: read

jobs:
  build:
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      # ...
  deploy:
    needs: build
    permissions:
      pages: write
      id-token: write
```
Extend the credentials test to iterate over every file in `.github/workflows/`.

### WR-03: The documented verify command checks less than the docs promise

**Status:** fixed: README, the installation page and CHANGELOG (and its website copy, via `pnpm sync`) give the command with `--signer-workflow CodeCleverOG/helpwright/.github/workflows/release.yml`, say it proves Helpwright's release workflow built the file, and show `--source-ref refs/tags/v0.2.0` to check the version.

**File:** `README.md:343`, `README.md:481-484`, `website/src/content/docs/docs/getting-started/installation.mdx:57-60`, `CHANGELOG.md:16` (and its copy in `website/src/content/docs/docs/changelog.md`)
**Issue:** The docs say that a pass with `gh attestation verify <archive> --repo CodeCleverOG/helpwright` means "Helpwright's release workflow, in this repository, built the file from the tagged code". `--repo` only checks that the signing certificate came from a workflow in that repository: any workflow, on any ref.

Today this is true only because no other workflow in the repository has `attestations: write`. One more workflow, or a `workflow_dispatch` on `release.yml`, breaks the guarantee with no change to the docs.

The archive names carry no version, so the command also passes for an older release's archive. A user offered a stale archive under the latest name gets a pass and no hint that it is the wrong version.
**Fix:** Document the stricter command, which proves exactly what the text claims:
```bash
gh attestation verify helpwright-macos-arm64.tar.gz \
  --repo CodeCleverOG/helpwright \
  --signer-workflow CodeCleverOG/helpwright/.github/workflows/release.yml \
  --source-ref refs/tags/v0.2.0
```
Then say that `--source-ref` ties the archive to the version you meant to download. If the short form stays, reword the claim to "built by a GitHub Actions workflow in this repository".

### WR-04: The Dart SDK notice and the `dart` that resolves and builds the helper are never checked to be the same SDK

**Status:** fixed: `checkSameDart` stops the notices, naming both versions, when `dart --version` differs from `DART_HOME/version`; unit tests cover a match, a mismatch from a fake `version` file, a prefix version and unparseable output.

**File:** `scripts/third-party-notices.ts:265-293`, `:347-357`; `scripts/build-helper.ts:29-33`, `:68-69`
**Issue:** These come from two different places:
- `helperSection()` runs `dart pub get` and `dart pub deps --json`, and `buildHelper()` compiles the helper with `dart compile exe`, all through whatever `dart` is first on `PATH`.
- The runtime notice and the source link come only from `DART_HOME/version` and `DART_HOME/LICENSE`.

The doc comment at line 261 says "No other `dart` is looked for", but the `dart` that actually resolves the packages and compiles the helper is a different one. Nothing checks they agree.

On CI and release runners `dart-lang/setup-dart` happens to set both. Locally, `DART_HOME` can easily point at an old standalone SDK while `PATH` has Flutter's `dart`. The file then names the wrong runtime version and links to the wrong SDK source tag. That is a wrong fact rather than a gap, against the script's own "gap, never a guess" rule (D-04).
**Fix:** After `parsePubDeps`, check that the `dart` being run is the `DART_HOME` SDK, and stop if not:
```ts
const sdk = dartSdkNotice(process.env.DART_HOME);
const running = dart(['--version'], { stdio: ['ignore', 'pipe', 'pipe'] });
if (!running.includes(`Dart SDK version: ${sdk.version} `)) {
  throw new Error(
    `dart on PATH is not the SDK in DART_HOME (${sdk.version}): ${running.trim()}`,
  );
}
```
Alternatively, run `join(DART_HOME, 'bin', 'dart')` for every Dart call. Add a unit test with a fake `version` file that disagrees.

### WR-05: The pin test skips workflows named `*.yaml`

**Status:** fixed: `/\.ya?ml$/`. Composite actions are not scanned: `.github/actions/` does not exist.

**File:** `packages/cli/test/workflows.test.ts:13-15`
**Issue:** `workflowFiles` keeps only names ending in `.yml`. GitHub runs `.github/workflows/*.yaml` as well. A future `nightly.yaml` with `uses: some/action@main` would skip every pin check, the one-ref-per-action check and the parsed-vs-raw check, and the suite would stay green. That defeats the REL-03 guarantee that every action in every workflow is pinned. Local composite actions (`.github/actions/*/action.y{a,}ml`), which can also contain `uses:`, are not scanned either.
**Fix:**
```ts
const workflowFiles = readdirSync(join(root, '.github/workflows'))
  .filter((name) => /\.ya?ml$/.test(name))
  .sort();
```
Also add a test that fails if `.github/actions/` exists and is not scanned. Alternatively, scan it the same way.

### WR-06: The release path's new code first runs on macOS and Windows at release time

**Status:** deferred: proven by the first release in Phase 4.

**File:** `.github/workflows/ci.yml:92-93`, `.github/workflows/release.yml:84`, `:111-135`
**Issue:** D-03 says "a broken notices step fails a pull request, not a release". CI runs `pnpm notices` only on `ubuntu-24.04`, but the release runs it on macOS arm64, macOS x64, Linux arm64 and Windows too. Code that runs only on those platforms has never executed:
- `dart(...)` through `shell: true` on Windows, with the JSON piped back;
- `fileURLToPath` on Windows `file:///C:/...` pub-cache URIs;
- the Node LICENSE inside the Windows zip, extracted by `System32\tar.exe`.

Three action changes are also exercised nowhere before a tag:
- `actions/upload-artifact` v4 → v7 and `actions/download-artifact` v4 → v8 (three and four majors, not used in `ci.yml`);
- the new `actions/attest` step.

With `fail-fast: false`, a Windows-only failure leaves a tag pushed, four platforms built, and no release published. The fix then needs a re-tag or a re-run, which is exactly the outcome D-03 meant to avoid.
**Fix:** Add a small cross-platform CI job (`strategy.matrix.os: [macos-15, windows-2022]`) that runs setup-dart, `pnpm install --frozen-lockfile` and `pnpm notices`. Give `release.yml` a `workflow_dispatch` dry run that builds and uploads but skips `attest` and `release`. Guard those steps with `if: github.event_name == 'push'`: that is keyed on the trigger, not on availability, so D-15's "never skipped for a tag" still holds. Then try the artifact v7/v8 round trip once before Phase 4.

### WR-07: The release resolves Dart packages without enforcing pubspec.lock

**Status:** fixed: `dart pub get --enforce-lockfile` in `scripts/build-helper.ts` and `scripts/third-party-notices.ts` (a pub flag since Dart 2.19); proven by the CI run that builds the helper and runs `pnpm notices`.

**File:** `scripts/third-party-notices.ts:348`, `scripts/build-helper.ts:68`
**Issue:** On the npm side, the release uses `pnpm install --frozen-lockfile`. On the Dart side, both the helper build and the notices run a plain `dart pub get`, which re-resolves silently if `pubspec.lock` no longer satisfies `pubspec.yaml` (for example, a pubspec edit committed without its lock, or an SDK constraint change). The attested release would then contain package versions that are not in the committed lockfile. The notices would match that binary, but not the repository state the attestation points at.

`helperSection` adds a second unguarded `pub get` in the release path.
**Fix:** Use `dart pub get --enforce-lockfile` in both places (or only when `process.env.CI` is set, if local workflows need the plain form), so a stale lock stops the build with pub's own error.

## Info

### IN-01: `pnpm check:full` no longer matches "the release build"

**Status:** not fixed: adding `pnpm notices` to `check:full` makes every maintainer's `check:full` need `DART_HOME` (and, after WR-04, the same `dart` first on `PATH`); choose that or the CLAUDE.md rewording.

**File:** `scripts/check.ts:77`, `CONTRIBUTING.md` (Releasing, step 1), `CLAUDE.md` (Commands table: "Everything, plus the release build")
**Issue:** `--full` adds only `pnpm build`. The release build now also runs `pnpm notices`, so a maintainer following "run `pnpm check:full` before tagging" never runs the step most likely to fail on their platform. That is a missing license file after a dependency bump. Note: CI covers it on Linux.
**Fix:** Add `{ name: 'notices', command: 'pnpm notices' }` after `build` when `full` is set. Alternatively, change the CLAUDE.md wording.

### IN-02: "Every release archive" also covers archives built before this change

**Status:** not fixed (Info, left by decision).

**File:** `README.md:343`, `website/src/content/docs/docs/getting-started/installation.mdx:54`
**Issue:** The 0.1.0 archives, if published, have neither an attestation nor the notice files, and `HELPWRIGHT_VERSION=0.1.0` is still the documented example two paragraphs away.
**Fix:** "Every release archive from 0.2.0 on…". Alternatively, confirm that 0.1.0 is never published in the public repository.

### IN-03: The pre-release rule leaves the final version's notes partial

**Status:** not fixed (Info, left by decision).

**File:** `CONTRIBUTING.md:43-45`, `.github/workflows/release.yml:141-144`
**Issue:** Each pre-release gets "a dated section of its own", built from `## Unreleased`. When `0.2.0` follows `0.2.0-beta.1`, the awk extraction publishes only the changes since the beta. Users upgrading from 0.1.0 see release notes that leave out most of 0.2.0.
**Fix:** Say in CONTRIBUTING that the final version's section repeats, or rolls up, its pre-releases' entries.

### IN-04: The Node cache is trusted on the binary alone

**Status:** not fixed (Info, left by decision).

**File:** `scripts/pinned-node.ts:29`, `:34-42`
**Issue:**
- `pinnedNodeDir()` returns the cached folder as soon as `bin/node` exists. After an interrupted extraction, `nodeNotice` then fails with "no license file found for Node.js" rather than re-downloading.
- The tarball is checked only against `SHASUMS256.txt` from the same origin, which is not verified against the Node release signing keys. This was moved unchanged, but it now feeds an attested release.

**Fix:** Treat the cache as valid only when both `nodeBinary(dir)` and `join(dir, 'LICENSE')` exist. Consider verifying `SHASUMS256.txt.sig` against pinned Node release keys.

### IN-05: The license-file match can include code and miss symlinks

**Status:** not fixed (Info, left by decision).

**File:** `scripts/third-party-notices.ts:74`, `:88`
**Issue:**
- `LICENSE_FILE` accepts any extension, so a source file such as `license.js`, `notice.ts` or `license.d.ts` in a package root would be copied into THIRD-PARTY-NOTICES as license text.
- `e.isFile()` is false for a symlinked `LICENSE`. That package then fails with "no license file found", or silently loses that file if it has another license file.

**Fix:** Exclude code extensions, for example `/^(licen[cs]e|copying|notice)([.-](?!(?:[cm]?[jt]sx?|d\.ts|dart)$).*)?$/i`. Use `statSync(join(dir, e.name)).isFile()` so symlinks are followed.

---

_Reviewed: 2026-12-10T23:23:43Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
