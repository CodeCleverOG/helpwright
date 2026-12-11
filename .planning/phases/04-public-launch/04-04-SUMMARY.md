---
phase: 04-public-launch
plan: 04
subsystem: release
tags: [launch, release, github-pages, checklist, attestation, install]
status: complete

requires:
  - phase: 04-public-launch
    provides: "Plans 01 to 03: no stage label, Test results, the 0.1.0 changelog, the Why Helpwright table and the edge wording"
provides:
  - The launch checklist, ticked by the maintainer's results
  - CONTRIBUTING's Releasing section pointing to the checklist, with the website sync in the dating step
  - The project notes saying 0.1.0 and "test results"
  - The website live on GitHub Pages, the About box filled, a ruleset on main
  - Helpwright 0.1.0 released, attested and installed with the one-line command
affects: [LNCH-01, LNCH-02, LNCH-03, LNCH-04]

actuals:
  tokens: 9000
  tasks: 3
  commits: 3

tech-stack:
  added: []
  patterns:
    - "Maintainer-only launch steps live as boxes in the checklist; agents only record the results"

key-files:
  created:
    - .planning/phases/04-public-launch/04-LAUNCH-CHECKLIST.md
  modified:
    - CONTRIBUTING.md
    - .planning/PROJECT.md

key-decisions:
  - "The maintainer added two pull requests before the tag: #2 (launch touch-ups and the changelog date) and #3 (the empty Unreleased heading removed)"
  - "The changelog was dated in #2 together with the touch-ups, not in a pull request of its own"
  - "One leftover in history accepted: the first commit's STATE.md held a commit id from the private repository"
  - "pnpm check:full was not run on a machine with Flutter; its parts run in CI and the release build ran in the release workflow"

requirements-completed: [LNCH-01, LNCH-02, LNCH-03, LNCH-04]

duration: about 1 h 15 min (Task 1 to the release, mostly the maintainer's steps)
completed: 2026-12-11
---

# Phase 4 Plan 04: The launch Summary

**Helpwright 0.1.0 is public: the website is live on GitHub Pages, the repository has its description, website and topics and a ruleset on `main`, and `v0.1.0` published a normal release with five attested archives and `SHA256SUMS` that installs with one command on macOS, Linux and Windows.**

## Performance

- **Completed:** 2026-12-11
- **Tasks:** 3 (1 by an agent, 2 maintainer checkpoints)
- **Files changed by agents:** 3, plus this summary

## Accomplishments

### Task 1: the checklist, the release steps and the project notes (agent)

- `04-LAUNCH-CHECKLIST.md` written with 17 boxes in launch order.
- `CONTRIBUTING.md`: step 3 of "Releasing (maintainers)" now runs `pnpm sync` in `website/` after dating, and a last paragraph links the checklist.
- `.planning/PROJECT.md`: the four lines that said beta now say 0.1.0 and "test results".

### Task 2: Pages, the merge, the website, the About box, the rule on main (maintainer)

- Files and history reviewed over every commit: no personal paths (only the made-up test values), no secrets or key files, no private app or repository names, one author. One leftover, accepted: the first commit's `.planning/STATE.md` held a commit id from the private repository. GSD has since rewritten the file, so only that commit's history has it.
- GitHub Pages turned on before the merge (Source: GitHub Actions).
- Pull request #1, "Get ready for the 0.1.0 release": all five checks passed; merged as a merge commit on 2026-12-11.
- The `Website` run on `main` passed. The home page, `/docs/`, `/docs/reference/test-results/`, `/docs/changelog/`, `og.png` and `llms.txt` answer 200; the home page has no "beta"; `install.sh` and `install.ps1` on `main` answer 200.
- `gh repo view CodeCleverOG/helpwright --json description,homepageUrl,repositoryTopics,visibility`:
  - description: "Helpwright turns your app's code into a complete user manual, writes the FAQs from it, and keeps both up to date when the code changes."
  - homepageUrl: `https://codecleverog.github.io/helpwright/`
  - topics (12): claude-code, cli, codex, cursor, dart, developer-tools, documentation, faq, flutter, help-center, knowledge-base, user-manual
  - visibility: PUBLIC. The repository opens signed out.
- Ruleset `main`, active: a pull request is required (0 approvals), the five checks are required (`Lint, types and unit tests`, `Flutter fixtures`, `Dart helper`, `Which parts changed`, `Website`), force pushes and deletion are blocked. Branches are deleted on merge.
- The version files all say 0.1.0.

### Task 3: the date, the tag, the release, the download and the install (maintainer)

- Changelog dated `## 0.1.0 — 2026-12-11` in #2, with the website copy synced.
- Tag `v0.1.0` pushed from `main` at the merge of #3.
- The `Release` run passed: `Build linux-arm64`, `Build linux-x64`, `Build macos-arm64`, `Build macos-x64`, `Build windows-x64`, `Attest the archives`, `Publish the release`.
- Release "helpwright 0.1.0", published 2026-12-11, not a pre-release, not a draft. Its notes are the changelog's 0.1.0 section. Its six files:
  - `helpwright-macos-arm64.tar.gz`
  - `helpwright-macos-x64.tar.gz`
  - `helpwright-linux-x64.tar.gz`
  - `helpwright-linux-arm64.tar.gz`
  - `helpwright-windows-x64.zip`
  - `SHA256SUMS`
- Download check: both macOS archives match `SHA256SUMS`; `gh attestation verify` with `--signer-workflow CodeCleverOG/helpwright/.github/workflows/release.yml --source-ref refs/tags/v0.1.0` passes. The archive holds `helpwright`, `helpwright_dart_helper`, `LICENSE`, `NOTICE` and `THIRD-PARTY-NOTICES` (3585 lines); the x64 binaries print `helpwright 0.1.0` and `helpwright_dart_helper 0.1.0`.
- One-line install, checked by the maintainer: on macOS (Intel) the installer fetched `helpwright-macos-x64.tar.gz`, installed 0.1.0 and the Claude Code skill, and `helpwright --version` printed `helpwright 0.1.0`. On Linux and Windows the install also works.
- The website's changelog page shows `0.1.0 — 2026-12-11`.

## Task Commits

1. **Task 1:** `docs: add the 0.1.0 launch checklist and point the release steps at it` (the checklist, `CONTRIBUTING.md`) and `docs: update the project notes for 0.1.0` (`.planning/PROJECT.md`)
2. **Tasks 2 and 3:** maintainer steps in GitHub; no agent commit
3. **Record:** `docs: record the 0.1.0 launch` (the ticked checklist and this summary)

Following the plan's output rule for this public repository, no commit ids are recorded here.

## Verification

Run read-only on 2026-12-11, after the maintainer's steps:

- Task 2's automated verify: passed. Pages `build_type` is `workflow`; the home page and the test results page answer 200; visibility PUBLIC with the website link; description and topics set; `main` is protected and has a `required_status_checks` rule.
- Task 3's automated verify: passed. `main`'s `CHANGELOG.md` and the website copy have `## 0.1.0 — 2026-12-11`; the tag is on the remote; the release is not a pre-release and holds exactly the six files; the latest-release download of `SHA256SUMS` answers 200.
- The attestation and the installs are the maintainer's report.

## Checklist: what stays unticked

- **`pnpm check:full` passes:** not run, because no machine with Flutter was at hand. Its parts run in CI on every pull request (lint, types, unit tests, Flutter fixtures, Dart helper), and the release build ran in the release workflow.
- **Optional social preview:** not uploaded.

Every other box is ticked.

## CHANGELOG

Per D-05, no line was added for this phase: its changes are the 0.1.0 entry itself. `## Unreleased` stayed empty on purpose for the first release, and the maintainer then removed the empty heading in #3 (see Deviations).

## Decisions Made

- The maintainer accepted the leftover commit id in the first commit's `.planning/STATE.md` rather than rewrite public history.

## Deviations from Plan

All decided by the maintainer:

1. **Two more pull requests before the tag.** #2: the docs header wordmark, the README opening and support tagline, "What you get" back as the last row of "Why Helpwright", the stacks line including the web, and the changelog dated 2026-12-11 and synced. #3: the empty `## Unreleased` heading removed; `CONTRIBUTING.md` and the pull request template say to add it above the latest release when it is missing. Both green and merged.
2. **The changelog was dated in #2** together with the touch-ups, not in a pull request of its own.
3. **`## Unreleased` removed** instead of left empty (D-05 had it stay empty for the first release).
4. **`pnpm check:full` not run** on a machine with Flutter; its box stays unticked with a note.

## Issues Encountered

None. Every release job passed on the first run.

## Known Stubs

None.

## Next Phase Readiness

- Phase 4 is ready for verification.
- Optional, any time: upload `website/public/og.png` as the social preview.

---
*Phase: 04-public-launch*
*Completed: 2026-12-11*

## Self-Check: PASSED

The checklist, `CONTRIBUTING.md` and `.planning/PROJECT.md` exist; both Task 1 commits are on the branch; the release, tag, website and repository settings were checked read-only on 2026-12-11.
