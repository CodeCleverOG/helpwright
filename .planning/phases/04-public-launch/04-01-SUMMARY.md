---
phase: 04-public-launch
plan: 01
subsystem: website
tags: [astro, starlight, llms-txt, og-image, sharp]
status: complete

requires: []
provides:
  - The website without a stage label: landing page, both footers, llms.txt details, docs home and the social image
  - A regenerated og.svg and og.png with the label line "v0.1.0 · Flutter · No API key · Runs 100% local"
affects: [04-02, 04-04, LNCH-01]

actuals:
  tokens: 1600
  tasks: 2
  commits: 2

tech-stack:
  added: []
  patterns:
    - "The social image is only ever written by website/scripts/render-assets.mjs from the site config"

key-files:
  created: []
  modified:
    - website/src/site.config.ts
    - website/src/pages/index.astro
    - website/src/components/Footer.astro
    - website/src/components/starlight/Footer.astro
    - website/scripts/render-assets.mjs
    - website/astro.config.mjs
    - website/src/content/docs/docs/index.mdx
    - website/assets/og.svg
    - website/public/og.png

key-decisions:
  - "The stage key and all four of its readers went in one commit, so no reader is left pointing at a missing key"
  - "No banner, component or config key was added (D-21)"
  - "No CHANGELOG line: ## Unreleased stays empty on purpose for the first release, since this phase's changes are the 0.1.0 entry itself, which Plan 02 writes (D-05)"

requirements-completed: []

duration: 3min
completed: 2026-12-11
---

# Phase 4 Plan 01: Drop the stage label from the website Summary

**The website shows 0.1.0 as a normal release: the stage key and its four readers are gone, llms.txt and the docs home state the version alone, and og.svg/og.png were re-rendered by the site's own script with the label "v0.1.0 · Flutter · No API key · Runs 100% local".**

## Performance

- **Duration:** about 3 min
- **Started:** 2026-12-11T12:55:32Z
- **Completed:** 2026-12-11T12:57:38Z (plus about one minute of lint, typecheck and unit tests)
- **Tasks:** 2
- **Files modified:** 9

## Accomplishments

- Removed `stage` from `website/src/site.config.ts` and every read of it: the landing page's pill and its `.pill` style rule, the site footer, the Starlight docs footer, and the asset script's label line. `git grep -n -w stage` over `website/src`, `website/scripts` and `website/astro.config.mjs` went from 5 lines to 0.
- The llms.txt `details` now read "Helpwright 0.1.0 supports Flutter apps. ..."; the docs home no longer ends its support paragraph with a sentence about the stage. The sidebar's results entry was left alone for Plan 02.
- Re-rendered the social image with `node scripts/render-assets.mjs` (run from `website/`, TMPDIR under `node_modules/.cache/tmp`). Only `og.svg` and `og.png` changed. `favicon.ico`, `apple-touch-icon.png` and `favicon.svg` came out byte-identical.
- Viewed the rendered `og.png` and compared it with the previous one. The only difference is the bottom label line, which now reads `v0.1.0 · Flutter · No API key · Runs 100% local`. Nothing else in the image moved.

## Task Commits

1. **Task 1: Drop the stage key from the site config and its four readers**: `docs: drop the beta label from the website` (5 files)
2. **Task 2: Say the version without a stage in llms.txt and the docs home, and re-render the social image**: `docs: say the version without a stage in llms.txt, the docs home and the preview image` (4 files)

The commit count (2) was measured with `git rev-list --count` from the plan's starting commit. Following the plan's output rule for this public repository, no commit ids are recorded here.

## Files Created/Modified

- `website/src/site.config.ts`: the `stage` key is gone; `version: '0.1.0'` is unchanged
- `website/src/pages/index.astro`: removed the pill span and the unused `.pill` rule; the eyebrow keeps its version line
- `website/src/components/Footer.astro`: version, then license
- `website/src/components/starlight/Footer.astro`: name and version
- `website/scripts/render-assets.mjs`: label line built from the version alone
- `website/astro.config.mjs`: llms.txt `details` without a stage
- `website/src/content/docs/docs/index.mdx`: dropped the sentence about the stage
- `website/assets/og.svg`, `website/public/og.png`: regenerated

## Verification

- Task 1 verify: passed (no reader of the key, no pill, labels as in Edit table A, version untouched, nothing under packages/, analyzers/, skills/, profiles/ or fixtures/ changed).
- Task 2 verify: passed (llms.txt and docs home text, new og.svg label, og.png changed, favicons unchanged, no uncommitted website file).
- `pnpm lint`, `pnpm typecheck` and `pnpm test` all passed (39 test files passed, 4 skipped; 1459 tests passed, 108 skipped; the skips are the fixture and Dart suites, which are skipped by default).
- `git status --porcelain --untracked-files=no` is empty. Neither commit message has a Co-Authored-By line or a planning id.
- Not run here: the website build, `astro check` and the link checks. The website can't be built locally because a native module is missing. CI's `Website` job runs them on the pull request.

## CHANGELOG

No CHANGELOG line was added. `## Unreleased` stays empty on purpose for the first release: this phase's changes make up the 0.1.0 entry itself, which Plan 02 writes (D-05).

## Decisions Made

None beyond the plan. Edit table A was applied exactly.

## Deviations from Plan

None. The plan was carried out exactly as written.

## Issues Encountered

None.

## Known Stubs

None.

## Next Phase Readiness

- Plan 02 can rename the results page and reset the changelog. The sidebar entry in `astro.config.mjs` is still untouched.
- The pull request needs a person to check `website/public/og.png`: the label line under the rule should read "v0.1.0 · Flutter · No API key · Runs 100% local".

---
*Phase: 04-public-launch*
*Completed: 2026-12-11*

## Self-Check: PASSED

All modified files exist; both task commits are on the branch.
