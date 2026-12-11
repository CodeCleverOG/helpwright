# Requirements: Helpwright

**Defined:** 2026-12-11
**Core Value:** Docs users can trust: every fact cites the code or the app graph, unknowns are written down as gaps instead of guessed, and nothing ships until a person approves it.

## v1 Requirements

Milestone 1: the public release (v0.1). Each maps to a roadmap phase.

### Continuous integration

- [x] **CI-01**: A contributor's pull request automatically runs lint, type checks and the unit tests, and shows pass or fail on the PR
- [x] **CI-02**: A pull request also runs the Flutter fixture tests (golden artifacts) in a job with Flutter installed
- [x] **CI-03**: A pull request also runs the Dart helper's own tests and `dart analyze`
- [x] **CI-04**: A pull request that changes the website builds it and runs its content and link checks

### Release trust

- [x] **REL-01**: A user can read the licences of every third-party component bundled in the binaries in `THIRD-PARTY-NOTICES`
- [x] **REL-02**: A user can verify that a release binary was built by this repository's release workflow (GitHub build attestation, checked with `gh attestation verify`)
- [x] **REL-03**: Every GitHub Action in the workflows is pinned to a full commit SHA
- [x] **REL-04**: A contributor can read how Helpwright is versioned: semantic versioning (before 1.0, a minor version for new features and breaking changes, a patch for fixes), what counts as breaking (commands, flags, exit codes, `--json` output, `helpwright.yaml` keys, file formats, skill behaviour), that a change to scan output is always called out in the changelog, that `schema_version` moves only with a format change, and that pre-releases (`vX.Y.Z-beta.N`) are published as GitHub pre-releases that `install.sh` never picks

### Launch

- [x] **LNCH-01**: The website is deployed on GitHub Pages from this repository and reachable at its public address
- [x] **LNCH-02**: The repository has its description, website link and topics set
- [x] **LNCH-03**: The repository is public
- [x] **LNCH-04**: A first tagged release exists, and the one-line install commands (macOS, Linux, Windows) install that release

### Contributors

- [x] **CONT-01**: A contributor can read in `CONTRIBUTING.md` how to pick up and carry out work with GSD (`.planning/`, phases, plans), and that maintainers own the roadmap
- [x] **CONT-02**: A contributor opening an issue gets a template for bug reports and one for feature or package requests
- [x] **CONT-03**: A contributor opening a pull request gets a template with the checks to run and what to describe

## v2 Requirements

Deferred: not in this milestone's roadmap.

### Hardening (from `.planning/codebase/CONCERNS.md`)

- **HARD-01**: Interrupted writes can't leave the artifacts half-written
- **HARD-02**: Approval writes the FAQs and `content.lock` so they can't fall out of step
- **HARD-03**: The scan doesn't delete the legacy `.helpwright/model/` folder without checking it
- **HARD-04**: Stale ignore entries for folders that aren't in this repository are removed

### Product (from the README's "What's next")

- **PROD-01**: A next mobile stack (React Native, Kotlin or Swift)
- **PROD-02**: In-app support chatbot, help center, Flutter support package, every language, docs checks in pull requests

## Out of Scope

| Feature | Reason |
|---------|--------|
| Paid code signing (Apple notarization, Windows Authenticode) | Build attestations first; signing later if users ask |
| Splitting the engine file or other large refactors | Not needed to ship; risky right before a release |
| Importing earlier plans or design docs | A fresh, public start; the code and public docs are the source of truth |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| CI-01 | Phase 1 | Complete |
| CI-02 | Phase 1 | Complete |
| CI-03 | Phase 1 | Complete |
| CI-04 | Phase 1 | Complete |
| REL-01 | Phase 2 | Complete |
| REL-02 | Phase 2 | Complete |
| REL-03 | Phase 2 | Complete |
| REL-04 | Phase 2 | Complete |
| CONT-01 | Phase 3 | Complete |
| CONT-02 | Phase 3 | Complete |
| CONT-03 | Phase 3 | Complete |
| LNCH-01 | Phase 4 | Complete |
| LNCH-02 | Phase 4 | Complete |
| LNCH-03 | Phase 4 | Complete |
| LNCH-04 | Phase 4 | Complete |

**Coverage:**
- v1 requirements: 14 total
- Mapped to phases: 14
- Unmapped: 0

---
*Requirements defined: 2026-12-11*
*Last updated: 2026-12-11 after roadmap creation*
