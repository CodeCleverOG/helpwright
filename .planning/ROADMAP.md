# Roadmap: Helpwright

## Overview

Helpwright 0.1.0 beta already works: the scan, the Dart helper, the skill, the knowledge-base checks, approval, export, the release builds and the website all exist. This milestone closes the gap between that code and a public release people can trust and contribute to. It starts by checking every pull request automatically, so the rest of the work lands against a green bar. It then adds what a user needs to trust the binaries (licence notices, build attestations, pinned actions), gives contributors a guide and templates for working through GSD, and ends with the launch: the repository goes public, the website goes live, and `v0.1.0` is tagged so the one-line install works.

## Milestones

- 🚧 **v0.1 Public release** - Phases 1-4 (in progress)

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: CI on pull requests** - Every pull request runs lint, types, unit tests, the Flutter fixtures, the Dart helper's checks and the website checks (completed 2026-12-11)
- [x] **Phase 2: Release trust** - Licence notices for what the binaries bundle, build attestations on release archives, workflow actions pinned to commit SHAs (completed 2026-12-11)
- [x] **Phase 3: Contributor workflow** - CONTRIBUTING explains working through GSD; issue and pull request templates exist (completed 2026-12-11)
- [x] **Phase 4: Public launch** - Launch checklist, public repository with its metadata, website on GitHub Pages, first tagged release that the one-line install fetches (completed 2026-12-11)

## Phase Details

### Phase 1: CI on pull requests

**Goal**: Every pull request is checked automatically, so the rest of this milestone, and every contribution after it, lands against a visible pass or fail.
**Depends on**: Nothing (first phase)
**Requirements**: CI-01, CI-02, CI-03, CI-04
**Success Criteria** (what must be TRUE):
  1. Opening or updating a pull request starts CI automatically, and the pull request shows pass or fail for lint, type checks and the unit tests.
  2. The same pull request runs the Flutter fixture tests in a job with Flutter installed, so a change that alters a scan's output without updating its golden files fails the check.
  3. The same pull request runs `dart analyze` and the Dart helper's own tests, so a helper change that breaks either fails the check.
  4. A pull request that changes `website/` builds the site and runs its content and link checks, and a failed check fails the pull request; a pull request that doesn't touch the website skips that job.
  5. A pull request that changes nothing of its own passes every check, so CI starts green.

**Plans**: 3/3 plans complete

Plans:
- [x] 01-01-PLAN.md — `ci.yml` (check, fixtures, dart, changes, website jobs) and `ci.test.ts`; pnpm from `pnpm/action-setup` in `ci.yml` and `release.yml`
- [x] 01-02-PLAN.md — setup docs say Node 26 and pnpm 10 or later (no `enable` step); the repository maps name `ci.yml`
- [x] 01-03-PLAN.md — local run of every job command possible here, then the maintainer pushes and reports the first CI runs (green, and the expected failures)

### Phase 2: Release trust

**Goal**: Anyone who downloads a release can see what is bundled in the binaries and check that this repository's release workflow built them.
**Depends on**: Phase 1 (the new CI workflows are pinned too, and a green CI guards these changes)
**Requirements**: REL-01, REL-02, REL-03, REL-04
**Success Criteria** (what must be TRUE):
  1. `THIRD-PARTY-NOTICES` lists every third-party component bundled in the binaries (the CLI binary and the Dart helper) with its licence, and a reader can match any bundled dependency to an entry.
  2. The release workflow creates a GitHub build attestation for every release archive, and the docs show the `gh attestation verify` command a user runs on a downloaded archive. (Attestations need a public repository, so the end-to-end check on a real release is part of Phase 4.)
  3. Every `uses:` line in every workflow (CI, release, website) names a full 40-character commit SHA, with the version it stands for in a comment, and none refers to a tag or branch.
  4. `CONTRIBUTING.md` has a short "Versioning" section with the rules in REL-04, and every user-visible pull request adds a line under `## Unreleased` in `CHANGELOG.md`. A pre-release tag (`vX.Y.Z-beta.N`) is published as a GitHub pre-release, so `releases/latest` and the install scripts keep pointing at the latest stable release.

**Plans**: 3/3 plans complete

Plans:
- [x] 02-01-PLAN.md — `scripts/third-party-notices.ts` (`pnpm notices`) writes `THIRD-PARTY-NOTICES` from the esbuild bundle, the pinned Node, the helper's non-dev Dart packages and the Dart SDK; `build.ts` shares its Node and esbuild code (wave 1)
- [x] 02-02-PLAN.md — every action pinned to a commit with a test and Dependabot; release archives attested with `actions/attest`; pre-releases published as GitHub pre-releases; the Versioning section in `CONTRIBUTING.md` (wave 1)
- [x] 02-03-PLAN.md — `pnpm notices` in CI and the release build, `LICENSE`/`NOTICE`/`THIRD-PARTY-NOTICES` in every archive, README and website docs and CHANGELOG; then the orchestrator pushes the phase branch and reads the CI run (wave 2)

### Phase 3: Contributor workflow

**Goal**: A newcomer can learn how this project is run and how to pick up work through GSD, and the issue and pull request forms ask for what maintainers need.
**Depends on**: Phase 1 (the pull request template points at the checks CI runs)
**Requirements**: CONT-01, CONT-02, CONT-03
**Success Criteria** (what must be TRUE):
  1. `CONTRIBUTING.md` explains how to pick up and carry out work with GSD (where phases and plans live in `.planning/`, how to take one and work it through), and says that maintainers own `PROJECT.md`, `REQUIREMENTS.md` and `ROADMAP.md`.
  2. Opening a new issue offers a bug-report template and a feature or package request template, each asking for what `CONTRIBUTING.md` asks reporters to include.
  3. Opening a pull request pre-fills a template with the checks to run (`pnpm check`, a fixture for a new rule, a CHANGELOG entry for a format change) and what to describe.
  4. The root `CLAUDE.md` stays the only agent instructions file (no `.claude/CLAUDE.md`). It keeps its own content and gains the useful parts of GSD's generated guide: a short "Working through GSD" section naming the entry commands (`/gsd-quick`, `/gsd-fast`, `/gsd-debug`, `/gsd-execute-phase`) as the way to do planned work, worded so contributors who don't use GSD are not blocked, and a pointer to `.planning/codebase/` for the stack, conventions and architecture details.

**Plans**: 1/1 plans complete

Plans:
- [x] 03-01-PLAN.md — issue forms (bug report, feature or package request, no blank issues) with a test of GitHub's form rules and of a single `CLAUDE.md`; the pull request template; "Planned work" in `CONTRIBUTING.md`; "Working through GSD" in `CLAUDE.md` (wave 1)

### Phase 4: Public launch

**Goal**: The repository is public with its website live and a first tagged release that anyone can install with one command. A maintainer, not an agent, makes the repository public in GitHub settings; this phase prepares for that and records a checklist.
**Depends on**: Phase 1, Phase 2, Phase 3 (launch comes last, after everything else is in place)
**Requirements**: LNCH-01, LNCH-02, LNCH-03, LNCH-04
**Success Criteria** (what must be TRUE):
  1. A launch checklist is recorded in the repository and each item is ticked by a maintainer before the repository is made public: tracked files and history reviewed for secrets, personal paths, private app names and internal notes (`.planning/` included), CI green, `pnpm check:full` passing, version files and a dated CHANGELOG section agreeing on 0.1.0 (the first public release: `CHANGELOG.md` is reset to an empty `## Unreleased` and one `## 0.1.0 — <date>` entry describing what that version does, without the history from before the repository was public), GitHub Pages source set to GitHub Actions.
  2. A signed-out visitor can open the repository, and sees its description, the website link and its topics.
  3. The website is reachable at its GitHub Pages address, and the install commands and links on it point at working locations.
  4. Pushing the `v0.1.0` tag publishes a release with the archives for all five platforms and `SHA256SUMS`, and the one-line install command on macOS, Linux and Windows installs it, so `helpwright --version` prints `helpwright 0.1.0`.
  5. `gh attestation verify` succeeds on an archive downloaded from that release, which proves Phase 2's attestations end to end.
  6. "Beta" is no longer a product label: 0.1.0 is a normal release, and the social preview image's label drops "Beta". "Beta results" is "Test results" everywhere (the README section and the website page at `docs/reference/test-results` with its sidebar entry and links). Code comments about the private beta's file format stay.
  7. The "Why Helpwright" section (the README and the website's docs home page) is reviewed before launch: each claim is accurate and backed by the test results or the design (what it adds over a coding agent alone: every screen covered with gaps listed, facts checked against the code, repeatable output, `helpwright diff` for updates, a person approving every answer), the comparison is with a coding agent alone (no separate limits line for now, by the maintainer; Flutter-only stays visible in the badges and "Supported today"), and the README and the website say the same thing.
  8. Helpwright's edge over a coding agent alone is stated where readers meet it, not only in "Why Helpwright": the diagrams, the README's opening and "How it works", and the website's home and docs home name the specific advantage at each step. For example, the first diagram's scan box (`.github/assets/what-helpwright-makes-{light,dark}.svg`, now "the app graph and gaps, no AI") says "a deterministic app graph and gaps, no AI"; the agent step says it writes from checked facts; the diff step says only what a change touched is rewritten. Each wording stays short, true and consistent between the README, the website and the SVG descriptions and alt texts.

**Plans**: 4/4 plans complete

Plans:
- [x] 04-01-PLAN.md — "beta" dropped as a label on the website: the site config and its readers, footers, llms.txt, the docs home, and the social image re-rendered (wave 1)
- [x] 04-02-PLAN.md — "Test results" everywhere (the website page, its sidebar entry and links, the README section and badge), and `CHANGELOG.md` reset to one undated 0.1.0 section with its website copy and a test that keeps the copy current (wave 2)
- [x] 04-03-PLAN.md — the "Why Helpwright" table and opening line in the README and the docs home, "deterministic" bold once, and the edge at each step in the first diagram (light and dark), its alt texts and both How it works pages (wave 3)
- [x] 04-04-PLAN.md — the launch checklist, the Releasing pointer and the project notes, local checks of the branch, then the maintainer's checkpoints: Pages, the merge, the About box, the rule on `main`, the dated changelog, the `v0.1.0` tag, the attestation and the three-system install (wave 4, not autonomous)

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. CI on pull requests | 3/3 | Complete    | 2026-12-11 |
| 2. Release trust | 3/3 | Complete    | 2026-12-11 |
| 3. Contributor workflow | 1/1 | Complete    | 2026-12-11 |
| 4. Public launch | 4/4 | Complete    | 2026-12-11 |
