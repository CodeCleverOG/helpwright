---
phase: 01-ci-on-pull-requests
plan: 02
subsystem: docs
tags: [docs, pnpm, node, ci]

requires: []
provides:
  - "Setup instructions in CONTRIBUTING.md, README.md, CLAUDE.md, website/README.md and STACK.md say Node 26 and pnpm 10 or later, with no Corepack step"
  - "Repository maps in CLAUDE.md and ARCHITECTURE.md name the CI workflow"
affects: [01-03 first run on GitHub]

actuals:
  tokens: 1500
  tasks: 2
  commits: 2

key-files:
  modified:
    - CONTRIBUTING.md
    - README.md
    - CLAUDE.md
    - website/README.md
    - ARCHITECTURE.md
    - .planning/codebase/STACK.md

key-decisions:
  - "Docs state a version floor (pnpm 10 or later) and give no pnpm install command; pnpm's own default switches to the version package.json pins"

requirements-completed: [CI-01]

duration: 4min
completed: 2026-12-11
status: complete
commits: 2
---

# Phase 1 Plan 02: Setup docs without Corepack, CI named in the maps Summary

**No setup instruction mentions Corepack any more: contributors need Node 26 and pnpm 10 or later, which switches itself to the version `package.json` pins; both repository maps list `.github/workflows/ci.yml`.**

## Accomplishments

- `CONTRIBUTING.md` and `README.md` ("Build from source"): the sentence now reads "You need Node 26, pnpm 10 or later (install it any way you like; in this repository it switches itself to the version pinned in `package.json`) and Flutter:", and the `corepack enable` line is gone from each bash block.
- `CLAUDE.md`: the line under "Commands" gives the same floor. The repository-map row for `install.sh`, `install.ps1` and `.github/workflows/` now includes "the checks on every pull request (`ci.yml`)".
- `website/README.md`: "Node 22 or later" is replaced by Node 26 (pinned in `.node-version`) and pnpm 10 or later; `corepack enable` removed from the bash block.
- `.planning/codebase/STACK.md`: the package-manager and Development bullets use the same wording and name `pnpm/action-setup` for CI and the release build.
- `ARCHITECTURE.md`: a new repository-map row for `.github/workflows/ci.yml`, right after the `install.sh`, `install.ps1`, `release.yml` row.

## Task Commits

1. **Task 1: setup instructions say Node 26 and pnpm 10 or later** - `docs: drop Corepack from the setup steps; name Node 26 and pnpm 10 or later` (5 files, 6 insertions, 9 deletions: five sentence changes, three `corepack enable` lines removed, plus the second STACK.md bullet)
2. **Task 2: repository maps name the CI workflow** - `docs: name the CI workflow in the repository maps`

## Verification run here

| Check | Result |
|---|---|
| Task 1 `<automated>` command | Passes |
| Task 2 `<automated>` command, including the negative grep for personal paths and planning ids in `CLAUDE.md` and `ARCHITECTURE.md` | Passes |
| `git grep -i corepack` over the whole repository | Only the phase's own planning files and `packages/cli/test/ci.test.ts` (the test that forbids it) |
| `prettier --check` on the four edited Markdown files | Passes |
| Website build, unit suite | Not run, as the plan says: plan 01-03 runs them once both plans are in |

## Deviations from Plan

None. The plan was executed as written. One note on format: `plan_head_before` and `plan_head_after` are left out of the frontmatter because this plan forbids commit SHAs in the SUMMARY. `commits: 2` is measured from the plan's start ledger.

## Authentication gates

None.

## Known Stubs

None.

## Threat Flags

None. No new network endpoint, auth path or trust boundary. The docs give no pnpm install command, only a version floor (T-01-09), and the negative grep found no personal path or planning id in the edited public files (T-01-10).

## Issues Encountered

None.

## Self-Check: PASSED

- All six edited files present and tracked; the two task commits exist on the current branch; the working tree is clean apart from the untracked `.github/assets/logo-drafts/`.
