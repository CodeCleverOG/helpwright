# Helpwright

## What This Is

Helpwright is a technical writer that lives in your code. Its CLI reads an app's code with the language's own compiler tools and writes an **app graph** (every screen, action, text and path users meet, plus the **gaps** it couldn't work out, with `file:line`), with no AI at scan time. Your AI agent (Claude Code, Cursor or Codex), following the Helpwright skill, turns that graph into a **knowledge base** (the app's user manual) and writes the **FAQs** from it; a person approves them, and the CLI checks, finds what a code change affects, and exports. It is for app teams, support teams and agencies who need help content that matches what the app really does. Flutter is supported today.

## Core Value

Docs users can trust: every fact cites the code or the app graph, unknowns are written down as gaps instead of guessed, and nothing ships until a person approves it.

## Requirements

### Validated

<!-- What the code already does (0.1.0 beta). -->

- ✓ Deterministic scan of Flutter apps into the app graph and gaps (`helpwright scan`), byte-identical on the same code — existing
- ✓ Dart helper that reads code with Dart's analyzer and answers the Code Query API in NCM over JSON-RPC — existing
- ✓ Framework-agnostic engine driven by YAML profiles (Flutter core plus package modules) — existing
- ✓ Strict preflight with exit code 4 and the exact fix command; `helpwright prepare` on request — existing
- ✓ Resources: translations (gen-l10n, easy_localization, slang, GetX), `Info.plist`, entitlements, `AndroidManifest.xml` — existing
- ✓ The Helpwright skill for Claude Code, Cursor and Codex, installed by `helpwright skill install` — existing
- ✓ Knowledge base and FAQ checks (`helpwright validate`, `--fix`) — existing
- ✓ Approval by a person only, with `content.lock` hashes (`helpwright approve`) — existing
- ✓ Change detection that lists only the docs a code change touched (`helpwright diff`) — existing
- ✓ Export as `faq.json`, Markdown and Word (`helpwright export`) — existing
- ✓ Single-binary release builds for macOS, Linux and Windows with one-line installers — existing
- ✓ Public website (Astro + Starlight) with docs, roadmap and beta results — existing

### Active

<!-- Milestone 1: the public release (v0.1). -->

- [ ] Every pull request runs lint, types and unit tests in CI; the Flutter fixture tests and the Dart helper's tests run in CI too
- [ ] `THIRD-PARTY-NOTICES` lists the licences of everything the binaries bundle
- [ ] Release binaries can be verified beyond a checksum from the same release (build attestations), and workflow actions are pinned to commit SHAs
- [ ] The website is deployed on GitHub Pages from this repository
- [ ] The repository is public with its description and topics, and a first tagged release installs with the one-line command
- [ ] Contributors can work through GSD: CONTRIBUTING explains how, and issue and PR templates exist

### Out of Scope

<!-- For this milestone. Candidates for the next one live in the README's "What's next". -->

- New stacks (React Native, Kotlin, Swift, React, Next.js) — chosen after the release, from real demand
- In-app chatbot, help center, Flutter support package, every language, help desk sync — after the release
- Splitting the engine file or other large refactors — not needed to ship; risky right before a release
- Hardening from the concerns list (atomic writes for artifacts and approvals, the legacy `.helpwright/model/` delete, stale ignore entries) — deferred by the maintainers to keep the release quick; handled after it
- Code signing with paid certificates (Apple notarization, Windows Authenticode) — attestations first; signing later if users ask

## Context

- Version 0.1.0 beta. The CLI, core, the Dart helper and the skill share one version.
- Tested on 19 real Flutter apps in the beta (see the README's "Beta results").
- Codebase map: `.planning/codebase/` (stack, architecture, structure, conventions, testing, integrations, concerns). The concerns list holds the hardening work deferred until after the release.
- Contributor docs already exist: `README.md`, `ARCHITECTURE.md`, `profiles/README.md`, `fixtures/README.md`, `CONTRIBUTING.md`, `CLAUDE.md`.
- Today the only workflows are the release build on a version tag (`release.yml`) and the website deploy (`pages.yml`); nothing runs on pull requests.
- Brand: warm paper and ink with a rust accent on the website; the logo is a pen nib with the lowercase "help**wright**" wordmark.

## Constraints

- **Design rules**: the rules in `CLAUDE.md` hold for every change (deterministic scan, AI only writes the docs, one mechanism per role, a gap never a guess, only a person approves) — they are what makes the docs trustworthy.
- **Public planning**: everything in `.planning/` is public. No private app names, personal paths, business plans or internal notes — contributors read and use these files.
- **Direction**: maintainers own `PROJECT.md`, `REQUIREMENTS.md` and `ROADMAP.md`; contributors pick up phases and plans from them.
- **Tech stack**: TypeScript on Node 26 with pnpm; the helper in Dart; Flutter for fixture tests. One version across all parts.
- **Licence**: Apache 2.0; bundled third-party code must be credited.
- **Formats**: a schema change means `pnpm schemas`, updated examples and a CHANGELOG entry.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| First milestone is the public release, not new features | Concrete and close; the product roadmap is chosen after real users react | — Pending |
| `.planning/` is committed and public | Contributors use GSD too, so the plans must live in the repository | — Pending |
| Milestone 1 kept quick: concerns-list hardening deferred | Ship the release first; the maintainers take the hardening on afterwards | — Pending |
| Build attestations before paid code signing | Free, verifiable with `gh`, and enough for a first release | — Pending |
| No old plans or design docs imported | A fresh, public-quality start; the code and the public docs are the source of truth | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-11 after initialization*
