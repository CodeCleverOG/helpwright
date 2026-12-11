# Phase 2: Release trust - Context

**Gathered:** 2026-12-11
**Status:** Ready for planning

<domain>
## Phase Boundary

Anyone who downloads a release can see what is bundled in the binaries and check that this repository's release workflow built them, every workflow action is pinned to a commit, and contributors have a written versioning guideline. Covers REL-01 to REL-04. The first real release, and checking an attestation on it, are Phase 4.

</domain>

<decisions>
## Implementation Decisions

Taken by the orchestrator with recommended defaults, while the user was away; listed here for the user's review.

Each decision has an id (D-01 to D-18) so the plans can cite it; the ids were added at planning time and change no wording.

### Third-party notices (REL-01)
- **D-01:** A script, `scripts/third-party-notices.ts`, writes `THIRD-PARTY-NOTICES` from what is actually bundled, never by hand:
  - the CLI binary: the npm packages in the esbuild bundle (from esbuild's metafile, so only what is bundled, not devDependencies), each with its licence text from `node_modules`; and the Node.js runtime the binary embeds (its `LICENSE`, which already covers Node's own bundled components), from the pinned Node build `scripts/build.ts` downloads;
  - the Dart helper: the packages it depends on (`dart pub deps --json`, non-dev), each with its licence text from the pub cache, and the Dart SDK's licence (the helper is compiled with `dart compile exe`, which embeds the Dart runtime).
- **D-02:** The release workflow runs the script and puts `THIRD-PARTY-NOTICES` in every archive, next to `LICENSE` and `NOTICE` (which also go in each archive). It is generated where Dart and the pub cache exist (CI and release runners); this machine has no Dart, so it is not committed as a generated file that contributors must regenerate.
- **D-03:** The CI `dart` job (or a dedicated step) runs the script so a broken notices step fails a pull request, not a release.
- **D-04:** A missing licence file for a bundled package stops the script with the package's name: a gap, never a guess.

### Build attestations (REL-02)
- **D-05:** The release workflow's build job attests every archive with `actions/attest-build-provenance` (SHA-pinned like every action), with `id-token: write` and `attestations: write` on that job only; the workflow default stays `contents: read`. (The action is `actions/attest` per D-15.)
- **D-06:** Install docs (README and the website's installation page) show the `gh attestation verify <archive> --repo CodeCleverOG/helpwright` command and say what it proves. The public repository's name is fine in public docs.
- **D-07:** Attestations need a public repository, so this phase checks the workflow structure with tests; Phase 4 runs `gh attestation verify` on the real release.

### Pinned actions (REL-03)
- **D-08:** Every `uses:` in `ci.yml`, `release.yml` and `pages.yml` names a full 40-character commit SHA, resolved from the action's release tag with `gh api`, with `# vX.Y.Z` after it. Versions: the latest release of each action's current major (release.yml's `@v4` actions move to the majors ci.yml uses, so all workflows use one version of each action). (The artifact actions' majors are set by D-16.)
- **D-09:** A test (in `ci.test.ts` or a new `workflows.test.ts`) fails if any `uses:` in any workflow is not a 40-character SHA with a version comment.
- **D-10:** A `.github/dependabot.yml` for `github-actions` (weekly, grouped into one pull request) keeps the pins current, so pinning doesn't freeze actions forever.

### Versioning guideline (REL-04)
- **D-11:** `CONTRIBUTING.md` gets a short "Versioning" section: semantic versioning; before 1.0 a minor version for new features and breaking changes and a patch for fixes; what counts as breaking (commands, flags, exit codes, `--json` output, `helpwright.yaml` keys, file formats, skill behaviour); a change to scan output is always called out in the changelog, because it makes `helpwright diff` flag approved docs; `schema_version` moves only with a format change; every user-visible pull request adds a line under `## Unreleased` in `CHANGELOG.md`; 1.0 when CLI flags, `--json` output and file formats are stable enough to promise compatibility.
- **D-12:** Pre-releases: a tag `vX.Y.Z-beta.N` (matching the version files) is published as a GitHub pre-release (`gh release create --prerelease` when the version has a `-`), so `releases/latest` and the install scripts keep pointing at the latest stable release. A test checks the release workflow does this.
- **D-13:** The existing release checks (tag equals the version, a dated CHANGELOG section) keep working for pre-release versions.

### Small consistency fix from the phase 1 review
- **D-14:** `website/package.json` `engines.node` becomes `>=26`, matching `.node-version` and `website/README.md`.

### Decisions after research
Taken by the orchestrator on the research's open questions; they amend the decisions above where they say so.
- **D-15:** The release build job uses `actions/attest` directly (GitHub's recommendation; `actions/attest-build-provenance` v4 is only a wrapper of it), not the wrapper. Same inputs (`subject-path`), the same permissions as D-05, and no guard: in a repository where attestations are unavailable the step fails rather than being skipped.
- **D-16:** `release.yml`'s `actions/upload-artifact` and `actions/download-artifact` move to their current majors, v7 and v8 (Node 20 is removed from GitHub Actions), not to the latest v4.
- **D-17:** The Dart runtime: `THIRD-PARTY-NOTICES` includes the Dart SDK's `LICENSE` (from `dart-sdk/LICENSE`) and a short note that the runtime `dart compile exe` builds into the helper also contains third-party code whose licenses the Dart SDK publishes in its source, with the link. Stated as a known limit, not hidden.
- **D-18:** The install scripts keep copying only the two programs. `LICENSE`, `NOTICE` and `THIRD-PARTY-NOTICES` ship in every archive only (not as a separate release asset), and the README and the website say so.

### Claude's Discretion
- Script structure, output layout of `THIRD-PARTY-NOTICES` (grouped by binary, one entry per package with name, version, licence identifier and full text), test file names.

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `scripts/build.ts`: esbuild bundle of the CLI (can emit a metafile) and the pinned Node download (`NODE_VERSION`, cached in `node_modules/.cache/helpwright-build`).
- `scripts/build-helper.ts`: `dart compile exe` for the helper.
- `.github/workflows/release.yml`: per-platform build and pack, then the publish job (checksums, notes from CHANGELOG, `gh release create`); `packages/cli/test/release.test.ts` checks it against the install scripts.
- `packages/cli/test/ci.test.ts`: YAML-parsing workflow tests to extend for pins.

### Established Patterns
- Workflows explain themselves in a header comment; commands live in the repository's scripts.
- Bundled npm runtime dependencies are only `yaml` and `zod` (plus the workspace's own `@helpwright/core`); the helper depends on `analyzer`, `crypto`, `path` and their transitive packages.

### Integration Points
- `release.yml` build job (notices into each archive, attestations), publish job (pre-release flag), `ci.yml` (notices step), `pages.yml` (pins), `CONTRIBUTING.md`, `README.md`, website installation page, `website/package.json`.

</code_context>

<specifics>
## Specific Ideas

- The content is copied as-is into the public repository: no commit SHAs of this repository, no private names. Action commit SHAs are public upstream ids and fine.
- Work only in the repository, ~/.claude and /private/tmp; no SDK or tool downloads on this machine. Dart-dependent steps are proven by the next CI run.

</specifics>

<deferred>
## Deferred Ideas

- Code signing and notarization (paid certificates): out of scope for this milestone.
- An SBOM file per release: possible later; the notices and attestations cover this milestone's goal.

</deferred>
