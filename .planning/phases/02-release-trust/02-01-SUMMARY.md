---
phase: 02-release-trust
plan: 01
subsystem: infra
tags: [license-notices, esbuild-metafile, dart-pub-deps, node-sea, release]
status: complete

requires:
  - phase: 01
    provides: the build scripts (build.ts, build-helper.ts) and the test setup this plan reuses
provides:
  - "scripts/third-party-notices.ts and `pnpm notices`: writes dist/THIRD-PARTY-NOTICES for both release programs"
  - "scripts/pinned-node.ts and scripts/bundle.ts: the pinned Node download and the esbuild options, shared by build.ts and the notices script"
affects: [02-03 (runs pnpm notices in CI and the release build, packs the file in every archive)]

actuals:
  tokens: 12900
  tasks: 2
  commits: 2

tech-stack:
  added: []
  patterns:
    - "Pure, exported functions with I/O only in a main guarded by import.meta.main (as build-helper.ts)"
    - "A missing input stops the script with the name of what is missing, before anything is written"

key-files:
  created:
    - scripts/pinned-node.ts
    - scripts/bundle.ts
    - scripts/third-party-notices.ts
    - scripts/third-party-notices.test.ts
  modified:
    - scripts/build.ts
    - scripts/build-helper.ts
    - package.json
    - CLAUDE.md

key-decisions:
  - "The Dart SDK and the pinned Node.js entries come last in their sections; Dart packages state no license identifier (pub packages declare none), npm packages only the string their package.json holds"
  - "DART_HOME is the only source of the Dart SDK folder: no fallback to a dart found on PATH (Flutter's bin/dart is a wrapper)"
  - "A package folder reached twice under the same name and version (pnpm peer-dependency variants) is listed once"

requirements-completed: [REL-01]

coverage:
  - id: D1
    description: "pnpm notices generator: helpwright section from the real esbuild bundle (yaml, zod) plus the pinned Node.js LICENSE"
    requirement: REL-01
    verification:
      - kind: unit
        ref: "scripts/third-party-notices.test.ts#the helpwright section from the real bundle"
        status: pass
    human_judgment: false
  - id: D2
    description: "helpwright_dart_helper section: non-dev closure from dart pub deps, license files via package_config.json, Dart SDK from DART_HOME with the known-limit note and link"
    requirement: REL-01
    verification:
      - kind: unit
        ref: "scripts/third-party-notices.test.ts#the helper section end to end"
        status: pass
    human_judgment: false
  - id: D3
    description: "Any missing license, package, root entry or SDK file stops the script with a name; same inputs give the same bytes"
    requirement: REL-01
    verification:
      - kind: unit
        ref: "scripts/third-party-notices.test.ts#licenseTexts, nonDevClosure, dartPackageNotices, dartSdkNotice, renderNotices"
        status: pass
    human_judgment: false
  - id: D4
    description: "The generator running for real, with Dart and the Node download (not possible on this machine)"
    requirement: REL-01
    verification: []
    human_judgment: true
    rationale: "pnpm notices needs a Dart SDK and downloads the pinned Node; the first CI run (plan 02-03) is its test"

duration: 25min
completed: 2026-12-11
commits: 2
---

# Phase 02 Plan 01: Third-party notices generator Summary

**`pnpm notices` writes `dist/THIRD-PARTY-NOTICES` from what the two binaries really bundle: esbuild's metafile and the pinned Node.js for `helpwright`, `dart pub deps --json` and the Dart SDK for `helpwright_dart_helper`.**

## Accomplishments

- `scripts/third-party-notices.ts`: one section per program. `helpwright`: every npm package esbuild bundles (today `yaml` and `zod`), each with the identifier from its own `package.json` (only when it is a string) and the text of every license file in its folder, then Node.js with its `LICENSE`. `helpwright_dart_helper`: the 18-package non-dev closure (computed from `directDependencies`, since `--json` refuses `--no-dev` and `kind` cannot tell dev-only packages apart), then the Dart SDK with a note that its runtime holds third-party code not listed one by one, and a link to the SDK source at the same version.
- Deterministic output: no date, path or host name, LF only, entries sorted by name then version whatever order they arrive in, one trailing newline. Tested by rendering twice and in reversed order.
- Strict failures: a missing license file, a Dart package absent from `package_config.json`, a missing root entry or unknown dependency in the pub answer, a non-JSON answer, and a `DART_HOME` without `LICENSE` or `version` each stop the script with a message naming the package or folder; both sections are gathered before the file is written, so nothing is written on error.
- `scripts/build.ts` now imports `NODE_VERSION`/`pinnedNode` from `scripts/pinned-node.ts` and the esbuild options from `scripts/bundle.ts` (no copies); its diff is the imports, the removed code and one `build(cliBundleOptions(bundle))` call. `pinnedNodeDir()` is new: the extracted folder, which holds the runtime's `LICENSE`. The download message now reads `pinned-node: downloading ...` instead of `build: downloading ...`, since the notices script uses it too.
- `scripts/build-helper.ts` exports `dart()`; `package.json` has the `notices` script; `CLAUDE.md` lists the command and the script in the repository map.

## Tests

`scripts/third-party-notices.test.ts`: 58 tests (the metafile paths including backslashes, scopes and two versions; license file names, case, CRLF, non-English text, empty files and a missing folder; package.json identifiers; Node and Dart SDK notices; rendering; pub answer parsing, closure with dev-only packages, diamond, cycle, missing root and unknown dependency; package_config with absolute and relative URIs; the helper section end to end; the real esbuild bundle as the tracer). Whole suite: 1411 passed, 108 skipped (the Flutter-gated ones); lint (eslint and prettier) and typecheck are clean. No test calls the network or `pinnedNodeDir`.

`pnpm notices` itself was not run here (it needs a Dart SDK and downloads the pinned Node). Its first real run is the CI `dart` job added by plan 02-03.

## Deviations from Plan

### Auto-fixed Issues

None for the code. Two points on how the work was run:

- `node_modules` was missing in the worktree, so the main checkout's three `node_modules` folders were symlinked in (not committed), as the dispatch allowed. Tools were started as `node node_modules/<pkg>/...` for lint, typecheck and tests instead of `pnpm lint`/`pnpm typecheck`/`pnpm test`, to keep pnpm from touching the shared install; the commands run are the same ones those scripts run.
- The summary frontmatter has the measured `commits: 2` but no `plan_head_before`/`plan_head_after` hashes: the plan's rule against commit SHAs in the SUMMARY took precedence.

## Known Stubs

None.

## Threat Flags

None. No new network endpoint, auth path or trust boundary: the script reads license files as text and writes one text file; the Node download and its SHA-256 check moved unchanged into `pinned-node.ts`.

## Self-Check: PASSED

- Created files exist: `scripts/pinned-node.ts`, `scripts/bundle.ts`, `scripts/third-party-notices.ts`, `scripts/third-party-notices.test.ts`.
- Two task commits exist on the branch; `dist/THIRD-PARTY-NOTICES` was not written here.
