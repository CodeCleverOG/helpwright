---
phase: 04-public-launch
plan: 02
subsystem: docs
tags: [readme, website, starlight, changelog, release, vitest]
status: complete

requires:
  - phase: 04-public-launch
    provides: "Plan 01: the website without a stage label"
provides:
  - The results page as docs/reference/test-results, titled "Test results", with its sidebar entry and every link
  - The README's "Test results" section, anchor, contents and teaser links, and a 0.1.0 version badge
  - CHANGELOG.md reset to an empty Unreleased and one undated 0.1.0 section of 11 bullets, and its website copy
  - A unit test that fails when the website's changelog differs from CHANGELOG.md
affects: [04-04, LNCH-01, LNCH-04]

actuals:
  tokens: 6000
  tasks: 3
  commits: 4

tech-stack:
  added: []
  patterns:
    - "The website's changelog page is only written by website/scripts/sync-from-helpwright.mjs; a unit test keeps it equal to CHANGELOG.md"

key-files:
  created:
    - website/src/content/docs/docs/reference/test-results.mdx (renamed from beta-results.mdx)
  modified:
    - website/astro.config.mjs
    - website/src/content/docs/docs/concepts/app-graph.mdx
    - website/src/content/docs/docs/concepts/updates.mdx
    - website/src/pages/index.astro
    - README.md
    - CHANGELOG.md
    - website/src/content/docs/docs/changelog.md
    - packages/cli/test/release.test.ts

key-decisions:
  - "The results page was renamed with git mv and no redirect was added: the website has never been deployed"
  - "## Unreleased stays empty on purpose for the first release, since this phase's changes are the 0.1.0 entry itself (D-05)"
  - "The 0.1.0 heading says 'unreleased' until tag day, so the release workflow refuses a v0.1.0 tag until a maintainer dates it (Plan 04)"

requirements-completed: []

duration: 4min
completed: 2026-12-11
---

# Phase 4 Plan 02: Test results and the 0.1.0 changelog Summary

**"Beta results" is now "Test results" on the website and in the README (page, slug, sidebar, links, footnote, badge `0.1.0`), and CHANGELOG.md is an empty Unreleased plus one undated 0.1.0 section of 11 bold-labelled bullets, synced to the website and guarded by a new unit test.**

## Performance

- **Duration:** about 4 min
- **Started:** 2026-12-11T12:58:36Z
- **Completed:** 2026-12-11T13:01:43Z (plus the summary)
- **Tasks:** 3
- **Files modified:** 9 (one of them renamed)

## Accomplishments

- Renamed `website/src/content/docs/docs/reference/beta-results.mdx` to `test-results.mdx` with `git mv` (git shows it as a rename, 90% similar), retitled it "Test results" and reworded its footnote to "Numbers from tests run in November–December 2026; re-measured for each release." The sidebar slug, both concept pages (`app-graph.mdx`, `updates.mdx`, whose heading is now "In the tests") and the landing page's results section, comment, footnote and link use the new name.
- In `README.md`: the version badge reads `0.1.0`; the section heading, the contents entry and the teaser link say "Test results" and point at `#test-results`; the footnote matches the website's.
- `git grep -i beta` over README.md, CHANGELOG.md and website/ (lockfile excluded) now finds only the pre-release example `0.2.0-beta.1`: in the README's "Where it installs" and on the website's installation page (CONTRIBUTING.md keeps its own). `git grep beta-results` over README.md and website/ finds nothing.
- `CHANGELOG.md` is the text of the plan's "Texts to write": the title and intro unchanged, an empty `## Unreleased`, and `## 0.1.0 — unreleased` with its sentence line and 11 bullets. No rename story, replaced command, migration note or old date is left.
- `website/src/content/docs/docs/changelog.md` was rewritten by `node scripts/sync-from-helpwright.mjs` (run from `website/`). The two `src/data/faq-export.*.json` files it also writes came out unchanged.
- New `describe('the changelog')` in `packages/cli/test/release.test.ts`: it drops the title the way the sync script does, takes the page text after the generated-file comment, and expects the two to be equal, with the message `run pnpm sync in website/`. No new import.

## Task Commits

1. **Task 1: The website's results page becomes "Test results"**: `docs: rename the website's beta results page to test results` (the rename plus four files)
2. **Task 2: The README's results section, links and badge**: `docs: rename the README's beta results to test results` (README.md only)
3. **Task 3 (test first)**: `test: check that the website shows the current changelog` (the test file only), then `docs: reset the changelog for the first public release` (CHANGELOG.md and the website copy only)

The commit count (4) was measured with `git rev-list --count` from the plan's starting commit. Following the plan's output rule for this public repository, no commit ids are recorded here.

## TDD runs of the changelog test

- **Before the CHANGELOG change:** `vitest run packages/cli/test/release.test.ts -t 'the changelog'` passed (1 passed). The website copy was current, so the test was committed green.
- **RED**, after writing CHANGELOG.md and before the sync: the same run exited 1 with `AssertionError: run pnpm sync in website/: expected 'Helpwright's CLI, its Dart analyzer …' to be 'Helpwright's CLI, its Dart analyzer …'`.
- **GREEN**, after the sync: `vitest run packages/cli/test/release.test.ts packages/cli/test/main.test.ts` passed (2 files, 66 tests), including the one-version test that needs `## 0.1.0 ` in CHANGELOG.md.

## The release gate and notes

- The 0.1.0 heading starts with `## 0.1.0 ` and says "unreleased". The release workflow's gate (`grep -q "^## $version .*unreleased"`) would refuse a v0.1.0 tag until a maintainer dates the heading on tag day (Plan 04).
- The workflow's own notes extraction (`awk -v v='## 0.1.0 ' ...`) gives the sentence line and exactly 11 bullets, each starting with a bold label.

## CHANGELOG

`## Unreleased` stays empty on purpose for the first release: this phase's changes are the 0.1.0 entry itself (D-05), so nothing was added under Unreleased.

## Verification

- Task 1, 2 and 3 verify commands: all passed.
- Acceptance checks: the Task 1 commit shows the page as a rename plus the other four files; the Task 2 commit lists only README.md; the two Task 3 commits list only the test file, then only CHANGELOG.md and the website copy; the four `-beta.1` example lines remain; the first four lines of CHANGELOG.md equal those at the merge base.
- `pnpm lint`, `pnpm typecheck` and `pnpm test` passed (39 test files passed, 4 skipped; 1460 tests passed, 108 skipped; the skips are the fixture and Dart suites, which are skipped by default).
- `git status --porcelain --untracked-files=no` was empty after the last task commit. No commit message has a Co-Authored-By line or a planning id.
- Not run here: the website build, `astro check` and the link checks (the website can't be built locally). CI's `Website` job runs them on the pull request and catches any missed link to the old page.

## Decisions Made

None beyond the plan. Edit table B and the CHANGELOG text were applied exactly.

## Deviations from Plan

None. The plan was carried out exactly as written.

## Issues Encountered

None.

## Known Stubs

None.

## Next Phase Readiness

- Plan 04 dates the `## 0.1.0 — unreleased` heading on tag day and re-runs the sync so the website copy and the new test agree.
- CI's `Website` job on the pull request should confirm the renamed page and its links build.

---
*Phase: 04-public-launch*
*Completed: 2026-12-11*

## Self-Check: PASSED

All created and modified files exist; the four task commits are on the branch.
