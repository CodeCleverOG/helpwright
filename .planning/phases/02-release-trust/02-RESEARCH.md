# Phase 2: Release trust - Research

**Researched:** 2026-12-11
**Domain:** release supply chain (GitHub Actions workflows, build attestations, licence notices for a Node SEA binary and a Dart AOT binary, versioning policy)
**Confidence:** HIGH for actions, pins, workflow edits and the Node/npm side; MEDIUM for the Dart side (no Dart on this machine, so `dart pub deps --json` was read from pub's source, not run)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

Taken by the orchestrator with recommended defaults, while the user was away; listed here for the user's review.

#### Third-party notices (REL-01)
- A script, `scripts/third-party-notices.ts`, writes `THIRD-PARTY-NOTICES` from what is actually bundled, never by hand:
  - the CLI binary: the npm packages in the esbuild bundle (from esbuild's metafile, so only what is bundled, not devDependencies), each with its licence text from `node_modules`; and the Node.js runtime the binary embeds (its `LICENSE`, which already covers Node's own bundled components), from the pinned Node build `scripts/build.ts` downloads;
  - the Dart helper: the packages it depends on (`dart pub deps --json`, non-dev), each with its licence text from the pub cache, and the Dart SDK's licence (the helper is compiled with `dart compile exe`, which embeds the Dart runtime).
- The release workflow runs the script and puts `THIRD-PARTY-NOTICES` in every archive, next to `LICENSE` and `NOTICE` (which also go in each archive). It is generated where Dart and the pub cache exist (CI and release runners); this machine has no Dart, so it is not committed as a generated file that contributors must regenerate.
- The CI `dart` job (or a dedicated step) runs the script so a broken notices step fails a pull request, not a release.
- A missing licence file for a bundled package stops the script with the package's name: a gap, never a guess.

#### Build attestations (REL-02)
- The release workflow's build job attests every archive with `actions/attest-build-provenance` (SHA-pinned like every action), with `id-token: write` and `attestations: write` on that job only; the workflow default stays `contents: read`.
- Install docs (README and the website's installation page) show the `gh attestation verify <archive> --repo CodeCleverOG/helpwright` command and say what it proves. The public repository's name is fine in public docs.
- Attestations need a public repository, so this phase checks the workflow structure with tests; Phase 4 runs `gh attestation verify` on the real release.

#### Pinned actions (REL-03)
- Every `uses:` in `ci.yml`, `release.yml` and `pages.yml` names a full 40-character commit SHA, resolved from the action's release tag with `gh api`, with `# vX.Y.Z` after it. Versions: the latest release of each action's current major (release.yml's `@v4` actions move to the majors ci.yml uses, so all workflows use one version of each action).
- A test (in `ci.test.ts` or a new `workflows.test.ts`) fails if any `uses:` in any workflow is not a 40-character SHA with a version comment.
- A `.github/dependabot.yml` for `github-actions` (weekly, grouped into one pull request) keeps the pins current, so pinning doesn't freeze actions forever.

#### Versioning guideline (REL-04)
- `CONTRIBUTING.md` gets a short "Versioning" section: semantic versioning; before 1.0 a minor version for new features and breaking changes and a patch for fixes; what counts as breaking (commands, flags, exit codes, `--json` output, `helpwright.yaml` keys, file formats, skill behaviour); a change to scan output is always called out in the changelog, because it makes `helpwright diff` flag approved docs; `schema_version` moves only with a format change; every user-visible pull request adds a line under `## Unreleased` in `CHANGELOG.md`; 1.0 when CLI flags, `--json` output and file formats are stable enough to promise compatibility.
- Pre-releases: a tag `vX.Y.Z-beta.N` (matching the version files) is published as a GitHub pre-release (`gh release create --prerelease` when the version has a `-`), so `releases/latest` and the install scripts keep pointing at the latest stable release. A test checks the release workflow does this.
- The existing release checks (tag equals the version, a dated CHANGELOG section) keep working for pre-release versions.

#### Small consistency fix from the phase 1 review
- `website/package.json` `engines.node` becomes `>=26`, matching `.node-version` and `website/README.md`.

### Claude's Discretion
- Script structure, output layout of `THIRD-PARTY-NOTICES` (grouped by binary, one entry per package with name, version, licence identifier and full text), test file names.

### Deferred Ideas (OUT OF SCOPE)
- Code signing and notarization (paid certificates): out of scope for this milestone.
- An SBOM file per release: possible later; the notices and attestations cover this milestone's goal.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| REL-01 | A user can read the licences of every third-party component bundled in the binaries in `THIRD-PARTY-NOTICES` | esbuild metafile gives exactly the bundled npm packages (`yaml` ISC, `zod` MIT); Node's `LICENSE` is at the root of the pinned archive; the Dart non-dev closure is 18 packages, all with a `LICENSE` in the pub cache; `dart pub deps --json` cannot take `--no-dev`, so the script computes the closure itself; Dart SDK licence is `$DART_HOME/LICENSE` |
| REL-02 | A user can verify a release binary was built by this repository's release workflow (`gh attestation verify`) | `actions/attest-build-provenance` v4.2.2 (wrapper of `actions/attest`), `subject-path` glob, job-level permissions incl. `contents: read`; fails (does not skip) outside public repos on Free/Pro/Team (documented), so no guard |
| REL-03 | Every GitHub Action in the workflows is pinned to a full commit SHA | Resolved SHAs for every action in all three workflows (table below); annotated tag on `pnpm/action-setup`; Dependabot updates the version comment; raw-line test (YAML parsing drops comments) |
| REL-04 | A contributor can read how Helpwright is versioned; pre-releases are GitHub pre-releases `install.sh` never picks | `releases/latest` excludes pre-releases (REST docs); existing release checks already work for `0.2.0-beta.1`; `--prerelease="$prerelease"` pattern and a behavioural test with a fake `gh` |
</phase_requirements>

## Summary

All four requirements are small, mostly mechanical edits to files that already exist (`release.yml`, `ci.yml`, `pages.yml`, `CONTRIBUTING.md`, README and website install docs) plus one new script, one new Dependabot file and tests. The only real design work is the notices script. Three facts shape it. First, esbuild's metafile lists inputs as real paths (`node_modules/.pnpm/zod@4.6.7/node_modules/zod/v4/core/util.js`), so the package is found by cutting at the **last** `node_modules/`, and only `yaml` (ISC) and `zod` (MIT) are bundled; the workspace's own `packages/core` and `packages/cli` have no `node_modules` segment and are skipped. Second, `dart pub deps --json` **refuses** `--no-dev` ("Cannot combine --json and --dev"), and its `kind: "transitive"` also covers packages reachable only through dev dependencies, so the non-dev closure must be computed from the root entry's `directDependencies` by walking each package's `directDependencies`; for this helper that gives 18 of the 50 locked packages. Third, `scripts/build.ts` runs `await main()` at import time, so the pinned-Node download and the esbuild options must be extracted into shared modules before the notices script can reuse them.

For attestations, `actions/attest-build-provenance` v4 is now just a wrapper of `actions/attest` (GitHub says new implementations should use `actions/attest` directly); the locked decision names the wrapper, which still works. Job-level `permissions:` replace the workflow default, so the build job must list `contents: read` as well as `id-token: write` and `attestations: write`, or checkout fails. Attestations fail loudly (documented as unavailable) for private repositories on Free/Pro/Team plans, which is the right behaviour for a trust feature, so the step is not guarded.

For pins, the latest release of each current major is known and resolved to commit SHAs (one, `pnpm/action-setup`, is an annotated tag and must be dereferenced). Node 20 was removed from GitHub Actions on 2026-09-24, so release.yml's `@v4` artifact and checkout actions should move to the current majors (checkout v7, setup-node v7, upload-artifact v7, download-artifact v8), not just to the latest v4.

**Primary recommendation:** Extract `scripts/pinned-node.ts` and `scripts/bundle.ts` from `scripts/build.ts`; write `scripts/third-party-notices.ts` against them (pure functions for metafile paths, Dart closure and `package_config.json` resolution, unit-tested; I/O at the edges, error on any missing licence); run it as `pnpm notices` in the CI `dart` job and in the release build job; pin all actions with the SHAs below; add one raw-text `uses:` test, a Dependabot file with one `actions` group, and a `--prerelease="$prerelease"` flag computed from the version.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Collect bundled npm packages and their licences | Build scripts (`scripts/`, Node) | — | esbuild metafile and `node_modules` exist only on a machine that has run `pnpm install` |
| Collect Dart packages, SDK licence | Build scripts calling `dart` | CI/release runner (Dart SDK, pub cache) | Needs `dart pub get`; this dev machine has no Dart |
| Node runtime licence | Build scripts (pinned Node cache) | — | Same archive `build.ts` already downloads and checksums |
| Put notices/LICENSE/NOTICE into archives | `release.yml` build job (`Pack` step) | — | Archives are made there, per platform |
| Attest archives | `release.yml` build job | GitHub attestations API / Sigstore | Needs the job's OIDC token; the archive digest is final after `Pack` |
| Verify attestations | User's machine (`gh attestation verify`) | GitHub API | Documented in README and website installation page |
| Pin enforcement | Repo test (`packages/cli/test`) | Dependabot (updates pins) | A test catches a mutable `uses:` before merge; Dependabot keeps pins current |
| Pre-release publishing | `release.yml` publish job | — | `gh release create` flag |
| Versioning rules | `CONTRIBUTING.md` | `CHANGELOG.md` | Documentation only |

## Project Constraints (from CLAUDE.md)

- Engineering: **tested, edges included** (failures, empty/broken projects, missing files, non-English text, cycles, large files); every change ships tests. Missing licence, empty closure, broken JSON, Windows paths belong in the notices tests.
- **Deterministic output** (rule 1): anything that writes output has a test that runs it twice; no clock, no randomness, sorted output. Applies to `THIRD-PARTY-NOTICES`: no date or "generated at" line.
- **A gap, never a guess** (rule 7): missing licence stops the script with the package name; do not infer an SPDX id from text.
- **Simple and lean**; reuse before adding; no speculative options. Extract shared code rather than copy `build.ts` options.
- **Public files stay public**: no personal paths, private app names or internal notes in anything added (workflows, docs, CONTRIBUTING, tests, notices). Action SHAs are public upstream ids and fine; this repository's own commit SHAs are not.
- **Suggest before building**: two suggestions are flagged in Open Questions (`actions/attest` instead of the wrapper; moving artifact actions to current majors).
- Formats change on purpose: no schema changes here, so no `pnpm schemas`; user-visible changes (notices, attestations, versioning) get a line under `## Unreleased` in `CHANGELOG.md`; the website's `src/content/docs/docs/changelog.md` is generated from it by `pnpm sync` in `website/` and is committed, so re-run the sync.
- Run `pnpm check` before proposing a commit; lint includes `prettier --check .` (so new YAML and TS must be prettier-formatted: `singleQuote`, `printWidth: 100`); `*.md` and `analyzers/` are in `.prettierignore`.
- One version for CLI, core, helper, skill (`main.test.ts` checks it); a pre-release version must be set in all of them.

## Standard Stack

### Core
| Library / action | Version | Purpose | Why |
|---|---|---|---|
| esbuild (already a root devDependency) | 0.28.2 | `metafile: true` build result lists bundled inputs | Already used by `scripts/build.ts` [VERIFIED: package.json `"esbuild": "0.28.2"`] |
| Node `fs`, `path`, `url` | Node 26 | read licences, resolve `package_config.json` | No new dependencies needed |
| `dart pub get`, `dart pub deps --json` | Dart 3.11.5 | the Dart package graph | Official command; reads the lockfile and resolution |
| `actions/attest-build-provenance` | v4.2.2 (`4d101475d8b20a2381f78447822ac1eab6504dd8`) | attest each archive | Locked decision |
| `gh attestation verify` | gh 2.93.0 here | user-side check | GitHub CLI |

No new npm or pub packages are installed in this phase, so no Package Legitimacy Audit rows are needed. `yaml`, `zod` and `esbuild` are already locked.

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|---|---|---|
| `actions/attest-build-provenance@v4` | `actions/attest@v4.2.2` (`1e69f48acb82d1966a394da916b4c1698aa569d6`) | The wrapper's own README says "new implementations should use `actions/attest` instead"; same inputs (`subject-path`). Locked decision names the wrapper; one-line swap if the user prefers (see Open Questions) |
| `license-checker` / `generate-license-file` style npm tools | the in-repo script | Adds a dependency and reads all of `node_modules`, not the bundle; the locked decision is "from what is actually bundled" |
| `dart pub deps --json` for licences | `pubspec.lock` alone | The lock has 50 packages and no edges; it cannot separate dev-only packages (32 of the 50 here) |

**Installation:** none. New package.json script: `"notices": "node scripts/third-party-notices.ts"`.

**Version verification (actions)** [VERIFIED: `gh api repos/<repo>/releases/latest` and `.../git/ref/tags/<tag>` this session]:

| Action | Used today | Latest of that major | Published | Commit SHA | Tag type |
|---|---|---|---|---|---|
| actions/checkout | `@v7` (ci, pages), `@v4` (release) | v7.0.1 | 2026-07-20 | `3d3c42e5aac5ba805825da76410c181273ba90b1` | lightweight |
| actions/setup-node | `@v7` (ci), `@v4` (release) | v7.2.0 | 2026-12-02 | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` | lightweight |
| pnpm/action-setup | `@v6` | v6.1.1 | 2026-11-03 | `73e46992e05b19abd31f2f3c20e0e7370d762115` | **annotated** (tag object `9bbca1e9dc2902adb87e8780fe5c98796985a62d` is NOT the SHA to use) |
| subosito/flutter-action | `@v2` | v2.23.0 | 2026-03-25 | `1a449444c387b1966244ae4d4f8c696479add0b2` | lightweight |
| dart-lang/setup-dart | `@v1` | v1.8.2 | 2026-11-11 | `2286a0c042b44434fe26d292bbce8d34f7ec662b` | lightweight |
| actions/upload-artifact | `@v4` (release) | latest v4 is v4.6.2 (`ea165f8d65b6e75b540449e92b4886f43607fa02`); **latest overall v7.0.2** | 2026-10-07 | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` (v7.0.2) | lightweight |
| actions/download-artifact | `@v4` (release) | latest v4 is v4.3.0 (`d3f86a106a0bac45b974a628896c90dbdf5c8093`); **latest overall v8.0.2** | 2026-10-07 | `9000827ccba6bdab643e8b6fd33ac0654aef8333` (v8.0.2) | lightweight |
| actions/deploy-pages | `@v5` (pages) | v5.0.1 | 2026-09-01 | `368f82528645a54fb793d4d04e342629a3f51346` | lightweight |
| withastro/action | `@v6` (pages) | v6.1.4 | 2026-10-23 | `a8b97df764791eb61fbf3338ef713b0e61ae05c5` | lightweight |
| actions/attest-build-provenance (new) | — | v4.2.2 | 2026-08-06 | `4d101475d8b20a2381f78447822ac1eab6504dd8` | lightweight |
| actions/upload-pages-artifact, actions/configure-pages | not used by any workflow | — | — | — | `withastro/action` nests `upload-pages-artifact` by SHA itself |

`withastro/action` v6.1.4 and `attest-build-provenance` v4.2.2 are composite actions whose own nested `uses:` are already SHA-pinned upstream (pnpm/action-setup v6.1.0, actions/setup-node v7.1.0, actions/cache v6.1.0, actions/upload-pages-artifact v5; and actions/attest v4.2.1) [VERIFIED: their `action.yml` at those tags via `gh api`]. `pnpm/action-setup` and `dart-lang/setup-dart` run on `node24` [VERIFIED: action.yml `using: node24`].

Re-run the resolution at plan-execution time, because new releases may appear:

```bash
# repo and tag as separate arguments; dereferences an annotated tag
out=$(gh api "repos/$repo/git/ref/tags/$tag" --jq '.object.type + " " + .object.sha')
# if the type is "tag": gh api "repos/$repo/git/tags/$sha" --jq '.object.sha'  (the commit)
```

## Architecture Patterns

### System Architecture Diagram

```
 tag push vX.Y.Z[-beta.N]
        |
        v
 release.yml  build job (x5 platforms)  permissions: contents:read, id-token:write, attestations:write
   checkout -> setup-node -> setup-dart(3.11.5) -> version/CHANGELOG check -> pnpm install
        |
        +--> pnpm build ----> dist/helpwright (SEA, embeds pinned Node)  + dist/helpwright_dart_helper (dart compile exe)
        |                       |                                            |
        |                       v                                            v
        +--> pnpm notices --> [esbuild metafile -> yaml, zod + their LICENSE]   [dart pub get -> dart pub deps --json
                  |           [pinned Node cache -> LICENSE]                      -> non-dev closure -> package_config.json
                  |                                                               -> pub cache LICENSE files + $DART_HOME/LICENSE]
                  v
            dist/THIRD-PARTY-NOTICES   (any missing licence: exit 1 naming the package)
        |
        +--> Pack: out/helpwright-<target>/{helpwright, helpwright_dart_helper, LICENSE, NOTICE, THIRD-PARTY-NOTICES}
        |          -> helpwright-<target>.tar.gz | .zip
        +--> attest-build-provenance (subject-path: helpwright-<target>.*)  -> GitHub attestations API (Sigstore)
        +--> upload-artifact
                |
                v
 release job (contents: write only)
   download-artifact (merge-multiple) -> SHA256SUMS + notes from CHANGELOG
   gh release create ... --prerelease="true|false"   (true when version contains "-")
                |
                v
 user: install.sh / install.ps1 (releases/latest, never a pre-release)  ;  gh attestation verify <archive> --repo CodeCleverOG/helpwright

 ci.yml dart job: setup-dart -> setup-node -> pnpm -> pnpm install --frozen-lockfile -> pnpm test:dart -> pnpm notices
```

### Recommended Project Structure
```
scripts/
├── bundle.ts                 # NEW: esbuild options shared by build.ts and the notices script
├── pinned-node.ts            # NEW: NODE_VERSION + pinnedNode() moved out of build.ts (build.ts runs main() at import)
├── third-party-notices.ts    # NEW: pure functions + a main guarded by import.meta.main
├── third-party-notices.test.ts  # NEW (vitest includes scripts/**/*.test.ts)
├── build.ts, build-helper.ts # build-helper: also export the `dart()` runner
.github/dependabot.yml        # NEW
packages/cli/test/workflows.test.ts  # NEW (pins, permissions, pre-release); ci.test.ts / release.test.ts stay
```

### Pattern 1: bundled npm packages from the metafile
**What:** build with `write: false, metafile: true`, take every input containing `node_modules/`, cut at the last `node_modules/`, take the name (two segments if it starts with `@`), read that directory's `package.json` and licence file(s).
**Observed** [VERIFIED: ran esbuild this session with the options of `scripts/build.ts`; 255 inputs]: inputs look like `node_modules/.pnpm/zod@4.6.7/node_modules/zod/v4/core/util.js`; distinct packages are exactly `zod` and `yaml`; the rest are under `packages/core` and `packages/cli` (own code); `Object.keys(metafile.outputs)` is `[ 'bin.js' ]`.
```ts
// Source: esbuild metafile (inputs keyed by path relative to the working directory)
const NM = 'node_modules/';
export function bundledPackages(inputs: string[]): { name: string; dir: string }[] {
  const found = new Map<string, string>();
  for (const input of inputs) {
    const path = input.replaceAll('\\', '/');          // defensive: Windows
    const i = path.lastIndexOf(NM);
    if (i < 0) continue;                                // the workspace's own code
    const [a, b] = path.slice(i + NM.length).split('/');
    const name = a?.startsWith('@') ? `${a}/${b}` : a;
    if (name) found.set(name, path.slice(0, i + NM.length) + name);
  }
  return [...found].sort(([x], [y]) => (x < y ? -1 : 1)).map(([name, dir]) => ({ name, dir }));
}
```
Then per package: `JSON.parse(readFileSync(join(root, dir, 'package.json')))` for `name`, `version`, `license`; licence files = directory entries matching `/^(LICEN[CS]E|COPYING|NOTICE)(\.(md|txt))?$/i`; zero matches throws `no licence file for <name>@<version> in <dir>`. Normalise `\r\n` to `\n`. Observed: `yaml` 2.9.1 `"license": "ISC"` with `LICENSE`; `zod` 4.6.7 `"license": "MIT"` with `LICENSE` [VERIFIED: read package.json and LICENSE of both under `packages/cli/node_modules/`]. `esbuild` itself is a devDependency and is not in the bundle (its runtime helpers are generated code, not a dependency).

### Pattern 2: Dart non-dev closure
**What:** run `dart pub get` then `dart pub deps --json` (in `analyzers/dart`), parse, walk from the root.
**Why not `--no-dev`:** pub's source rejects it [VERIFIED: pub `lib/src/command/deps.dart` at the revision the Dart 3.11.5 SDK pins (`pub_rev` in the SDK's `DEPS`) and on master]:
```
'Cannot combine --json and --dev.\n'
'The json output contains the dependency type in the output.',
```
This fires when `--dev`/`--no-dev` is parsed at all (`argResults.wasParsed('dev')`).
**JSON shape** [VERIFIED: the same source]: top level `root` (string), `packages`, `sdks` (`[{name, version}]`), `executables`. Each package: `name`, `version`, `kind` (`'root'`, `'direct'`, `'dev'` or `'transitive'`), `source` (`entrypoint.lockFile.packages[current]?.source.name ?? 'root'`, so `hosted` for pub.dev, `'root'` for the root), `dependencies` ("kept for backwards compatibility with dart 3.5 and before"; for the root it **includes dev dependencies**), `directDependencies` (the package's non-dev dependencies, present for every package), `devDependencies` (root only), `dependencyConstraints`.
**Rule:** closure = start at the entry whose `name === root`, take its `directDependencies`, follow each reached package's `directDependencies`. Do not use `kind`: `test`'s own dependencies (`shelf`, `vm_service`, ...) are `kind: 'transitive'` too.
```ts
interface PubPackage { name: string; version: string; kind: string; source: string; directDependencies: string[] }
export function nonDevClosure(deps: { root: string; packages: PubPackage[] }): PubPackage[] {
  const byName = new Map(deps.packages.map((p) => [p.name, p]));
  const seen = new Set<string>();
  const todo = [...(byName.get(deps.root)?.directDependencies ?? [])];
  while (todo.length) {
    const name = todo.pop() as string;
    if (seen.has(name)) continue;
    seen.add(name);
    const p = byName.get(name);
    if (!p) throw new Error(`dart pub deps lists ${name} as a dependency but not as a package`);
    todo.push(...p.directDependencies);
  }
  return [...seen].sort().map((n) => byName.get(n) as PubPackage);
}
```
Throw if the root entry is missing (empty closure from broken JSON must not read as "no dependencies").
**Expected result for this helper** [CITED: pub.dev API `pubspec.dependencies` of each locked version, closure computed this session from `analyzers/dart/pubspec.lock` versions]: 18 packages: `_fe_analyzer_shared 109.0.0, analyzer 14.5.0, async 2.13.1, collection 1.19.1, convert 3.1.2, crypto 3.0.8, file 7.0.1, glob 2.2.0, meta 1.19.0, package_config 3.0.0, path 1.9.1, pub_semver 2.2.1, source_span 1.10.2, string_scanner 1.4.1, term_glyph 1.2.2, typed_data 1.4.0, watcher 1.2.1, yaml 3.1.4`. The other 32 locked packages (`test`, `lints`, `shelf*`, `vm_service`, ...) are dev-only and must not appear. The notices test for the real helper (CI-only) can assert this set, or just that `analyzer`, `crypto`, `path` are present and `test`/`lints` absent.

### Pattern 3: where the licence file of a Dart package is
Use `analyzers/dart/.dart_tool/package_config.json` (written by `dart pub get`): each `packages[]` entry has `name`, `rootUri`, `packageUri` (e.g. `'../'` and `'lib/'` in pub's own test helper). Resolve `rootUri` against the config file's own URL (`new URL(rootUri, pathToFileURL(configPath))`, then `fileURLToPath`) so it works for absolute `file:///` URIs (hosted: `<pub cache>/hosted/pub.dev/<name>-<version>/`) and relative ones, and on Windows. This avoids guessing the pub cache location. Default cache if ever needed: `$HOME/.pub-cache` (Linux/macOS), `%LOCALAPPDATA%\Pub\Cache` (Windows) [CITED: dart.dev/tools/pub/environment-variables]; `dart-lang/setup-dart` exports `PUB_CACHE` as `<HOME or USERPROFILE>/.pub-cache` [VERIFIED: setup-dart `lib/main.dart` `core.exportVariable('PUB_CACHE', pubCache)`].
Observed layout [VERIFIED: an already-present pub cache for this exact lockfile, listed read-only]: `hosted/pub.dev/<name>-<version>/LICENSE` exists for all 18 closure packages; first lines are "Copyright <year>, the Dart project authors." (BSD-3-style; `yaml` also carries an MIT notice for ported code, so always copy the full file, never a template). Pub packages carry no `license:` field in `pubspec.yaml`, so there is no verified SPDX id: print the full text and **omit** the identifier for Dart entries (a guess would violate rule 7).

### Pattern 4: Node and Dart SDK licence
- **Node**: the official archive has `LICENSE` at the root of the extracted folder: `node-v<ver>-<os>-<arch>/LICENSE` for Linux/macOS (Makefile `binary` target: `cp LICENSE $(BINARYNAME)`) and for the Windows zip (`vcbuild.bat`: `copy /Y ..\LICENSE %TARGET_NAME%\`) [VERIFIED: nodejs/node `Makefile` and `vcbuild.bat` on `v26.x`, and a listing of an extracted `node-v26.15.0-darwin-x64` archive that has `LICENSE`, `CHANGELOG.md`, `README.md`, `bin`, `include`, `lib`, `share`]. The file is 2923 lines / 156386 bytes and opens with "Node.js is licensed for use as follows:"; the repo's `v26.13.0` `LICENSE` has the same size [VERIFIED: `gh api` size 156386]. It lists Node's bundled components (V8, OpenSSL, ICU, ...), so one file covers the runtime. In `build.ts` the cache is `node_modules/.cache/helpwright-build/<name>/`; `pinnedNode()` returns `<name>/bin/node` (Unix) or `<name>/node.exe` (Windows), so after extracting `pinnedNode()` into a shared module also return the folder (`CACHE_DIR/<name>`) and read `LICENSE` from it.
- **Dart SDK**: `dart-lang/setup-dart` exports `DART_HOME` = the extracted `dart-sdk` folder [VERIFIED: setup-dart `lib/main.dart`: `core.exportVariable('DART_HOME', sdkPath)`, `extractedFolder = path.join(extractedFolder, 'dart-sdk')`]. The SDK has `LICENSE` at its root [VERIFIED: dart-lang/sdk `sdk/BUILD.gn` rule `copy_license` → `$root_out_dir/$dart_sdk_output/LICENSE`; listing of an extracted 3.11.5 SDK: `LICENSE README bin ... version`]. It is a 26-line BSD text ("Copyright 2012, the Dart project authors."), identical to the SDK repo's `LICENSE`. Use `process.env.DART_HOME`, else resolve `dart` on `PATH` (real path, up two levels) and require a `LICENSE` file there; otherwise stop with "set DART_HOME". Read the SDK version from the SDK's `version` file (`3.11.5`), not from the command line. Note: with a Flutter SDK, `flutter/bin/dart` is a wrapper and the real SDK is under `bin/cache/dart-sdk`; do not walk up from the wrapper silently (see Pitfall 5).

### Pattern 5: release.yml build job
Insert after `pnpm build`: `- run: pnpm notices`. In `Pack` copy `LICENSE`, `NOTICE` (repo root) and `dist/THIRD-PARTY-NOTICES` into `out/$name/` and fail if any is missing. After `Pack`, before `upload-artifact`:
```yaml
  build:
    name: Build ${{ matrix.target }}
    permissions:
      contents: read        # a job-level block replaces the workflow default, so checkout needs this
      id-token: write       # the OIDC token for the Sigstore signing certificate
      attestations: write   # stores the attestation
    ...
      - uses: actions/attest-build-provenance@4d101475d8b20a2381f78447822ac1eab6504dd8 # v4.2.2
        with:
          subject-path: helpwright-${{ matrix.target }}.*
```
Permissions list for binaries per GitHub's docs: `id-token: write`, `contents: read`, `attestations: write`; `artifact-metadata: write` is only for storage records, which need `push-to-registry` (container images) [CITED: docs.github.com use-artifact-attestations]. `subject-path` "may contain a glob pattern or list of paths (total subject count cannot exceed 1024)" [VERIFIED: attest-build-provenance v4.2.2 `action.yml`]; the glob `helpwright-<target>.*` is the same one `upload-artifact` already uses and matches one archive at the repository root (the unpacked folder under `out/` is not at the root). Attest the archives in the build job, not `SHA256SUMS` in the release job (that would put `id-token` on the publishing job); the archives' digests are unchanged by upload-artifact/download-artifact, so the user's `gh attestation verify` on a downloaded archive finds its attestation.

### Pattern 6: pre-release flag
```yaml
      - name: Create the release
        env:
          GH_TOKEN: ${{ github.token }}
        run: |
          # A version with "-" (0.2.0-beta.1) is a pre-release: releases/latest, and so the
          # install scripts, skip it.
          prerelease=false
          case "${GITHUB_REF_NAME#v}" in *-*) prerelease=true ;; esac
          if gh release view "$GITHUB_REF_NAME" > /dev/null 2>&1; then
            gh release upload "$GITHUB_REF_NAME" release/* --clobber
          else
            gh release create "$GITHUB_REF_NAME" release/* --title "helpwright ${GITHUB_REF_NAME#v}" \
              --notes-file notes.md --prerelease="$prerelease"
          fi
```
`gh release create` has `-p, --prerelease  Mark the release as a prerelease` and `--latest` ("default [automatic based on date and version]") [VERIFIED: `gh release create --help`, gh 2.93.0]; cobra boolean flags accept `--prerelease=false`. "The latest release is the most recent non-prerelease, non-draft release" [CITED: docs.github.com REST releases]. The existing `release.test.ts` asserts the literal strings `gh release upload "$GITHUB_REF_NAME" release/* --clobber` and `gh release create "$GITHUB_REF_NAME" release/*`: keep both substrings intact.

### Pattern 7: raw-line pin test
YAML parsing drops comments, so the `# vX.Y.Z` check must read the file text:
```ts
const files = readdirSync(join(root, '.github/workflows')).filter((f) => /\.ya?ml$/.test(f));
const USES = /^\s*(?:-\s+)?uses:\s*(\S.*?)\s*$/;
const PINNED = /^[\w.-]+\/[\w.-]+(?:\/[\w./-]+)?@[0-9a-f]{40} # v\d+\.\d+\.\d+$/;
for (const f of files)
  for (const [n, line] of read(`.github/workflows/${f}`).split('\n').entries()) {
    const m = USES.exec(line);
    if (m) expect(m[1], `${f}:${n + 1}`).toMatch(PINNED);
  }
```
Also: group by action name across all workflows and assert one ref each ("all workflows use one version of each action"), assert at least one `uses:` was found per file (an empty match is a silent pass), and that `uses:` appears nowhere unquoted-with-tag-only. The existing `ci.test.ts` assertions use `startsWith('pnpm/action-setup@')` etc. and keep working with SHAs.

### Pattern 8: Dependabot
[VERIFIED: docs example] and [CITED: dependabot options reference]:
```yaml
version: 2
updates:
  - package-ecosystem: 'github-actions'
    directory: '/'
    schedule:
      interval: 'weekly'
    groups:
      actions:
        patterns:
          - '*'
```
`directory: "/"` makes Dependabot search `/.github/workflows` (and a root `action.yml`). `groups.<id>.patterns` takes names with `*`; the identifier "must start and end with a letter" and names the group PR. Dependabot rewrites the trailing version comment when it bumps a SHA [CITED: github.blog changelog 2022-10-31 "Dependabot now updates comments in GitHub Actions workflows referencing action versions"]; keep the comment in the form `# v7.0.1` on the same line, and do not quote the `uses:` value (a dependabot-core report says a quoted value gets the SHA updated but not the comment [MEDIUM: search result, not confirmed fixed]). A default 3-day `cooldown` already applies to version updates [CITED: options reference], which delays adopting a brand-new (possibly compromised) release. Dependabot reads the default branch of the repository where it is enabled; the file only has effect once the repository on GitHub has it. `.github/dependabot.yml` is checked by `prettier --check .` (single quotes as above).

### Anti-Patterns to Avoid
- **Importing `scripts/build.ts` from the notices script:** it runs `await main()` at import (a full build). Extract first.
- **Using `kind` from `dart pub deps --json` to drop dev packages:** dev-only transitives are `kind: "transitive"`.
- **Guessing the pub cache or SDK path:** use `package_config.json` URIs and `DART_HOME`; error out otherwise.
- **A date, hostname or absolute path in `THIRD-PARTY-NOTICES`:** breaks the byte-for-byte rule. Include only names, versions, texts.
- **Guarding the attest step with `if: github.event.repository.private == false`:** a skipped attestation is a release without the promised proof.
- **`${{ }}` expressions inside `run:` bodies:** the CI test already forbids it in `ci.yml`; keep the same discipline in the new steps (use env vars).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---|---|---|---|
| Which npm packages are in the bundle | A `node_modules` crawler or a hand list | esbuild `metafile.inputs` | Exact; devDependencies and unbundled files drop out |
| Dart dependency graph | A parser of `pubspec.lock` plus guessed edges | `dart pub deps --json` + closure walk | The lock has no edges |
| Where a Dart package lives on disk | Constructing `~/.pub-cache/hosted/...` | `.dart_tool/package_config.json` `rootUri` | Cross-platform, honours `PUB_CACHE` |
| Signing / provenance | Own Sigstore or cosign scripting | `actions/attest-build-provenance` + `gh attestation verify` | GitHub verifies the workflow identity |
| Keeping pins current | Manual SHA bumps | Dependabot `github-actions` | Updates SHA and comment |
| SPDX identification of Dart licences | Text heuristics | Print the text; no identifier | A wrong identifier is worse than none |
| Node's third-party list | Re-listing V8, OpenSSL, ICU | Node's own `LICENSE` (it already lists them) | Locked decision |

**Key insight:** every input to the notices is a file the toolchain already produced or a command it already ships. The script only joins them, sorts them, and refuses to continue when one is missing.

## Common Pitfalls

### Pitfall 1: job-level `permissions:` drops `contents: read`
**What goes wrong:** the build job's `actions/checkout` fails with a 403/"repository not found" on private repos, or `upload-artifact` misbehaves.
**Why:** a job `permissions:` block sets every unlisted permission to `none`.
**How to avoid:** list `contents: read` with the two attestation permissions; test `jobs.build.permissions` equals exactly those three, `jobs.release.permissions` equals `{ contents: 'write' }`, workflow-level stays `{ contents: 'read' }`.
**Warning signs:** `id-token` or `attestations` appearing at workflow level.

### Pitfall 2: annotated tags give the tag-object SHA
**What goes wrong:** pinning `pnpm/action-setup` to `9bbca1e9…` (the tag object) makes `uses:` fail ("unable to find version"/not a commit).
**How to avoid:** always dereference: `git/ref/tags/<tag>` → if `object.type == "tag"`, read `git/tags/<sha>` → `object.sha`. Use `73e46992e05b19abd31f2f3c20e0e7370d762115` for v6.1.1. Re-resolve all of them during execution.

### Pitfall 3: comments are invisible to the YAML parser
**What goes wrong:** a test using `parse()` cannot see `# v7.0.1`; a missing or wrong comment passes.
**How to avoid:** test raw lines (Pattern 7). Also check that the SHA and the comment belong together by re-resolving in a manual execution step (`gh api`), not in the unit test (no network in tests).

### Pitfall 4: the esbuild metafile paths are pnpm store paths
**What goes wrong:** matching `node_modules/zod/` finds nothing; the real key is `node_modules/.pnpm/zod@4.6.7/node_modules/zod/...`.
**How to avoid:** cut at the **last** `node_modules/` (Pattern 1); read the package directory's `package.json`, not the `.pnpm/<name>@<ver>` folder name.

### Pitfall 5: the Dart SDK licence path
**What goes wrong:** `dart` on PATH is a wrapper or shim (Flutter's `bin/dart`), so `dirname(dirname(which dart))` is not the SDK.
**How to avoid:** prefer `DART_HOME` (set by setup-dart on every platform); fall back to the real path of `dart`; require `LICENSE` and `version` in the chosen folder or stop with a message naming `DART_HOME`. In CI and release runners `DART_HOME` is always set.

### Pitfall 6: `dart pub deps --json` before `dart pub get`
**What goes wrong:** with no lock/package config the command resolves or fails, and `.dart_tool/package_config.json` may not exist.
**How to avoid:** the script runs `dart pub get` in `analyzers/dart` first (as `buildHelper` and `test:dart` do). On Windows, `dart` can be `dart.bat`: reuse the `dart()` runner in `scripts/build-helper.ts` (export it) instead of a second `execFileSync('dart')`.

### Pitfall 7: Windows and line endings in the notices
**What goes wrong:** the Windows archive's notices differ in line endings or paths from Linux's.
**How to avoid:** `replaceAll('\r\n', '\n')` on every licence; no path in the output; sorted lists; `.gitattributes` already sets LF but these files come from `node_modules`/pub cache, not git.

### Pitfall 8: the notices step in CI needs more than the `dart` job has today
The `dart` job has no `pnpm install` (its comment: "the workspace's packages are not needed") and no Node download. The notices script needs `esbuild` (so `pnpm install --frozen-lockfile`) and the pinned Node archive (about 60 MB, from nodejs.org, checksummed by `build.ts`'s logic). Update that comment and `ci.test.ts`'s "installs from the lockfile" test list (`['check','fixtures','website']` → add `'dart'`), or put the step in a new job with its own time limit (every CI job must have `timeout-minutes` and `runs-on: ubuntu-24.04`, tested).

### Pitfall 9: the release's `awk`/`grep` with a pre-release version
Checked, no change needed: `grep -q "^## $version " CHANGELOG.md` with `0.2.0-beta.1` works (the `.` matches itself; a stable `0.2.0` heading does not match the beta's pattern because of the trailing space); the `awk -v v="## $version " 'index($0, v) == 1 …'` is a literal prefix match; `main.test.ts` already allows `-beta.1` (`/^\d+\.\d+\.\d+(-[0-9a-z.]+)?$/`) and checks `## ${VERSION} ` in CHANGELOG, the pubspec `version:` line and the skill line. Nothing compares versions semantically in `packages/*/src` [VERIFIED: grep for semver/prerelease/compare patterns]. `install.sh`/`install.ps1` use `releases/latest/download` and, with `HELPWRIGHT_VERSION`, `releases/download/v<version>` which also serves a pre-release.

## Code Examples

### Notices file layout (planner's discretion; deterministic)
```
Third-party notices for Helpwright <version>
Helpwright itself is licensed under the Apache License 2.0 (LICENSE, NOTICE).
...
== helpwright (the command-line program) ==
-- yaml 2.9.1 (ISC) --
<full LICENSE text>
-- zod 4.6.7 (MIT) --
<full LICENSE text>
-- Node.js v26.13.0 (the runtime embedded in the binary) --
<Node's LICENSE>
== helpwright_dart_helper (the Dart analyzer helper) ==
-- _fe_analyzer_shared 109.0.0 --
<text>
...
-- Dart SDK 3.11.5 (runtime embedded by `dart compile exe`) --
<SDK LICENSE>
```
Use the helper's own version from `analyzers/dart/pubspec.lock` entries, the Node version from the shared `NODE_VERSION`, the SDK version from `<DART_HOME>/version`. Sorted by name; no timestamp.

### Behavioural tests (extend, in the repository's existing style)
```ts
// Run a step of release.yml like GitHub (bash -eo pipefail) with a fake `gh` first on PATH.
const step = release.jobs.release.steps.find((s) => s.name === 'Create the release')?.run;
// fake gh: "view" exits 1; "create" appends its arguments to a log file
// expect log to contain `--prerelease=true` for GITHUB_REF_NAME=v0.2.0-beta.1, `--prerelease=false` for v0.2.0
```
Same technique as the `changes` job filter test in `ci.test.ts` (`spawnSync('bash', ['--noprofile','--norc','-eo','pipefail','-c', script], …)` with a temp working directory). A second behavioural test can run the build job's "The tag is the version, and CHANGELOG.md has its dated section" step in a temp directory with a `packages/cli/package.json` of `0.2.0-beta.1`, a CHANGELOG with `## 0.2.0-beta.1 — 2027-01-05`, and `GITHUB_REF_NAME=v0.2.0-beta.1`, `GITHUB_ENV=<file>`; it proves "the existing release checks keep working for pre-release versions". Do not run the `Checksums and notes` step directly: it calls `sha256sum`, which macOS lacks.

### Notices script tests (pure functions first)
- `bundledPackages`: pnpm path, plain path, scoped package, Windows backslashes, workspace-only inputs (empty), duplicates.
- licence reader: temp `node_modules/<pkg>` with `LICENSE`, `LICENSE.md`, `LICENCE`; none (throws naming the package); CRLF normalised; two files (both included).
- `nonDevClosure`: a hand-written JSON in the shape above with a dev-only transitive (excluded), a diamond, a cycle (handled by `seen`), a missing root (throws), and an unknown dependency (throws).
- `package_config` resolution: absolute `file:///` URI, relative `../` URI, Windows `file:///C:/pub-cache/hosted/pub.dev/...`, missing package (throws naming it).
- Rendering is deterministic: render twice from the same input and compare bytes; render with inputs in two different orders and compare (rule 1).
- The real Dart/Node steps are CI-only (no Dart here); the CI `dart` job running `pnpm notices` is their test.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|---|---|---|---|
| `actions/attest-build-provenance` as the implementation | v4 is a wrapper of `actions/attest` | v4 (2026) | Both work; `actions/attest` recommended for new code |
| `actions/*@v4` (Node 20) | Node 24 majors (checkout v7, setup-node v7, upload-artifact v6+, download-artifact v7+) | Node 20 removed from Actions 2026-09-24 [CITED: github.blog changelog "Node 20 is no longer available in GitHub Actions"] | release.yml's `@v4` actions should move to current majors |
| pin by tag | pin by commit SHA + version comment, Dependabot-managed | — | REL-03 |
| `dart pub deps --json` with dev filtering | not possible (`--json` rejects `--dev`) | — | compute the closure from `directDependencies` |

**Deprecated/outdated:** release.yml's `actions/checkout@v4`, `actions/setup-node@v4` (the repo's CI already uses v7); upload-artifact v4 / download-artifact v4.

## Runtime State Inventory

Not a rename/refactor/migration phase. Omitted.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|---|---|---|---|---|
| Node | scripts, tests, esbuild metafile | yes (but older than the repo's pin) | 24.22.2 here; repo pins 26 (`.node-version`) | tests ran green here: `ci.test.ts` + `release.test.ts` 34 passed |
| pnpm | running scripts | yes | 12.18.0 | — |
| esbuild (workspace install) | metafile experiment | yes | 0.28.2 | — |
| `gh` (authenticated, read-only use) | resolving SHAs, `gh release create --help` | yes | 2.93.0 | — |
| Dart SDK | `pnpm notices` Dart half, `test:dart` | **no** | — | none locally: prove in CI (`dart` job, release build). Unit-test pure functions with fixture JSON |
| Flutter | fixtures | no | — | CI |
| Network to nodejs.org | pinned Node download in `pnpm notices` | CI yes; not exercised here | — | `build.ts` already requires it |

**Missing dependencies with no fallback:** none for planning. The Dart half of the script and the attestation cannot be run on this machine; the first CI run (notices) and the first release (attestation, Phase 4) prove them.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `gh attestation verify` works for a public repository without `gh auth login` | Summary / docs wording | README/website text promises a command that needs a login; Phase 4 verifies on the real release and can add the line |
| A2 | In a private repository on a Free/Pro/Team plan the attest step **fails** (is not silently skipped) | Pattern 5 | Documented as "not available"; if it skipped, a guard would be pointless anyway. Not observed here |
| A3 | `https://github.com/<repo>/releases/latest/download/<file>` ignores pre-releases like the REST "latest release" does | REL-04 | Install scripts could pick a beta; check once with the first real pre-release or in Phase 4 |
| A4 | esbuild writes metafile keys with `/` on Windows | Pattern 1 | Mitigated by the defensive `replaceAll('\\', '/')` |
| A5 | The Dart SDK's `LICENSE` is the only licence text shipped for the embedded runtime; third-party code compiled into the Dart VM (e.g. zlib, BoringSSL) is not enumerated in it | Pattern 4 | A notices gap the maintainer may want to accept or extend (Open Question 3) |
| A6 | The `uses:`-comment quoting bug in Dependabot (quoted values: SHA updated, comment not) is still present | Pattern 8 | Only a cosmetic stale comment; the test requires unquoted `uses:` anyway |
| A7 | The pinned Windows zip and Unix tarball for Node 26.13.0 contain `LICENSE` at their root (confirmed from build scripts and from an extracted 26.15.0 archive, not from the 26.13.0 archives themselves) | Pattern 4 | The script fails loudly with a clear message if absent |

## Open Questions (RESOLVED)

1. **`actions/attest` instead of the `attest-build-provenance` wrapper?**
   - Known: v4.2.2 of the wrapper only calls `actions/attest@v4.2.1` and its README says new implementations should use `actions/attest`. Same inputs, same permissions, same output.
   - Unclear: whether the user wants the locked name or the direct action.
   - Recommendation: keep the locked decision (`attest-build-provenance`, SHA `4d101475…`) in the plan; list the swap (`actions/attest`, SHA `1e69f48a…`, `# v4.2.2`) as an option to confirm. The test should check the action name against one constant.
   RESOLVED: use `actions/attest` directly (D-15).

2. **Artifact actions: latest v4 or current majors?**
   - Known: CONTEXT says "latest release of each action's current major", and `@v4` is their current ref; but Node 20 is gone from Actions, and only release.yml uses them (so there is no "ci.yml major" to follow). Latest are `upload-artifact` v7.0.2 and `download-artifact` v8.0.2. Release notes: v7 only adds an optional `archive: false` input; download v8 makes a hash mismatch an error by default and skips unzipping non-zip downloads; download v5 changed paths only for downloads **by artifact id** (the workflow downloads all artifacts by pattern with `merge-multiple`).
   - Unclear: nothing runs release.yml before a tag, so a regression would surface at the first release.
   - Recommendation: use the current majors (v7/v8) to be consistent with "one current version of each action"; accept the risk, since the release is re-runnable and Phase 4 is the first real run. If the user prefers zero risk, v4.6.2 / v4.3.0 (SHAs above) are the fallback.
   RESOLVED: move to the current majors, upload-artifact v7 and download-artifact v8 (D-16).

3. **Dart runtime third-party notices.**
   - Known: `dart-sdk/LICENSE` is the 26-line Dart BSD text; the AOT runtime embeds more third-party code.
   - Unclear: whether the maintainer wants more than the SDK's own LICENSE (decision says SDK licence).
   - Recommendation: follow the decision; say in the notices header that the Dart SDK's licence is the one the SDK distributes. Revisit only if a user asks.
   RESOLVED: ship the Dart SDK licence with a note and link to Dart's published third-party notices, stated as a known limit (D-17).

4. **Installers drop the notices.** `install.sh`/`install.ps1` extract the archive and copy only `helpwright` and `helpwright_dart_helper` into the install folder; `LICENSE`, `NOTICE` and `THIRD-PARTY-NOTICES` stay in the downloaded archive. The decision only requires them in the archive. Copying them next to the binaries would be a separate change to both scripts and their tests; out of scope unless the user asks.
   RESOLVED: the notices ship in every archive only; the install scripts are unchanged (D-18).

5. **Repository state.** A read-only `gh api repos/CodeCleverOG/helpwright` at research time reported an empty (size 0), public repository. If the real code repository will be that one, attestations and `gh attestation verify` can be proven before Phase 4's launch work; confirm in Phase 4.
   RESOLVED: confirmed in Phase 4; nothing in this phase depends on it (D-07).

## Validation Architecture

Skipped: `workflow.nyquist_validation` is `false` in `.planning/config.json`. Test guidance for the planner is under "Code Examples". Existing tests to extend: `packages/cli/test/ci.test.ts` (triggers, permissions, scripts, Flutter/Dart versions, pnpm setup, per-job limits, the `changes` filter) and `packages/cli/test/release.test.ts` (workflow vs install scripts; keep the literal strings it asserts). Quick run: `node node_modules/vitest/vitest.mjs run packages/cli/test/ci.test.ts packages/cli/test/release.test.ts` (34 tests, about 7 s here). Gate: `pnpm check`.

## Security Domain

`security_enforcement` is enabled (ASVS level 1). This phase has no authentication, sessions or user input; the relevant surface is the release supply chain.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---|---|---|
| V2 Authentication | no | — |
| V3 Session Management | no | — |
| V4 Access Control | yes (CI token scope) | least-privilege `permissions:`; `id-token`/`attestations` only on the build job; publish job `contents: write` only |
| V5 Input Validation | yes (small) | tag name and licence files are data: no `${{ }}` in `run:`, use env vars; the notices script treats files as text only |
| V6 Cryptography | yes | do not hand-roll: Sigstore via `actions/attest*`; SHA-256 pins; existing `SHA256SUMS` check in the installers |
| V14 Config / dependency | yes | SHA-pinned actions, Dependabot, lockfile installs (`--frozen-lockfile`) |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---|---|---|
| Mutable tag of a third-party action re-pointed to malicious code | Tampering | full 40-character SHA pin + test + Dependabot (cooldown) |
| Third-party action receiving `id-token: write` | Elevation | pin it; give the permission only to the build job |
| Tag-name injection into a shell step | Tampering | `GITHUB_REF_NAME` read as an environment variable inside `run` (already so); new steps follow suit |
| Attestation proves origin, not safety | Repudiation (overclaim) | docs must say what it proves: this repository's release workflow built this archive; not that the code is safe or audited |
| Unattested release from a private/fork context | Spoofing | no skip guard; the attest step fails the build job |
| Dependabot-proposed bump to a compromised release | Tampering | grouped weekly PR reviewed by a person; CI runs on the PR; default 3-day cooldown |

## Sources

### Primary (HIGH confidence)
- Repository files read this session: `.github/workflows/{ci,release,pages}.yml`, `scripts/build.ts`, `scripts/build-helper.ts`, `packages/cli/test/{ci,release,main}.test.ts`, `packages/cli/package.json`, `packages/core/package.json`, `analyzers/dart/pubspec.{yaml,lock}`, `install.sh`, `install.ps1`, `CHANGELOG.md`, `CONTRIBUTING.md`, `.prettierrc.json`, `.prettierignore`, `vitest.config.ts`, `tsconfig.json`
- `gh api` (read-only): releases/latest and `git/ref/tags/*` of every action listed; `action.yml` of `withastro/action`, `actions/attest-build-provenance`, `pnpm/action-setup`, `dart-lang/setup-dart`; README of `actions/attest` and `actions/attest-build-provenance` at v4.2.2; release notes of upload/download-artifact
- A local esbuild run with `scripts/build.ts`'s options plus `metafile: true`
- dart-lang/pub `lib/src/command/deps.dart` (master and the revision pinned by Dart SDK 3.11.5's `DEPS`); dart-lang/sdk `sdk/BUILD.gn`; dart-lang/setup-dart `lib/main.dart`; nodejs/node `Makefile` and `vcbuild.bat` on `v26.x`
- `gh release create --help`, `gh attestation verify --help` (gh 2.93.0)

### Secondary (MEDIUM confidence)
- docs.github.com artifact-attestations how-to (permissions, `gh attestation verify -R`); cli.github.com manual `gh_attestation_verify` (flags, examples)
- docs.github.com REST releases ("latest release is the most recent non-prerelease, non-draft release")
- docs.github.com Dependabot options reference (groups, cooldown, directory); github.blog changelog 2022-10-31 (Dependabot updates version comments); github.blog changelog 2026-09-24 (Node 20 no longer available)
- dart.dev pub-deps and environment-variables pages
- pub.dev API per-version `pubspec.dependencies` (used to compute the expected 18-package closure)

### Tertiary (LOW confidence)
- Search-result summary of a dependabot-core report on quoted `uses:` values (A6); Dart package_config file format taken from pub's source via search results (`rootUri` may be relative to the config file)

## Metadata

**Confidence breakdown:**
- Standard stack / pins: HIGH. Every SHA resolved with `gh api` this session.
- Notices (npm, Node): HIGH. Metafile run and licence files read.
- Notices (Dart): MEDIUM. JSON shape and closure rule from pub's source, licence layout from an existing pub cache listing; `dart pub deps --json` was not executed.
- Attestations: MEDIUM. Inputs and permissions read from the action; private-repo behaviour and `gh attestation verify` authentication are documented/assumed, proven in Phase 4.
- Pitfalls: HIGH for workflow/test ones, MEDIUM for Dart path resolution.

**Research date:** 2026-12-11
**Valid until:** 2026-12-18 for the action versions and SHAs (fast-moving; re-resolve when executing); 30 days for the rest
