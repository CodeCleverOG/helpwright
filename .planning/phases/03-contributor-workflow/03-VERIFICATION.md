---
phase: 03-contributor-workflow
verified: 2026-12-11T04:58:00Z
status: passed
score: 4/4 must-haves verified
covered_files:
  - .github/ISSUE_TEMPLATE/bug_report.yml
  - .github/ISSUE_TEMPLATE/config.yml
  - .github/ISSUE_TEMPLATE/feature_request.yml
  - .github/pull_request_template.md
  - .planning/phases/03-contributor-workflow/03-01-PLAN.md
  - .planning/phases/03-contributor-workflow/03-01-SUMMARY.md
  - CLAUDE.md
  - CONTRIBUTING.md
  - packages/cli/test/contributing.test.ts
covered_digest: "v3:sha256:6605058668963c8d6a8cfc0479c973f536a7806dd98949b761970cab4170d5b4"
behavior_unverified: 0
overrides_applied: 0
re_verification: false
---

# Phase 3: Contributor workflow Verification Report

**Phase Goal:** A newcomer can learn how this project is run and how to pick up work through GSD, and the issue and pull request forms ask for what maintainers need.
**Verified:** 2026-12-11T04:58:00Z
**Status:** passed
**Re-verification:** No, initial verification

Everything below was read from the files in the repository and from commands run during this verification. SUMMARY.md was used only to find the files.

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | `CONTRIBUTING.md` explains how to pick up and carry out work with GSD (where phases and plans live in `.planning/`, how to take one and work it through) and says maintainers own `PROJECT.md`, `REQUIREMENTS.md` and `ROADMAP.md` | VERIFIED | `CONTRIBUTING.md` lines 39-54, "## Planned work", sits between "Making a change" (line 18) and "Versioning" (line 56). It lists `PROJECT.md`, `REQUIREMENTS.md`, `ROADMAP.md`, `STATE.md`, `phases/<NN>-<name>/` (CONTEXT, RESEARCH, PLAN, SUMMARY) and `codebase/`. Line 47: "Maintainers own `PROJECT.md`, `REQUIREMENTS.md` and `ROADMAP.md`. To change what is planned, open an issue first." Lines 49-54: take work by commenting on its issue; with GSD `/gsd-execute-phase <N>`, `/gsd-quick`, `/gsd-debug`; without GSD, follow the PLAN files by hand; "GSD is a convenience, never a requirement." Every file it names exists and is tracked: `.planning/{PROJECT,REQUIREMENTS,ROADMAP,STATE}.md`, `.planning/codebase/` (7 files), `.planning/phases/`. The GSD link `https://github.com/open-gsd/gsd-core` resolves to a public repository (read-only `gh api` returned `private: false`). |
| 2 | Opening a new issue offers a bug-report template and a feature or package request template, each asking for what `CONTRIBUTING.md` asks reporters to include | VERIFIED | `.github/ISSUE_TEMPLATE/` holds exactly `bug_report.yml`, `feature_request.yml`, `config.yml`. `config.yml` has `blank_issues_enabled: false` and one contact link. The bug form's ids in order are `version, command, expected, actual, fact, os, flutter, repro, privacy`. These cover each item in the CONTRIBUTING.md list (lines 9-12): `helpwright --version` and the command or agent prompt, expected and actual, screen or widget and `file:line`, OS, Flutter version. The form also asks for a small reproducing app, as CONTRIBUTING.md line 16 recommends. The feature form (`kind, need, package, example, privacy`) matches CONTRIBUTING.md line 14: what it is for, a package's name and version, and a small example. Both forms carry a required "no private code, keys or tokens" checkbox. Labels are `bug` and `enhancement`. |
| 3 | Opening a pull request pre-fills a template with the checks to run (`pnpm check`, a fixture for a new rule, a CHANGELOG entry for a format change) and what to describe | VERIFIED | `.github/pull_request_template.md` is in the location GitHub reads. Sections: "What changed and why", "Related issue or plan:", "How it was tested", and a checklist with `pnpm check` passes; a fixture in `fixtures/` for a new engine rule or profile line; a format change needs `pnpm schemas`, updated examples and a `CHANGELOG.md` entry; a line under `## Unreleased` for a change users see or a change to scan output; docs updated; no private code, names, paths or keys. |
| 4 | Root `CLAUDE.md` is the only agent instructions file; it keeps its own content and gains "Working through GSD" naming `/gsd-quick`, `/gsd-fast`, `/gsd-debug`, `/gsd-execute-phase`, worded so contributors without GSD are not blocked, plus a pointer to `.planning/codebase/` | VERIFIED | `git ls-files` lists one instructions file, `CLAUDE.md`. `.claude/CLAUDE.md` is absent (the `.claude/` directory on disk holds only an untracked `settings.local.json` and `worktrees/`, git-ignored). `CLAUDE.md` lines 67-82 hold the section, placed between "Commands" and "Design rules". The table names all four commands. Wording is "If you use GSD, it is the recommended way"; "Without GSD, follow CONTRIBUTING.md ... The design rules and `pnpm check` apply either way." A grep for gate wording (`outside GSD`, `only through GSD`, `must use GSD`, `do not edit`) in `CLAUDE.md` and `CONTRIBUTING.md` finds nothing. Line 82 points to `.planning/codebase/`. A new map row (line 44) covers `.planning/`. The commit's stat is `CLAUDE.md | 18 +++`, insertions only, so existing content is intact. `grep '<!-- GSD'` in `CLAUDE.md` finds nothing. |

**Score:** 4/4 truths verified, 0 behavior-unverified.

### Plan-level truths (03-01-PLAN.md must_haves)

| Truth | Status | Evidence |
|-------|--------|----------|
| Exactly two forms, no blank issue, one chooser link to the docs site | VERIFIED | Directory listing and `config.yml` contents. |
| Bug report asks for everything CONTRIBUTING.md's "Reporting a problem" lists | VERIFIED | See truth 2. `CONTRIBUTING.md` lines 5-16 were rewritten to match the form, so they stay in step. |
| Both forms require the privacy confirmation, labelled `bug` and `enhancement` | VERIFIED | Both have a `checkboxes` element `privacy` with `required: true`. The test asserts this. |
| PR template covers the plan's checklist | VERIFIED | See truth 3. |
| CONTRIBUTING.md explains planned work, ownership, how to take work, GSD never required | VERIFIED | See truth 1. |
| A test fails when a form breaks GitHub's rules, loses its privacy checkbox, or `.claude/CLAUDE.md` appears | VERIFIED | `packages/cli/test/contributing.test.ts` parses with `yaml` version 1.1 (as GitHub does). The `formProblems` helper encodes the rules; ten rejection cases and the two agent-instruction checks are included (see below). |

### GitHub issue-form rules, checked by reading the YAML

- Both forms have top-level `name`, `description`, `labels`, `body` only, with no keys outside GitHub's allowed set.
- Each body has at least one input-taking element. Markdown elements carry `attributes.value` and no `id`.
- Element ids are unique and use only letters, digits, `-` and `_`. Labels are unique and non-empty, and none contains "password".
- Dropdowns offer non-empty, unique options with no "None". Checkbox options have a label and a boolean `required`.
- `validations` holds only `required: true`. No unquoted boolean-like scalar is used where a string is meant. The placeholder that contains a colon is quoted.
- `config.yml` uses only `blank_issues_enabled` and `contact_links` (`name`, `url`, `about`).

One limit: the rules are checked against GitHub's documented syntax. The forms were not rendered by GitHub, because issue forms are read from a repository's default branch.

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `.github/ISSUE_TEMPLATE/bug_report.yml` | VERIFIED | 72 lines, 9 asked fields, contains `helpwright --version`. |
| `.github/ISSUE_TEMPLATE/feature_request.yml` | VERIFIED | 44 lines, contains "Package name and version". |
| `.github/ISSUE_TEMPLATE/config.yml` | VERIFIED | Contains `blank_issues_enabled: false`. |
| `.github/pull_request_template.md` | VERIFIED | Contains "`pnpm check` passes". |
| `CONTRIBUTING.md` | VERIFIED | "Planned work" present. Reporting section points at `issues/new/choose`. Versioning and Releasing remain. |
| `CLAUDE.md` | VERIFIED | "Working through GSD" present, plus the `.planning/` map row. |
| `packages/cli/test/contributing.test.ts` | VERIFIED | 299 lines, 22 tests, not a stub. It reads the real forms. |

### Key Link Verification

| From | To | Status | Details |
|------|----|--------|---------|
| Bug form | CONTRIBUTING.md "Reporting a problem" | WIRED | Same items. The test's field-id lists lock the form side. |
| Test | `.github/ISSUE_TEMPLATE/*.yml` | WIRED | `readdirSync` and `readFileSync` on the real folder, `version: '1.1'`. |
| PR template | CI checks and the Versioning rule | WIRED | Names `pnpm check` and `## Unreleased`, which CONTRIBUTING.md "Versioning" (line 63) requires. |
| CLAUDE.md "Working through GSD" | CONTRIBUTING.md "Planned work" | WIRED | Link `[CONTRIBUTING.md](CONTRIBUTING.md)` at line 80. |
| CLAUDE.md map row | "Working through GSD" section | WIRED | Anchor `#working-through-gsd` matches the heading. |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| The forms and the single-CLAUDE.md rule hold | `pnpm exec vitest run packages/cli/test/contributing.test.ts` | 22 passed, 0 failed | PASS |
| Whole unit suite still green | `pnpm test` | 39 files passed, 4 skipped; 1459 tests passed, 108 skipped | PASS |
| Test file passes the lint config | `pnpm exec eslint packages/cli/test/contributing.test.ts` | exit 0, no output | PASS |
| Forms and test are formatted | `pnpm exec prettier --check .github/ISSUE_TEMPLATE packages/cli/test/contributing.test.ts` | "All matched files use Prettier code style!" | PASS |

The test file covers: the folder holds exactly the three files; `blank_issues_enabled` is `false` with one docs link; each form has no `formProblems`; the labels; the exact field ids and required sets; the privacy checkbox (type, single option, `required: true`, wording); ten cases that the helper rejects (unknown key, missing description, markdown-only body, valueless markdown, id with a space, duplicate id, "Password" label, "None" option, unquoted `yes` label, a `validations` key other than `required`); `.claude/CLAUDE.md` absent; no `<!-- GSD:` marker in `CLAUDE.md`.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| CONT-01 | 03-01 | CONTRIBUTING explains picking up and carrying out work with GSD; maintainers own the roadmap | SATISFIED | Truth 1. |
| CONT-02 | 03-01 | Issue templates for bug reports and for feature or package requests | SATISFIED | Truth 2. |
| CONT-03 | 03-01 | Pull request template with the checks and what to describe | SATISFIED | Truth 3. |

No orphaned requirements: `REQUIREMENTS.md` maps only CONT-01 to CONT-03 to Phase 3, and the plan claims all three.

### Public-file leak scan

Run over the seven edited public files (the three forms, the PR template, `CONTRIBUTING.md`, `CLAUDE.md`, the test):

- Personal paths, usernames, the private repository name, `worktree`, requirement ids (`CONT-0x`), decision ids (`D-xx`), `Phase N` and 40-character hashes: no matches.
- Install commands (`npx`): none. No GSD install command is copied in.
- Links go only to `github.com/CodeCleverOG/helpwright`, `codecleverog.github.io/helpwright`, `github.com/open-gsd/gsd-core` and `semver.org`. No branch other than `main`.
- Commit messages of the three product commits (issue forms and test, planned-work and PR template, CLAUDE.md section) contain no `Co-Authored-By` or "Generated" trailer and no planning ids.
- `git grep -i corepack -- .planning/codebase/` prints nothing, so the stale-line note in the phase context needs no edit.

### Anti-Patterns Found

None. No TODO, FIXME, XXX, placeholder text or stub in the seven files.

### CI

Run 48676652903, on the private development repository. Its head contains the phase's three product commits and its SUMMARY commit. It was **still in progress** at verification time:

- Lint, types and unit tests: success (includes `pnpm test`, so the new test ran in CI).
- Which parts changed: success.
- Website: success.
- Dart helper: in progress (running `pnpm test:dart`).
- Flutter fixtures: in progress (running `pnpm test:fixtures`).

The two running jobs do not touch any file this phase changed (no engine, profile, helper or fixture changes), so they are not expected to be affected. Their final result is not recorded here.

### Advisory (not blocking)

- **Private security reports (accepted in the plan, T-03-06).** No security policy or private vulnerability reporting exists, and the issue chooser offers no private route. This is a maintainer setting for the launch. It belongs on Phase 4's checklist.
- **Render check after launch.** Issue forms only appear from the default branch of a repository where they exist. A quick look at "New issue" once the repository is public, or earlier on a scratch repository, would confirm GitHub shows both forms and no blank-issue option.
- **Docs links.** The forms and `config.yml` link to `codecleverog.github.io/helpwright`, which goes live in Phase 4. That is expected, not a gap.
- **Bookkeeping, outside this verification's scope.** `REQUIREMENTS.md` still shows CONT-01 to CONT-03 as Pending, and the ROADMAP progress table shows 0/1 for Phase 3. These are tracker updates for the orchestrator.
- **`claude_md_path`.** `.planning/config.json` still points GSD's generator at `./.claude/CLAUDE.md`, a deliberate choice recorded in the plan. If GSD ever writes that file, `contributing.test.ts` fails, as intended.

### Human Verification Required

None.

### Gaps Summary

No gaps. All four ROADMAP success criteria are met by files that exist, are substantive and are connected. The unit tests and the whole unit suite pass. The only open item is the final result of two CI jobs that were still running.

---

_Verified: 2026-12-11T04:58:00Z_
_Verifier: Claude (gsd-verifier)_
