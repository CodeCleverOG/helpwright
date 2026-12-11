# Phase 3: Contributor workflow - Context

**Gathered:** 2026-12-11
**Status:** Ready for planning

<domain>
## Phase Boundary

A newcomer learns how the project is run and how to pick up work through GSD; issue and pull request forms ask for what maintainers need; the root `CLAUDE.md` gains a short GSD section. Covers CONT-01 to CONT-03 and Phase 3's success criterion 4. No workflow, code or website changes.

</domain>

<decisions>
## Implementation Decisions

Taken by the orchestrator with recommended defaults while the user was away; listed for the user's review. The CLAUDE.md merge was agreed with the user earlier ("keep best of both files in root claude.md").

### CONTRIBUTING.md (CONT-01)
- **D-01:** A new section, "Planned work", after "Making a change": the roadmap and plans live in `.planning/` and are public (`PROJECT.md`, `REQUIREMENTS.md`, `ROADMAP.md`, `STATE.md`, `phases/<NN>-<name>/` with CONTEXT, RESEARCH, PLAN and SUMMARY files, `codebase/` for the stack and conventions). Maintainers own `PROJECT.md`, `REQUIREMENTS.md` and `ROADMAP.md`; contributors propose changes to them in an issue first.
- **D-02:** How to take work: comment on the phase's or plan's issue (or open one) to say you're taking it, then work it through. With GSD (Claude Code and the other agents GSD supports): `/gsd-execute-phase <N>` for a planned phase, `/gsd-quick` for a small fix, `/gsd-debug` for a bug. Without GSD: read the plan's PLAN.md and follow its tasks by hand; the same checks apply. GSD is a convenience, never a requirement.
- **D-03:** Link GSD's public project page for installing it; no install command copied into the repo.
- **D-04:** Plain, short, the same tone as the rest of CONTRIBUTING.md; no internal ids.

### Issue templates (CONT-02)
- **D-05:** `.github/ISSUE_TEMPLATE/` with GitHub issue forms (YAML): `bug_report.yml` (what you ran incl. `helpwright --version`, the command or agent prompt, expected vs actual, for a wrong or missing fact the screen or widget and `file:line`, OS, Flutter version; a checkbox that no private code or keys are pasted; a pointer to a small reproducing app) and `feature_request.yml` (feature or package support: what for, the package name and version for a package request, a small example). `config.yml` with `blank_issues_enabled: false` and a contact link to the docs website.
- **D-06:** Labels named in the forms: `bug`, `enhancement` (GitHub defaults), so no label setup is needed.

### Pull request template (CONT-03)
- **D-07:** `.github/pull_request_template.md`: what changed and why, how it was tested; a checklist: `pnpm check` passes; a fixture for a new engine or profile rule; `pnpm schemas`, updated examples and a CHANGELOG entry for a format change; a CHANGELOG line under `## Unreleased` for a user-visible change; docs updated; no private code, names or keys. Plus a line naming the related issue or plan.

### CLAUDE.md (success criterion 4)
- **D-08:** Root `CLAUDE.md` stays the only agent instructions file. Add a short "Working through GSD" section: planned work lives in `.planning/`; the entry commands (`/gsd-quick`, `/gsd-fast`, `/gsd-debug`, `/gsd-execute-phase`); worded as the recommended way, not a gate ("If you use GSD, …; without it, follow CONTRIBUTING.md"), never "do not edit outside GSD". Add one line pointing to `.planning/codebase/` for the stack, conventions and architecture detail. Don't copy GSD's generated stack, conventions or architecture text: CLAUDE.md and ARCHITECTURE.md already hold the authoritative versions.
- **D-09:** No GSD marker comments (`<!-- GSD:...-->`) in CLAUDE.md; if GSD later regenerates its guide, the maintainer merges by hand.
- **D-10:** A test (existing doc tests, if any, else a small one in `packages/cli/test/`) checks the issue forms parse as YAML with the required keys, and that `.claude/CLAUDE.md` does not exist. Keep it small.

### Claude's Discretion
- Exact wording and section order; form field ids.

</decisions>

<code_context>
## Existing Code Insights

- `CONTRIBUTING.md`: "Reporting a problem" lists what a report needs (D-05 mirrors it); "Making a change"; "Versioning"; "Releasing".
- `CLAUDE.md`: sections What Helpwright is, Read before changing code, Repository map, Commands, Design rules, Terminology, Engineering standards.
- `.planning/codebase/`: STACK, INTEGRATIONS, ARCHITECTURE, STRUCTURE, CONVENTIONS, TESTING, CONCERNS.
- `.github/`: `workflows/`, `dependabot.yml`, `assets/`. No `ISSUE_TEMPLATE/` or PR template yet.
- `website/scripts/check-content.mjs` bans some words in website docs; this phase doesn't touch the website.

</code_context>

<specifics>
## Specific Ideas

- Content is copied as-is into the public repository CodeCleverOG/helpwright: links use that repository; no commit SHAs of this repository, no private names or paths.
- `.planning/codebase/STACK.md` may still mention corepack in places: fix any such stale line while here.

</specifics>

<deferred>
## Deferred Ideas

- A CODEOWNERS file, issue labels beyond GitHub's defaults, a discussion forum: maintainer decisions for launch.

</deferred>
