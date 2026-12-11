---
phase: 03-contributor-workflow
plan: 01
subsystem: contributor-workflow
tags: [github-issue-forms, pull-request-template, contributing, claude-md, gsd]
requires: []
provides:
  - Bug report and feature or package request issue forms, with a chooser that allows no blank issue
  - Pull request template with the checks and what to describe
  - A "Planned work" section in CONTRIBUTING.md and a "Working through GSD" section in CLAUDE.md
  - A unit test that keeps the forms valid for GitHub and keeps CLAUDE.md the only agent instructions file
affects: [public-release]
actuals:
  tokens: 8500
  tasks: 3
  commits: 3
status: complete
tech-stack:
  added: []
  patterns:
    - "Issue forms are parsed as YAML 1.1 in a unit test, as GitHub reads them"
key-files:
  created:
    - .github/ISSUE_TEMPLATE/bug_report.yml
    - .github/ISSUE_TEMPLATE/feature_request.yml
    - .github/ISSUE_TEMPLATE/config.yml
    - .github/pull_request_template.md
    - packages/cli/test/contributing.test.ts
  modified:
    - CONTRIBUTING.md
    - CLAUDE.md
key-decisions:
  - "The orchestrator asked for the test file and the three form files in one commit, so no commit on the branch has a failing test; the RED run was done locally first"
  - "claude_md_path in the GSD config stays as it is; the test fails if a second CLAUDE.md appears or a GSD marker comment lands in the root file"
requirements-completed: [CONT-01, CONT-02, CONT-03]
---

# Phase 3 Plan 1: Contributor workflow Summary

Two GitHub issue forms (bug report; feature or package request) with a no-blank-issue chooser, a pull request template, a "Planned work" section in CONTRIBUTING.md and a "Working through GSD" section in the root CLAUDE.md, with a unit test that checks the forms against GitHub's rules.

## What was built

- **Issue forms.** `bug_report.yml` asks for the version, what was run, expected and actual, the screen or widget and `file:line`, the OS, the Flutter version and a small repro app, and ends with a required privacy checkbox. `feature_request.yml` asks what is wanted, what it is for, a package name and version, and a small example, with the same checkbox. `config.yml` turns blank issues off and links to the docs website. Labels are `bug` and `enhancement`, which GitHub creates by default.
- **Pull request template.** What changed and why, the related issue or plan, how it was tested, and a six-line checklist (`pnpm check`, a fixture for a new rule, `pnpm schemas` and a CHANGELOG entry for a format change, a line under `## Unreleased`, docs, no private code or keys).
- **CONTRIBUTING.md.** The reporting section now points at the issue chooser and lists what each form asks (adding OS and Flutter version); the last "Making a change" bullet names the pull request template; a new "Planned work" section says what lives in `.planning/`, that maintainers own `PROJECT.md`, `REQUIREMENTS.md` and `ROADMAP.md`, how to take work, and how to carry it out with GSD or by hand. Versioning and Releasing are byte-identical to before.
- **CLAUDE.md.** A "Working through GSD" section (the four recommended commands, a pointer to CONTRIBUTING.md for everyone else, a pointer to `.planning/codebase/`) and a `.planning/` row in the repository map. Only lines were added.
- **Test.** `packages/cli/test/contributing.test.ts` has a `formProblems` helper that encodes GitHub's form rules, tests for the chooser, labels, fields, required flags and the privacy checkbox, ten rejection cases for the helper, and two checks that `.claude/CLAUDE.md` does not exist and the root `CLAUDE.md` holds no GSD marker comment.

## Deviations from Plan

### Orchestrator adjustment

**1. Task 1 committed once instead of twice.** The plan asked for a RED commit with only the test file and a GREEN commit with the forms. As directed by the orchestrator, the RED run was done locally (9 form tests failed, 13 passed, because the folder did not exist) and the test file was committed together with the three form files, so no commit has a failing test. The branch has three product commits instead of four.

### Auto-fixed issues

None. The plan's texts were copied as written; prettier changed only the test file's formatting.

## Verification

- `vitest run packages/cli/test/contributing.test.ts`: 22 of 22 pass.
- `prettier --check` on `.github` and the test file: clean. `eslint` on the test file: clean.
- `tsc`: no error in the new test file. The other errors come from this worktree having no workspace links (`zod`, `@helpwright/core` cannot be resolved).
- The Task 2 and Task 3 automated checks (greps, section order, byte-identical Versioning and Releasing, additions-only diff of CLAUDE.md, no Corepack mention in `.planning/codebase/`) all pass.
- No personal path, planning id or install command in any edited file.

## Limits of this run

The tools were run by path from the main checkout, because the worktree has no `node_modules`. The full `vitest run` fails in 33 files here for the same reason (`@helpwright/core` and `zod` are not resolvable from the worktree), not because of this change. The full `pnpm lint`, `pnpm typecheck` and `pnpm test` still need one run from the main checkout after merge.

## Known Stubs

None.

## Threat Flags

None. The security-reporting channel (T-03-06, accepted in the plan) is still open for the launch checklist: no security policy or private vulnerability reporting exists yet, and the issue forms offer no private route.

## Self-Check: PASSED

All seven files exist and the three product commits are in the branch history.
