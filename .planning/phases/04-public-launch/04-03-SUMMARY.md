---
phase: 04-public-launch
plan: 03
subsystem: docs
tags: [readme, website, starlight, diagrams, svg, positioning]
status: complete

requires:
  - phase: 04-public-launch
    provides: "Plans 01 and 02: the website without a stage label, Test results, the 0.1.0 changelog"
provides:
  - The "Why Helpwright" table D-16 fixes, identical in the README and the website's docs home, comparing with your agent alone
  - D-17's opening sentence in both openings, and "the same way every time and with no AI" and "every fact cited and checked" in both
  - "Deterministic" bold once per surface, in the table's Starts from row; the README's and the home page's first trust items say it in plain words
  - The first diagram (light and dark), its desc and both README alt texts naming the edge at each step, with no geometry change
  - The same edge wording in the README's How it works, the website's How it works diagram, caption and step 2, and the home page's steps and third pillar
affects: [04-04, LNCH-01]

actuals:
  tokens: 3300
  tasks: 2
  commits: 2

tech-stack:
  added: []
  patterns:
    - "Diagram edits change only the text between tags: the SVG with its text stripped equals the one at the merge base with main"

key-files:
  created: []
  modified:
    - README.md
    - website/src/content/docs/docs/index.mdx
    - website/src/pages/index.astro
    - .github/assets/what-helpwright-makes-light.svg
    - .github/assets/what-helpwright-makes-dark.svg
    - website/src/components/FlowDiagram.astro
    - website/src/content/docs/docs/concepts/how-it-works.mdx

key-decisions:
  - "Edit tables C and E were applied verbatim; D-16's table replaced the README's nine and the docs home's eight table lines"
  - "In the README's text diagram the scan note keeps its three-space indent after the box; only the words changed, so the line is longer by the extra words"
  - "## Unreleased stays empty on purpose: this phase's changes are the 0.1.0 entry itself (D-05)"

requirements-completed: []

duration: 2min
completed: 2026-12-11
---

# Phase 4 Plan 03: Why Helpwright, the opening and the edge at each step Summary

**The README and the docs home now share D-16's "Why Helpwright" table against "Your agent alone", open with "Asked alone, your agent writes from whatever it reads, and nothing checks it.", and every diagram and step names the same edge: a deterministic app graph with no AI, every fact cited and checked, only what a change touched rewritten.**

## Performance

- **Duration:** about 2 min
- **Started:** 2026-12-11T13:02:58Z
- **Completed:** 2026-12-11T13:04:06Z (plus the summary)
- **Tasks:** 2
- **Files modified:** 7

## Accomplishments

- **Table (C4):** the nine lines of D-16, copied verbatim (two spaces in the first cell included), replace the table in `README.md` and `website/src/content/docs/docs/index.mdx`. `sed` over header to Cost row gives nine lines in each, and `diff` of the two prints nothing. The old "What you get" row is gone; the docs home's separate `## What you get` section stays.
- **Openings (C1 to C3):** both end their first paragraph with D-17's sentence; "from scratch" is gone from both files. Both say the app graph is made "the same way every time and with no AI" and the manual has "every fact cited and checked".
- **Deterministic (C5, C6):** bold exactly once per file, in the `| **Starts from** |` row. The README's first trust bullet is now "**Same code, same app graph.**" and the home page's first trust item "Same code, same graph", each keeping "deterministic" in plain words.
- **First diagram (E1 to E4), light and dark:** scan box "a deterministic app graph, no AI", knowledge base line "· every fact cited and checked", update line "only what it touched is rewritten" (with "After a code change," and `helpwright diff` above it as before). The desc says the same. Each SVG changed 4 lines (desc, scan, update, knowledge base); the agent's box is untouched; the light SVG still has 83 lines.
- **README (E5 to E7):** both image alt texts carry the new words; the text diagram says "a deterministic app graph", "(only what it touched is rewritten)" and "every fact cited and / checked by helpwright validate", with every box-drawing character in place; step 2 says "with every fact cited".
- **Website (E7 to E9):** `FlowDiagram.astro`'s three notes and its screen-reader caption, step 2 in `how-it-works.mdx` and in the home page's `steps[1]`, the home page's scan step ("Same code, same graph.") and its third pillar ("Only what a change touched is rewritten.").

## Diagram renders

Both SVGs were rendered to PNG with the website's sharp (`/private/tmp/helpwright-04/light.png` and `dark.png`) and viewed:

- "a deterministic app graph, no AI" sits inside the scan box, centred under `helpwright scan`, with margin on both sides.
- "· every fact cited and checked" ends inside the knowledge base frame, on the line after `.helpwright/kb/`, touching nothing.
- "only what it touched is rewritten" sits centred under the agent's box, below "After a code change," and `helpwright diff`, about as wide as the agent's box text.
- Nothing else moved; the dark render matches the light one in layout.

One thing seen that this plan did not change: sharp's renderer drops the leading space in the section pills' second `tspan` ("Overview· what the app is for"). It is the same at the merge base, and browsers keep the space.

## Task Commits

1. **Task 1: The "Why Helpwright" table, the opening and "deterministic"**: `docs: compare Helpwright with your agent alone` (README.md, the docs home, index.astro; the index.astro change is the one trust line)
2. **Task 2: The edge at each step**: `docs: name Helpwright's edge at each step of the diagrams` (the two SVGs, README.md, FlowDiagram.astro, how-it-works.mdx, index.astro)

The commit count (2) was measured with `git rev-list --count` from the plan's starting commit. Following the plan's output rule for this public repository, no commit ids are recorded here.

## CHANGELOG

`## Unreleased` stays empty on purpose for the first release: this phase's changes are the 0.1.0 entry itself (D-05), so no line was added.

## Verification

- Task 1 and Task 2 automated verify commands: both passed.
- Acceptance checks: `grep -n -i '\*\*deterministic'` prints only the `| **Starts from** |` line in each file; `git diff --numstat` from the merge base with main over `.github/assets` lists only the two diagram SVGs, 4 added and 4 removed each; the text-stripped SVG diff against the merge base prints nothing for both themes; light and dark differ only in lines 5 to 13; each commit lists only its planned files.
- No word `website/scripts/check-content.mjs` rejects is in the edited website files.
- `git status --porcelain --untracked-files=no` was empty after the last task commit. No commit message has a Co-Authored-By line or a planning id.
- Not run here: the website build, `astro check` and the link checks (the website can't be built locally). CI's `Website` job runs them on the pull request. No test reads this wording, so `pnpm test` was not re-run for a docs-only change.

## Decisions Made

None beyond the plan. Edit tables C and E were applied exactly.

## Deviations from Plan

None. The plan was carried out exactly as written.

## Issues Encountered

None.

## Known Stubs

None.

## Next Phase Readiness

- Plan 04's grep for personal paths and planning ids should cover these seven files.
- End-of-phase human check: view the README in light and dark mode on the pull request and confirm the three new diagram lines sit in their spaces.

---
*Phase: 04-public-launch*
*Completed: 2026-12-11*

## Self-Check: PASSED

All seven modified files exist; both task commits are on the branch.
