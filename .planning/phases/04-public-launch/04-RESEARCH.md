# Phase 4: Public launch - Research

**Researched:** 2026-12-11
**Domain:** First public release of a TypeScript CLI + Astro website on GitHub (docs wording, changelog reset, launch checklist, release and Pages mechanics)
**Confidence:** HIGH for what is in the repository; MEDIUM for GitHub settings steps (done by the maintainer, not testable here)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

Agreed with the maintainer on 2026-12-11.

#### Where the work happens
- **D-01:** The repository is already public (the maintainer's choice: the code was moved here as one commit and pushed to `main`). Checklist items worded "before the repository is made public" now mean "before the `v0.1.0` tag". The first commit was scanned for private names, personal paths and private commit references before it was pushed.
- **D-02:** Work goes on a branch and lands through a pull request to `main`, with CI green. Agents never push to `main` and never push tags.
- **D-03:** Maintainer-only steps, planned as human checkpoints and listed in the launch checklist: Pages source set to GitHub Actions (the first deploy failed only because Pages was off), the repository description, website link and topics, required checks on `main`, pushing `v0.1.0`, `gh attestation verify` on a downloaded archive, and the install command on macOS, Linux and Windows.
- **D-04:** No `SECURITY.md` for now (the maintainer).

#### CHANGELOG and "beta" (criteria 1 and 6)
- **D-05:** `CHANGELOG.md` becomes an empty `## Unreleased` plus one `## 0.1.0 — <date>` entry saying what 0.1.0 does, with no pre-release history. The date is filled in on the day of the tag. The website's copy follows through `pnpm sync`.
- **D-06:** "Beta" goes as a product label everywhere criterion 6 lists, including the README's version badge (`0.1.0 beta` becomes `0.1.0`) and its contents line.

#### "Why Helpwright" (criterion 7)
- **D-07:** The comparison is with **your agent alone**, not "AI from scratch": the columns are "By hand", "Your agent alone" and "Your agent + Helpwright".
- **D-08:** Rows: Starts from, Coverage, Unknowns, Accuracy, After a change, Review, Cost. Short cells, every claim true to the code and the test results:
  - Starts from: a **deterministic** app graph (same code, same graph), read with the compiler's own tools.
  - Coverage: validation fails while any screen, task, error or permission in the graph is missing.
  - Unknowns: listed as gaps with file and line; the agent reads that code.
  - Accuracy: every fact cites the graph or a code line, and every citation is checked.
  - After a change: `helpwright diff` lists the pages and FAQs it touched; only those are rewritten.
  - Review: you approve each FAQ, with its sources.
  - Cost: your agent's usage; no server, API key or account.
  No straw-man cells for the other columns ("Nobody", "Often invented" go).
- **D-09:** The README and the website's docs home carry the same table.
- **D-10:** No separate "Limits" line for now (the maintainer). Flutter-only stays visible in the README badges and "Supported today".
- **D-11:** "Who it's for" (now on the website only) is added to the README too, after "Why Helpwright".

#### The edge at each step (criterion 8)
- **D-12:** Keep it short: diagrams must not turn into blocks of text (the maintainer). Change words, never add lines or boxes. The agent's box in the first diagram stays as it is.
- **D-13:** Wordings, the same wherever they appear:
  - scan: "a deterministic app graph and gaps, no AI" (the first diagram's scan box, light and dark);
  - knowledge base: "every fact cited and checked";
  - update: "rewrites only what it touched".
  The SVG `<title>`/`<desc>` and both images' alt text follow, e.g. "Helpwright scans your code into a deterministic app graph, with no AI; your agent writes …".
- **D-14:** "Deterministic" is bold once and explained once, "same code, same graph, byte for byte"; plain words elsewhere. The README's opening paragraph adds that the app graph is made the same way every time, with no AI. The README's "How it works", the website's home and docs home and "How it works", and "Trust and privacy" are checked for the same wording.

### Claude's Discretion
- Exact cell wording within D-08's meaning, the checklist's file and layout, how the social preview image is rebuilt (the existing script or source, if any).

### Deferred Ideas (OUT OF SCOPE)
None recorded in CONTEXT.md. (D-04 and D-10 are "not for now": no `SECURITY.md`, no "Limits" line.)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| LNCH-01 | The website is deployed on GitHub Pages from this repository and reachable at its public address | Address is `https://codecleverog.github.io/helpwright/` from `website/src/site.config.ts`. Pages is off today (API 404). `pages.yml` runs only on a push to `main` touching `website/**` or by hand. Enable Pages before merging the phase PR. See "Launch mechanics". |
| LNCH-02 | The repository has its description, website link and topics set | `gh repo view` shows an empty description, empty homepage and no topics today. Maintainer-only step; suggested values below. |
| LNCH-03 | The repository is public | Already `PUBLIC` (verified with `gh repo view`). The checklist records it and adds a signed-out check. |
| LNCH-04 | A first tagged release exists, and the one-line install commands install that release | `release.yml` builds five archives, signs them, publishes `SHA256SUMS`. It refuses a heading that is missing or says "unreleased". All version files already read 0.1.0. See "Launch mechanics" and "CHANGELOG". |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- Public repository: no personal paths, private app names, internal notes or private branch names in any file. `.planning/` is public too. [VERIFIED: CLAUDE.md "Public files stay public"]
- Run `pnpm check` before proposing a commit; `pnpm check:full` adds the release build. Node 26, pnpm 10 or later. [VERIFIED: CLAUDE.md "Commands"]
- A schema or format change needs `pnpm schemas`, updated examples and a CHANGELOG entry. This phase changes no format. [VERIFIED: CLAUDE.md "Engineering standards"]
- One version: the CLI, core, the helper and the skill share one version, and a test checks it. [VERIFIED: CLAUDE.md "Engineering standards"]
- "Suggest before building": where a locked wording does not fit (see Open Questions 2 and 3), say so and agree first.
- Design rule 12: only a person approves. Not touched by this phase, but the new "Review" cell must not suggest otherwise.
- Maintainers own `PROJECT.md`, `REQUIREMENTS.md`, `ROADMAP.md`. GSD's own progress updates are fine. [VERIFIED: CLAUDE.md "Working through GSD"]

## Summary

The release machinery from Phases 1 to 3 is already in place and tested. All version files already say `0.1.0`; the work in this phase is wording, one config removal, one new website banner, a changelog reset, one new checklist file and a set of maintainer steps. Nothing in `packages/`, `analyzers/`, `profiles/` or `skills/` needs a code change. No "beta" product label exists in the CLI output or the skill text; the labels are in the README, the website and the generated social image.

Three premises in the roadmap text do not match the repository, and the planner must work from the facts here. (1) The social image (`website/public/og.png`) does not contain "Beta results". It contains the line "Beta · v0.1.0 · Flutter · No API key · Runs 100% local", built from `siteConfig.stage`. (2) There is no website banner today, so criterion 6's banner is a new component, not an edit. (3) The first diagram's scan box is 200 px wide and the new words are about 230 px wide at the current font size, so "change words, never add lines or boxes" needs a small, tested layout change (see Open Question 2).

Several "Why Helpwright" claims in D-08 are slightly stronger than the code. The coverage check can be satisfied by listing an item as left out with a reason; uncited text is a warning, not an error; the agent reads gaps only when they matter to users; and `helpwright diff` lists, while the agent rewrites. Each is easy to word truthfully in a short cell. They are listed in "Claims check".

**Primary recommendation:** Plan five work packages on one branch (labels and site config and og; changelog reset and sync; Why Helpwright and Who it's for; edge wording in diagrams and pages; launch checklist and maintainer checkpoints). Order the human checkpoints as: enable Pages, merge, verify the site, set repository metadata, date the changelog by a small PR, tag, verify downloads.

## Architectural Responsibility Map

This phase has no browser, API or database tiers. Ownership is by actor.

| Capability | Primary Owner | Secondary | Rationale |
|------------|--------------|-----------|-----------|
| Wording, labels, banner, og image, changelog, checklist file | Agent (on a branch, via PR) | CI | Plain files; CI runs `pnpm check` and the website job |
| Pages source, description, website link, topics, required checks | Maintainer (GitHub settings) | `gh` read-only to verify | No agent step may change settings (D-03) |
| Pushing `v0.1.0`, dating the changelog on tag day | Maintainer | `release.yml` guard | The workflow refuses a missing or "unreleased" heading |
| Building archives, SHA256SUMS, attestations, release notes | `release.yml` (GitHub Actions) | — | Runs on the tag only |
| Verifying a download, install on three OSes | Maintainer | — | Needs real machines and a signed-in `gh` |
| Truth of the claims | Code in `packages/cli/src/kb/` and `skills/helpwright/` | Test results page | Wording must match what `validate`, `diff` and the skill really do |

## Standard Stack

No new packages. Everything this phase needs is installed already.

### Core (existing, unchanged)
| Tool | Version | Purpose | Source |
|------|---------|---------|--------|
| Astro + Starlight | `astro ^7.4.14`, `@astrojs/starlight ^0.43.2` | The website | [VERIFIED: website/package.json] |
| `sharp` + `wawoff2` | `^0.35.6`, `^2.0.1` | `pnpm assets` renders `og.png` with the site's own fonts | [VERIFIED: website/package.json] |
| `starlight-links-validator` | `^0.27.1` | Fails the docs build on a broken internal link | [VERIFIED: website/package.json, website/astro.config.mjs:103] |
| vitest | `5.1.0` | Unit tests | [VERIFIED: package.json] |
| GitHub Actions `release.yml`, `pages.yml`, `ci.yml` | pinned to commit SHAs | Release, deploy, checks | [VERIFIED: .github/workflows/] |

### Alternatives Considered
None. D-decisions fix the approach.

**Installation:** none. Do not run `pnpm install`.

## Package Legitimacy Audit

No external package is added or changed in this phase. Audit: not applicable.

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Item 1: Where "beta" appears

Command used: `git grep -n -i "beta"` over the whole tree except lock files, `.planning` and fixture golden files. [VERIFIED: run this session]

### Product labels to change

| File:line | Today | Change |
|-----------|-------|--------|
| `README.md:15` | `[![Version](https://img.shields.io/badge/version-0.1.0%20beta-A6461A.svg)](CHANGELOG.md)` | `version-0.1.0-A6461A.svg` (a hyphen splits label, message, colour in a static shields badge, so the message `0.1.0` needs no escape) |
| `README.md:49` | `[See the results →](#beta-results)` | `#test-results` |
| `README.md:53` | Contents line: `[Beta results](#beta-results)` | `[Test results](#test-results)`; add `[Who it's for](#who-its-for)` after Why Helpwright if it is an H2 |
| `README.md:312` | `## Beta results` | `## Test results` |
| `README.md:327` | `... Beta numbers, November–December 2026; re-measured for each release.` | Reword, e.g. "Numbers from tests run in November–December 2026; re-measured for each release." |
| `website/src/site.config.ts:15` | `stage: 'beta',` | Remove `stage` (see "Coupling" below) |
| `website/astro.config.mjs:94` | `'docs/reference/beta-results',` | `'docs/reference/test-results',` |
| `website/astro.config.mjs:108` | `'Helpwright is in beta (version ' +` | e.g. "Helpwright " + version + " is new, for Flutter apps." |
| `website/src/pages/index.astro:71` | `<span class="pill">{siteConfig.stage[0].toUpperCase() + siteConfig.stage.slice(1)}</span>` | Remove the pill (the banner says it) |
| `website/src/pages/index.astro:183` | comment `source: README "Beta results" ...` | "Test results" |
| `website/src/pages/index.astro:186` | `<p class="section__eyebrow">Beta results</p>` | `Test results` |
| `website/src/pages/index.astro:195` | `... Beta numbers, November–December 2026; re-measured for each release.` | Same rewording as README |
| `website/src/pages/index.astro:196` | `href={withBase('/docs/reference/beta-results/')}` | `/docs/reference/test-results/` |
| `website/src/components/Footer.astro:10` | `{siteConfig.version} · {siteConfig.stage}` | `{siteConfig.version}` |
| `website/src/components/starlight/Footer.astro:8` | `{siteConfig.name} {siteConfig.version} · {siteConfig.stage}` | drop `· {siteConfig.stage}` |
| `website/scripts/render-assets.mjs:82` | label built from `siteConfig.stage[0].toUpperCase()...` then ` · v${siteConfig.version} · Flutter · No API key · Runs 100% local` | Drop the stage part |
| `website/assets/og.svg:41` and `website/public/og.png` | `Beta · v0.1.0 · Flutter · No API key · Runs 100% local` | Generated: rerun `pnpm assets`, do not hand-edit |
| `website/src/content/docs/docs/index.mdx:20` | `... then React and Next.js. Helpwright is in beta.` | Drop the last sentence |
| `website/src/content/docs/docs/concepts/app-graph.mdx:20` | `In the beta, every one of 19 apps scanned twice ... ([results](../../reference/beta-results/))` | "In the tests, ..." and the new path |
| `website/src/content/docs/docs/concepts/updates.mdx:41,43` | `## In the beta` / `See [Beta results](../../reference/beta-results/).` | "## In the tests", "[Test results](../../reference/test-results/)". No link to the `#in-the-beta` anchor exists (searched). |
| `website/src/content/docs/docs/reference/beta-results.mdx` | `title: Beta results`; footnote `Beta numbers, ...` (line 19) | Rename file to `test-results.mdx`, title "Test results", reword footnote |
| `CHANGELOG.md` and generated `website/src/content/docs/docs/changelog.md` | see Item 3 | reset |
| `.planning/PROJECT.md:15,28,53,54` | "0.1.0 beta", "beta results", "Version 0.1.0 beta", "README's \"Beta results\"" | Update to the new wording (GSD state update; the maintainer already decided D-06) |

[VERIFIED: each line read this session]

### Keep (not product labels)

| File:line | Why it stays |
|-----------|--------------|
| `packages/core/src/schemas/common.ts:12` ` * 0 was the private beta; 1 is the first release, with the same shapes. A reader reads every` | Comment about the old file format (criterion 6 says these stay) |
| `packages/core/test/schemas.test.ts:716` `// Every format up to this Helpwright's: 0 was the beta's, with the same shapes.` | Same |
| `packages/cli/test/approve.test.ts:316`, `packages/cli/test/artifacts.test.ts:683` (test names "reads the beta’s ...") | Format 0 compatibility tests |
| `.github/workflows/release.yml:170`, `CONTRIBUTING.md:65,70`, `README.md:469`, `website/.../installation.mdx:70`, `CHANGELOG.md:17`, `packages/cli/test/release.test.ts` | The example version `0.2.0-beta.1` documents and tests the pre-release rule (REL-04). A pre-release version is not a product label. |
| `packages/core/test/schemas.test.ts:681` (`'>=2.1.0 <3.0.0-beta.1'`) | A semver range example |
| `fixtures/**`, `analyzers/dart/test/api_test.dart`, `packages/cli/src/engine/extract.ts:3711`, `engine.test.ts`, `profiles.test.ts` | Identifiers in test apps (`betaEnabled`, `Flags.beta`); unrelated words |

CLI output and the skill: `git grep -n -i beta -- packages/cli/src skills` returns only the comment at `packages/cli/src/engine/extract.ts:3711` (a sample condition). Nothing to change there. [VERIFIED: run this session]

### Coupling: removing `stage`

`siteConfig.stage` is read in five places: `index.astro:71`, `Footer.astro:10`, `starlight/Footer.astro:8`, `render-assets.mjs:82`, and defined at `site.config.ts:15`. If it is removed from the config but one reader is missed, `astro build` or `pnpm assets` throws on `undefined[0]`. Change all five in one task. [VERIFIED: `git grep "siteConfig.stage\|\.stage"` over `website/`]

### The banner does not exist yet

No file in `website/` contains a banner (`git grep -n -i banner -- website` finds nothing). The new banner must appear on the landing page and on every docs page.

- Docs pages: Starlight renders an overridable `Banner` component. `Page.astro` has `import Banner from 'virtual:starlight/components/Banner';`, and the default `Banner.astro` renders `{banner && <div class="sl-banner" ... set:html={banner.content} />}` from page frontmatter, styled with `--sl-color-banner-bg`. Override it in `astro.config.mjs` `components: { Banner: './src/components/starlight/Banner.astro' }`, next to the existing `Head` and `Footer` overrides. [VERIFIED: website/node_modules/@astrojs/starlight/dist/components/Page.astro:15 and Banner.astro]
- Landing page: it uses its own layout (`Base.astro`), not Starlight. Put one shared component (e.g. `website/src/components/Banner.astro`) above `<Header />` in `index.astro` and wrap it from the Starlight override.
- Text and link: keep the text in `site.config.ts` so it is one place. Text per criterion 6: "Helpwright 0.1 is new. Flutter only for now; expect changes." plus a link "Report an issue" to `https://github.com/CodeCleverOG/helpwright/issues/new/choose` (the issue chooser exists: `.github/ISSUE_TEMPLATE/config.yml`). External links are skipped by `check-links.mjs` (`/^(https?:|mailto:|data:|javascript:)/`), so the check will not fail on it.
- `check-content.mjs` rejects the words `PLAN.md`, `CLAUDE.md`, `AGENTS.md`, `corpus`, `/Users/`, `TODO`, `lorem` in `website/src`, `public`, `assets`, `dist`. Avoid them in new text. [VERIFIED: website/scripts/check-content.mjs:34]

### "Test results" page and every link to it

- Today: `website/src/content/docs/docs/reference/beta-results.mdx`, URL `/helpwright/docs/reference/beta-results/`. Sidebar: the string slug `'docs/reference/beta-results'` at `astro.config.mjs:94` (the label comes from the page title).
- Inbound links: `astro.config.mjs:94`, `app-graph.mdx:20`, `updates.mdx:43`, `index.astro:196`, README anchors `#beta-results` at `README.md:49,53`. Nothing else (searched `beta-results`, `#beta`, `in-the-beta`).
- The site has never been deployed (Pages 404), so no redirect is needed.
- Checkers: `starlight-links-validator` fails the docs build on a stale docs link, and `check-links.mjs` fails on a stale landing-page link or anchor. Neither script names the slug, so neither needs an edit. They guard a missed rename. [VERIFIED: website/scripts/check-links.mjs, astro.config.mjs:103]
- The website cannot be built in this environment (see Environment Availability), so the CI `website` job on the pull request is the real check.

## Item 2: The social preview image

- Source: `website/scripts/render-assets.mjs` writes `website/assets/og.svg` from `src/site.config.ts` on each run, then renders `website/public/og.png` (1200x630) with `sharp`, using the site's own fonts decoded by `wawoff2`. No downloads. It also rewrites `public/favicon.ico` and `public/apple-touch-icon.png`. The header of the generated SVG says "Edit the script, not this file." [VERIFIED: website/scripts/render-assets.mjs:1-9,69-88]
- Command: `cd website && pnpm assets` (script `"assets": "node scripts/render-assets.mjs"`). [VERIFIED: website/package.json]
- Determinism: I ran the script in place on the current tree and `git status` showed no change to any of the four outputs, so a rerun after the edit should change only `og.svg` and `og.png`. [VERIFIED: run this session; tree restored clean]
- What to change: only the label line at `render-assets.mjs:82`. Suggested result: `v0.1.0 · Flutter · No API key · Runs 100% local`. The image has no "Beta results" text (viewed `og.png`: tagline, "Your user manual and FAQs, kept current.", four panels, and the label line).
- GitHub's own social preview (Settings, Social preview) is a separate upload and is not read from the website's meta tags. If the maintainer wants it, upload `website/public/og.png` by hand. [ASSUMED: A4]
- `website/README.md:52` already says to run `pnpm assets` after a version change; no doc edit needed.

## Item 3: CHANGELOG, `pnpm sync`, the "One version" test

### Structure today
`CHANGELOG.md` has a title, one intro paragraph about the shared version and `schema_version`, `## Unreleased` with 11 bullets (rename, export, approve in chat, uninstall, `/helpwright`, installer + skill, skill install, licenses, attestations, pre-releases), then `## 0.1.0 — 2026-12-03` with 11 bullets and "File formats: version 1." [VERIFIED: CHANGELOG.md read in full]

### What the workflow and tests require of the 0.1.0 heading

| Rule | Where | Verbatim |
|------|-------|----------|
| A section whose heading starts with `## 0.1.0 ` (trailing space) must exist | `.github/workflows/release.yml:68` | `if ! grep -q "^## $version " CHANGELOG.md; then` |
| The heading must not say "unreleased" (lower case) | `release.yml:72` | `if grep -q "^## $version .*unreleased" CHANGELOG.md; then` |
| The GitHub release notes are the section body, so it must be non-empty | `release.yml:161-163` | `awk -v v="## $version " 'index($0, v) == 1 { on = 1; next } /^## / { on = 0 } on' \` then `grep -q . notes.md` |
| The "One version" test also needs `## 0.1.0 ` in the file | `packages/cli/test/main.test.ts:40` | `expect(read('CHANGELOG.md')).toContain(`## ${VERSION} `);` |
| The same test checks core, the helper's `pubspec.yaml` and the skill line | `main.test.ts:33-39` | `` `This skill is for **Helpwright ${VERSION}**.` `` |

[VERIFIED: files read this session]

Consequences:
- Use `## 0.1.0 — unreleased` until tag day. It passes `main.test.ts`, and `release.yml` refuses a tag while it says "unreleased", so the date step cannot be forgotten. Replace it with `## 0.1.0 — <date>` (em dash, as in the existing heading) on tag day. The heading must start in column 1.
- `## Unreleased` stays, empty, above it. CONTRIBUTING.md says every user-visible pull request adds a line there. [VERIFIED: CONTRIBUTING.md:63]
- Keep the intro paragraph (line 3).
- The 0.1.0 body becomes the public release notes. Write it as what a new user gets.

### What the 0.1.0 entry must contain (from the two current sections, with no history)
Describe the current behaviour of each command, and drop rename and replacement history:
- Scan (`helpwright scan`), `init` and `prepare` with the strict preflight (exit code 4).
- The skill for Claude Code, Cursor and Codex, `helpwright skill install` (several agents, `--project`, `--global`), and `/helpwright` alone.
- `validate` (citations, format, coverage), `approve` (a person; `--yes` only on the user's clear yes in the chat), `export` (knowledge base and FAQs: `kb.docx`, `kb.md`, `faq.docx`, `faq.md`, `faq.json`; `--support-out`, `--app-out`; when it writes nothing), `diff`, `status`, `show`, `uninstall`.
- One-line installers (`install.sh`, `install.ps1`) for macOS, Linux, Windows, with checksums, the skill options, `--uninstall`.
- Release archives hold `LICENSE`, `NOTICE`, `THIRD-PARTY-NOTICES`; build attestations and the `gh attestation verify` command.
- Pre-release handling may stay as one short line (it is how the installers behave), or go.
- "File formats: version 1."
- Not in it: "Lore is now Helpwright", "replaces `helpwright export faq`", the `.lore/` migration note, any date from before the repository was public.
The command list: `init`, `prepare`, `scan`, `status`, `show`, `validate`, `approve`, `diff`, `export`, `skill`, `uninstall` (plus `help`, `version`). [VERIFIED: `name:` lines in packages/cli/src/*-commands.ts, skill-command.ts, uninstall-command.ts]

### `pnpm sync`
`pnpm sync` runs in `website/` (script `"sync": "node scripts/sync-from-helpwright.mjs"`; the root `package.json` has no `sync`). It copies `CHANGELOG.md` to `website/src/content/docs/docs/changelog.md` (drops the `# Changelog` title, adds frontmatter and a "Generated ... Do not edit by hand" comment), and copies the `faq-export` example and schema into `src/data/`. The output is committed because the GitHub build cannot reach the repository root. I ran it on the current tree: it rewrote the three files with no diff, so it is idempotent. [VERIFIED: website/scripts/sync-from-helpwright.mjs, run this session]

Gap: nothing checks that the website copy is current. Plan a small guard (Claude's discretion): a vitest test that reads `CHANGELOG.md` and the generated file and asserts the body matches, or a checklist item. A test is cheap and matches the "Anything that writes output has a test" habit; the sync step must also run again on tag day, after the date is set, and `website/**` changing triggers a Pages redeploy.

## Item 4: Wording locations (D-07 to D-14)

### README
| Section | Lines | Needed |
|---------|-------|--------|
| Opening | 29-36 | Line 29 ends "Written by an AI from scratch, it guesses." This is the old comparison (see Open Question 4). Line 31 introduces the app graph: add one plain sentence that it is made the same way every time, with no AI (D-14). Line 36 is the update sentence: "When the code changes, Helpwright finds the pages and FAQs the change touched, and only those are rewritten." |
| Diagram alt text | 39, 40 | Identical text in both images today: "Helpwright scans your code; your agent writes the knowledge base, your app's user manual; from it come ..." Update both together. |
| Why Helpwright | 97-107 | Table has columns `By hand`, `AI from scratch`, `**Helpwright**` and rows What you get, Coverage, Accuracy, Unknowns, After a change, Who decides, Cost. Replace by the D-08 table. "What you get" is not in D-08's list. |
| Who it's for | new, after line 107 | Add. See Open Question 5 about the existing bold "Who it's for" at line 164. |
| How it works | 113-156 | Intro (line 113) already says "Same code, same graph, byte for byte." The ASCII diagram (115-147) has the scan note at 120-121 ("the app graph: screens, actions and texts, plus gaps" / "(compiler tools, no AI: same code, same graph)"), the KB note at 129 ("your app's user manual, every fact cited,") and the diff note at 124-125 ("(only the pages and FAQs it touched)"). The step table rows are at 151 (Scan), 153 (Check), 156 (Update). |
| Test results | 312-327 | Rename (Item 1). |
| Trust and privacy | 331-343 | Line 335: `- **Deterministic scan.** No AI decides what is on a screen. Same code, same app graph, byte for byte.` This is the only bold "Deterministic" in the README today, so it can stay as D-14's "bold once". Line 338 (Coverage is checked) says "Validation fails while any screen, task, error or permission the scan found is missing." |
[VERIFIED: README.md read in full]

### Website
| File | Lines | Needed |
|------|-------|--------|
| `website/src/content/docs/docs/index.mdx` | 8, 10, 12, 20, 27-36, 38-43 | Opening (same "from scratch" sentence at line 8), the app graph paragraph at 10, update sentence at 12, "Why Helpwright" table at 27-36 (columns `By hand`, `AI from scratch`, `**Helpwright**`; 6 rows, no "What you get" row; its Coverage cell says "Every screen, task, setting, error and permission, checked"), "Who it's for" at 38 (4 bullets), `Helpwright is in beta.` at 20. |
| `website/src/pages/index.astro` (landing, the home page) | 39-46 `steps`, 49-58 `trust`, 124-132 pillars, 93-115 hero flow | `steps[0]` Scan text: "Builds the app graph: every screen, button, text and path, without running the app and without AI. What it can’t work out is listed as a gap." `steps[6]` Update text: "... Only those are rewritten." Pillar 1 is already titled `A deterministic app graph.` (line 124), pillar 2 "A manual where every fact has a source." (127), pillar 3 "Only what changed is rewritten." (130). `trust[0]` is `{ t: 'Deterministic scan', d: 'No AI decides what is on a screen. Same code, same graph, byte for byte.' }` (line 50). The landing page has no comparison table and no "Who it's for". |
| `website/src/components/FlowDiagram.astro` (used by How it works) | 3-8, 15-17 | Row notes: scan `'the app graph: screens, actions and texts, plus gaps (compiler tools, no AI: same code, same graph)'`; agent row `'writes from the app graph; after a code change, helpwright diff says which pages and FAQs it touched'`; KB `'the user manual, every fact cited'`. The `sr-only` caption (line 15-17) repeats the flow. |
| `website/src/content/docs/docs/concepts/how-it-works.mdx` | 8, 12, 22-28 | Intro at 8; Helpwright bullet at 12; table rows 22 (Scan), 24 (Check), 28 (Update). |
| `website/src/content/docs/docs/concepts/app-graph.mdx` | 20 | Already explains determinism in bold: `**the same code always gives the same files**`. |
| `website/src/content/docs/docs/concepts/updates.mdx` | description, 8 | Description says "only those are rewritten". |
| "Trust and privacy" | — | Not a docs page. It is the README section and the landing page's trust grid (`index.astro` 49-58, rendered 202-218). |
[VERIFIED: files read this session]

### "Deterministic" inventory (for D-14: bold once, explained once)
README: bold at 335 only. Website landing: pillar title (124, a heading) and trust title `Deterministic scan` (50, an `h3`): two heading-level uses. Docs: `app-graph.mdx:20` bold explanation. Recommended reading of D-14: one bold use per surface, in the place that also explains it (README: the Trust bullet; landing: the pillar, with the trust item retitled in plain words such as "Same code, same graph"; docs: `app-graph.mdx`). Everything else uses plain "deterministic". See Open Question 8.

### The first diagram (`.github/assets/what-helpwright-makes-{light,dark}.svg`)
The two files differ only in lines 5-13 (the `<style>` colours); text and geometry are identical, so every text edit is made twice at the same line numbers. [VERIFIED: `diff` of the two files this session]

| Line | Today (verbatim) | Change |
|------|------------------|--------|
| 3 | `<desc id="d">Helpwright scans your code, your agent writes the knowledge base (your app's user manual), and two outputs come from it: ...` | Follow D-13, e.g. "Helpwright scans your code into a deterministic app graph, with no AI; your agent writes the knowledge base (your app's user manual), with every fact cited and checked; two outputs come from it ...; after a code change only what it touched is rewritten." |
| 2 | `<title id="t">What Helpwright makes</title>` | Keep |
| 23 | `<text x="120" y="194" text-anchor="middle" font-size="12.5" class="m">the app graph and gaps, no AI</text>` | `a deterministic app graph and gaps, no AI` |
| 28-30 | `After a code change,` / `helpwright diff` / `finds what to rewrite` | third line to the update wording (Open Question 3) |
| 37 | `<text x="290" y="108" ...><tspan class="mono">.helpwright/kb/</tspan> · every fact cited to its source</text>` | `· every fact cited and checked` (shorter, fits) |
| 49 | `Checked by helpwright validate` | Keep (D-12: no added lines) |
| 26-27 | The agent box: `Your agent` / `+ the Helpwright skill` | Do not change (D-12) |

The README alt text at `README.md:39` and `README.md:40` must carry the same words.

**Width constraint.** Left boxes are `x="20" ... width="200"`, text centred at `x=120`, font 12.5. I measured the strings with `sharp` (librsvg) at 12.5 px in the SVG's own font stack:

| String | Width |
|--------|-------|
| `the app graph and gaps, no AI` (today) | 167 px |
| `a deterministic app graph and gaps, no AI` | 230 px (does not fit a 200 px box; 264 px with a wider font such as Verdana) |
| `a deterministic app graph, no AI` | 175 px |
| `every fact cited and checked` | 158 px (today's 31-char line: 155 px) |
| `rewrites only what it touched` | 157 px |
| `only what it touched is rewritten` | 174 px |

[VERIFIED: measured in this session with sharp; scratch files outside the repository]

Tested fix that keeps the words, adds no line and no box: widen the three left boxes and shift the rest right. I rendered it and viewed the result; it looks right. Steps (apply identically to light and dark):
1. `viewBox="0 0 960 480" width="960" height="480"` to `viewBox="0 0 1020 480" width="1020" height="480"`.
2. The three left rects `width="200"` to `width="264"`; centre their texts and the two vertical arrows at the new centre (`x=152`, arrows `M152 ...`).
3. The agent-to-knowledge-base arrow `M220 292H268` becomes `M284 292H328`.
4. Wrap everything from `<!-- The knowledge base -->` to the last element in `<g transform="translate(60 0)">...</g>`.
`README.md` sets `width="900"` on the images, so the picture scales about 6 percent smaller; text stays readable at 12.5 on a 1020 base. [ASSUMED: A5 on readability; the test render at +50 px looked fine]
Check after editing: render both with `sharp` to PNG into `/private/tmp` and look at them (Read can open PNGs).

## Item 5: What the launch checklist needs

### Where to put it
Recommended: `.planning/phases/04-public-launch/04-LAUNCH-CHECKLIST.md`, with one line added to `CONTRIBUTING.md` "Releasing (maintainers)" pointing to it. `CONTRIBUTING.md:67-78` today lists four steps (check:full, set versions, date the CHANGELOG, push the tag). `contributing.test.ts` does not read CONTRIBUTING.md, so editing it breaks no test. [VERIFIED: grep of contributing.test.ts]

### Facts for the checklist (all verified this session)
- **Version files** all already read `0.1.0`: `packages/cli/package.json:3`, `packages/core/package.json:3`, `analyzers/dart/pubspec.yaml:3` (`version: 0.1.0`), `analyzers/dart/lib/helpwright_dart_helper.dart:15` (`const helperVersion = '0.1.0';`), `skills/helpwright/SKILL.md:55` (`This skill is for **Helpwright 0.1.0**`), `website/src/site.config.ts:14` (`version: '0.1.0',`), `schemas/v1/examples/code-query.json:18` (`"version": "0.1.0"`). `main.test.ts` checks the first four plus the changelog; nothing checks `site.config.ts`, so it is a checklist line.
- **`pnpm check:full`** runs lint, typecheck, unit tests, the Flutter fixtures, the Dart tests and `pnpm build`. It needs Flutter and Dart on the machine. [VERIFIED: scripts/check.ts:1-12,48-72]
- **`release.yml`** (on tags `v*`): build matrix `macos-15`, `macos-15-intel`, `ubuntu-22.04`, `ubuntu-22.04-arm`, `windows-2022` (lines 33-38); version gate (61-76: tag must equal `v` + `packages/cli/package.json` version, dated section present, not "unreleased"); `pnpm build`, `pnpm notices`; pack asserts `helpwright --version` equals `helpwright $VERSION` (line 95); a separate `attest` job signs `release/helpwright-*`; the `release` job writes `SHA256SUMS`, builds notes from the changelog section, and runs `gh release create` with `--prerelease=false` for a stable version (lines 156-181). Archives: `helpwright-<target>.tar.gz` for the four Unix targets and `helpwright-windows-x64.zip`. The tests of the workflow's shell steps are in `packages/cli/test/release.test.ts` (65 tests pass together with `main.test.ts` on Node 24 here).
- **Installers**: `install.sh` and `install.ps1` fetch `releases/latest/download/<archive>` and `SHA256SUMS`, or `releases/download/v$HELPWRIGHT_VERSION` when the variable is set (`install.sh:144-149`, `install.ps1:104-109`). Today `install.sh` and `install.ps1` on `main` return HTTP 200 and `releases/latest/download/SHA256SUMS` returns 404, as expected before the tag. [VERIFIED: curl this session]
- **Website address**: `site: 'https://codecleverog.github.io',` and `base: '/helpwright',` (`site.config.ts:16-17`). So the site is `https://codecleverog.github.io/helpwright/` (HTTP 404 now). `.github/ISSUE_TEMPLATE/config.yml` already links `https://codecleverog.github.io/helpwright/docs/`, and `contributing.test.ts:173` pins that URL, so do not change `site` or `base`.
- **Repository state now** (`gh repo view`, read-only): `visibility: PUBLIC`, `description: ""`, `homepageUrl: ""`, `repositoryTopics: null`; no releases; no branch protection on `main`; Pages API returns 404 (off). The first `Website` run on `main` failed and the `CI` run succeeded.
- **CI job names for the required checks** (`ci.yml`): `Lint, types and unit tests`, `Flutter fixtures`, `Dart helper`, `Which parts changed`, `Website` (the last is skipped by a job-level `if` when `website/` did not change). Names appear in the branch rule picker only after they have run once on the repository.
- **History review baseline.** The repository has 2 commits and 727 tracked files at the time of research. Greps over the tree found: no token or private-key patterns; no tracked `.env`, key or secret file names; the only personal-path-like strings are synthetic test values (`'/Users/x/a.dart'` in `schemas.test.ts:158`, `'/home/me/app'` at `:390`, `"root": "/home/dev/shoply"` in `schemas/v1/examples/code-query.json:9`); the only email addresses are `example.com` test values. Commit authorship carries the maintainer's own git name and email: the checklist should ask the maintainer to confirm that is intended (the repository is already public). The private-name patterns live nowhere in this repository: `website/scripts/check-content.mjs:12` reads `packages/cli/test/public-files.test.ts`, which does not exist here, so the website guard prints "skipped the private patterns". The private-app-name review is therefore a manual step with the maintainer's own list, not recorded in the repository.
- **Greps to paste into the checklist** (no private names inside them):
  - `git grep -n -I -E '/Users/[A-Za-z]|/home/[a-z]+/|[A-Z]:\\Users' -- . ':!pnpm-lock.yaml'`
  - `git grep -n -I -E 'ghp_[A-Za-z0-9]{20}|github_pat_|AKIA[0-9A-Z]{12}|-----BEGIN [A-Z ]*PRIVATE KEY' $(git rev-list --all) -- . ':!pnpm-lock.yaml'` (history)
  - `git ls-files | grep -i -E '(^|/)\.env|\.pem$|\.key$|secret|credential'`
  - `git log --format='%an <%ae>' | sort | uniq -c` (authorship)
  - then read `.planning/` and the changelog once by eye.

### Proposed order (maintainer steps are marked M)
1. Agents: branch, changes, PR; CI green (including the `Website` job).
2. M: Settings, Pages, Build and deployment, Source: GitHub Actions. Must happen before the merge, or the merge's `Website` run fails again. If it was missed, run the `Website` workflow by hand (`workflow_dispatch`). [VERIFIED: pages.yml `on:` block; STATE.md blocker]
3. M: merge the PR. A change under `website/**` triggers `pages.yml`.
4. M: open `https://codecleverog.github.io/helpwright/`; click the install commands, docs and GitHub links (criterion 3). Check `https://codecleverog.github.io/helpwright/docs/reference/test-results/`.
5. M: About box on the repository page: description, website `https://codecleverog.github.io/helpwright/`, topics (suggestions: `flutter`, `dart`, `documentation`, `user-manual`, `faq`, `knowledge-base`, `help-center`, `claude-code`, `cursor`, `codex`, `cli`, `developer-tools`). Verify with `gh repo view CodeCleverOG/helpwright --json description,homepageUrl,repositoryTopics`. Open the repository signed out. [ASSUMED: A2 on topic rules]
6. M: branch rule or ruleset on `main` requiring the CI checks above.
7. M: `pnpm check:full` on the merge commit.
8. Tag day: a small PR (agent or maintainer) that sets `## 0.1.0 — <date>`, runs `pnpm sync` in `website/`, and merges. The tag must be on a commit that contains the date because the workflow checks out the tag.
9. M: `git tag v0.1.0 && git push origin v0.1.0` from `main` at that commit. Watch the `Release` run (five builds, `attest`, `release`).
10. M: release page has five archives plus `SHA256SUMS`; the notes equal the 0.1.0 section; it is not marked pre-release.
11. M: one-line install on macOS, Linux and Windows; `helpwright --version` prints `helpwright 0.1.0`.
12. M: `gh attestation verify helpwright-macos-arm64.tar.gz --repo CodeCleverOG/helpwright --signer-workflow CodeCleverOG/helpwright/.github/workflows/release.yml --source-ref refs/tags/v0.1.0` (the command is in `README.md:489`).
13. M: tick the checklist and commit it (a docs PR; the ticks cannot be in the PR that precedes the events).

If a platform build fails after the tag: the release job reuses an existing release (`gh release upload ... --clobber`), so re-running the failed jobs works when the cause was transient. If the cause is code, the fix needs a new commit and the tag has to be moved or the patch version bumped; decide this at the time. [ASSUMED: A6]

## Item 6: Claims check for D-08 and D-13 (against the code)

| Claim | Verdict | Evidence and suggested wording |
|-------|---------|-------------------------------|
| Deterministic scan: same code, same graph, byte for byte | True | `ARCHITECTURE.md:219` "Anything that writes output has a test that runs it twice."; `packages/cli/test/artifacts.test.ts:694` `writing twice is byte-identical and rewrites nothing; stale files go`; `fixtures-flutter.test.ts:160-161` second scan: `changes: { written: [], removed: [] }`. The results page says "Byte-identical, all 19 apps". |
| No AI at scan time | True | Design rule 1 and 2 in `CLAUDE.md`; the engine is code and the Dart helper. No network modules are imported in `packages/cli/src` or `packages/core/src` (`git grep -E "fetch\(\|node:https\|node:http\|node:net"` found none). |
| "Read with the compiler's own tools" | True | Dart analyzer via `helpwright_dart_helper` (`README.md:113`). |
| Coverage: validation fails while any screen, task, error or permission is missing | True with two limits | `validate.ts:558-588`: `cover('screens', ...)` counts only `n.type === 'page' \|\| n.type === 'tab'` (dialogs and sheets are not counted); `cover('flows', ...)` is the "task"; `cover('errors', ...)` is an error only if the message has text (`textless` ones are warnings); `cover('permissions', ...)`. An item the report lists under "Left out of the manual" with a reason does not fail (`else if (input.leftOut.has(id)) c.left_out++`). Wording: "Validation fails while any screen, task, error or permission is missing, unless the report explains it." Also drop "setting" from the current docs-home Coverage cell: settings are not in the coverage check. |
| Unknowns: listed as gaps with file and line; the agent reads that code | True with a limit | Gaps carry `file:line` (`CLAUDE.md` rule 7). `skills/helpwright/SKILL.md:24`: "Completeness is about users, not about gaps. Cover what users can see and do. Leave a gap unread when opening it would not change the manual." Wording: "the agent reads the ones that matter to users" (the README already says "the agent reads the code for anything that matters to users", line 687). |
| Accuracy: every fact cites the graph or a code line, and every citation is checked | Second half true; first half is a rule, not an enforced error | `validate.ts:268-321`: an unknown `[ref:]` is an error (`unknown_ref`), text next to a `[ref:]` that does not match is an error (`ui_text`), a missing file or a line past the end is an error (`code_line`), a quoted text found only elsewhere is an error (`code_text`), a text not found in the cited file is a warning. Uncited UI text is a warning (`uncited_text`, line 395) and a FAQ with no citation is a warning (`faq_uncited`, line 460). Wording that stays true: "Every fact cites the graph or a code line, and validation checks each citation." |
| After a change: `helpwright diff` lists the pages and FAQs it touched; only those are rewritten | True as a split of roles | `diff.ts:1-6` "what a code change made stale in the KB and the FAQs"; it lists stale, to check, and new. The rewriting is the skill: `SKILL.md:107` "Rewrite only what the change touched; leave every other file byte for byte." The CLI never rewrites docs. Keep D-08's two-clause form in the table. |
| Review: you approve each FAQ, with its sources | True | `review.ts:1` "each FAQ as users read it, and what to check in it"; `FaqReview` has `section` (the KB section it comes from) and `code` (the code lines its answer rests on). `validate.ts:610-621` no FAQ without a person's approval passes. |
| Cost: your agent's usage; no server, API key or account | True | `README.md:341` and Q&A; no network imports (above). |
| KB wording "every fact cited and checked" | Same as Accuracy | Use "cited and checked", not "every fact is verified". |
| Update wording "rewrites only what it touched" | True for the update step, false if the subject is the `helpwright diff` command | See Open Question 3. |
| "Your agent alone" column | Cannot be backed by this repository's tests | All 19 app runs used Helpwright. State what the agent alone lacks (a tool that checks citations, a gap list, a change list), not outcomes such as "guesses". |

Draft table (planner may reword within D-08's meaning; "By hand" and "Your agent alone" cells are neutral descriptions, not outcomes):

| | By hand | Your agent alone | **Your agent + Helpwright** |
|---|---|---|---|
| **Starts from** | What someone remembers | The files it chooses to open | A **deterministic** app graph (same code, same graph), read with the compiler's own tools |
| **Coverage** | What someone remembers to write | What it opened | Validation fails while any screen, task, error or permission is missing, unless the report explains it |
| **Unknowns** | Found when someone trips on them | Not listed | Listed as gaps, with file and line; the agent reads the ones that matter |
| **Accuracy** | Until the next release | No tool checks it | Every fact cites the graph or a code line, and validation checks each citation |
| **After a change** | Reread everything | Ask again, or start over | `helpwright diff` lists the pages and FAQs it touched; only those are rewritten |
| **Review** | The writer decides | You read it all | You approve each FAQ, with its sources |
| **Cost** | Weeks of writing | Your agent's usage | Your agent's usage; no server, API key or account |

## Item 7: Tests and checks that the changes touch

| Check | Reads | Effect of this phase |
|-------|-------|----------------------|
| `packages/cli/test/main.test.ts:30-41` "one version" | version files, `SKILL.md`, `CHANGELOG.md` contains `## 0.1.0 ` | Breaks if the heading loses the trailing space or the version moves. Versions do not move. |
| `packages/cli/test/release.test.ts:454-461` | `README.md` contains `https://raw.githubusercontent.com/CodeCleverOG/helpwright/main/install.sh` | Keep that URL in the README. Wording changes elsewhere do not matter. |
| `packages/cli/test/release.test.ts:277-315` | a temporary CHANGELOG, the workflow's shell step | Not affected; documents the heading rules. |
| `packages/cli/test/contributing.test.ts` | issue forms, `config.yml` URL `https://codecleverog.github.io/helpwright/docs/`, a single `CLAUDE.md` | Not affected. Do not change `site` or `base`. |
| `packages/cli/test/workflows.test.ts`, `ci.test.ts` | workflow files | Not affected unless a workflow is edited (none needs it). |
| README or website wording | no test reads them | No test breaks from wording; accuracy depends on this research and review. |
| `website` job in CI: `astro check`, `astro build` (links validator), `check-links.mjs`, `check-content.mjs` | `website/` | The real gate for renames, the banner and the removal of `stage`. |
| Missing test (optional) | — | A test that `website/src/content/docs/docs/changelog.md` matches `CHANGELOG.md`. |
Nothing in `README.md` is checked by prettier (`.prettierignore` has `*.md`, `website/`), so Markdown line length is free. [VERIFIED: .prettierignore]

## Common Pitfalls

### Pitfall 1: Removing `stage` from one place only
**What goes wrong:** the website build or `pnpm assets` throws on `siteConfig.stage[0]`. **Why:** five readers. **Avoid:** one task changes all five (Item 1). **Warning sign:** `astro check` type error after the config edit.

### Pitfall 2: A changelog heading that the release gate rejects
**What goes wrong:** the tag run fails at "The tag is the version, and CHANGELOG.md has its dated section". **Why:** the grep needs `## 0.1.0 ` and no "unreleased". **Avoid:** use `## 0.1.0 — unreleased` on the branch, date it on tag day. Keep the body non-empty.

### Pitfall 3: The website's changelog copy lags
**What goes wrong:** the site shows an old or "unreleased" changelog. **Why:** `pnpm sync` is manual and unchecked. **Avoid:** run it after every CHANGELOG edit (twice in this phase) and add the guard test.

### Pitfall 4: Pages enabled after the merge
**What goes wrong:** the `Website` run fails, as the first one did. **Avoid:** enable Pages first; else run the workflow by hand.

### Pitfall 5: SVG text overflow, or editing only one theme
**Avoid:** edit light and dark identically; render both and look; keep the agent box unchanged.

### Pitfall 6: Anchors
**Avoid:** GitHub makes `#test-results` from "Test results" and `#who-its-for` from "Who it's for" (the apostrophe is dropped). Update `README.md:49` and `:53` and add the new contents link. [ASSUMED: A3]

### Pitfall 7: Claims stronger than the code
**Avoid:** use the wording in "Claims check".

### Pitfall 8: Hand-editing generated files
**Avoid:** `website/assets/og.svg`, `website/public/og.png` and `website/src/content/docs/docs/changelog.md` are generated; change the script or the source and regenerate.

### Pitfall 9: Local verification is limited
**What goes wrong:** an agent reports the website "builds" without building it. **Why:** see Environment Availability. **Avoid:** make the CI `website` job on the PR the stated check; do not claim a local build.

### Pitfall 10: Words the content guard rejects
**Avoid:** `TODO`, `corpus`, `PLAN.md`, `CLAUDE.md`, `AGENTS.md`, `lorem`, `/Users/` in `website/` text.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Social image | A new drawing or editing the PNG | `cd website && pnpm assets` | Already deterministic, fonts bundled |
| Website changelog | Copying text by hand | `cd website && pnpm sync` | Idempotent script |
| Site-wide docs banner | A Starlight plugin or per-page frontmatter on every docs page | The `Banner` component override | Page.astro already imports it as an overridable component |
| Release notes | Writing them in the workflow | The `## 0.1.0` section (awk in `release.yml:161`) | Already wired |
| Link checking | A new crawler | `starlight-links-validator` + `check-links.mjs` | Both run in the CI `website` job |
| Version agreement | A new script | `main.test.ts` | Exists |

**Key insight:** every mechanism this phase needs exists. The work is content and one config removal, plus human steps.

## Runtime State Inventory

This phase renames "Beta results" and drops a stage label, so each category is answered.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | None: no database, key or collection carries "beta" or "Beta results". `content.lock` and artifacts hold format number 0/1 but no label (`common.ts:12` comment only). | None |
| Live service config | GitHub repository settings: description, website link, topics are empty; Pages is off; no branch rule. Social preview is a separate upload. | Maintainer steps (D-03) |
| OS-registered state | None | None |
| Secrets and env vars | None; the release uses `GITHUB_TOKEN` and OIDC only; no secret names change | None |
| Build artifacts | `website/public/og.png`, `website/assets/og.svg` (stale label until `pnpm assets`); `website/src/content/docs/docs/changelog.md` (stale until `pnpm sync`); README badge image is rendered by shields.io from the URL, no artifact | Regenerate both; both are committed |
**Nothing found in:** OS-registered state, secrets (verified by reading the workflows and `git grep`).

## State of the Art

| Old approach | Current approach | Impact |
|--------------|------------------|--------|
| Stage label from config (`stage: 'beta'`) in four UI places | A dismiss-free site banner from config text | Wording and link in one place |
| "AI from scratch" comparison | "Your agent alone" vs "Your agent + Helpwright" (D-07) | Fair, and true to what is tested |

## Code Examples

### CHANGELOG skeleton (branch state)
```markdown
# Changelog

Helpwright's CLI, its Dart analyzer helper and its skill share one version. ... (keep the existing intro)

## Unreleased

## 0.1.0 — unreleased

- **Scan** ...
```
Tag day: the second heading becomes `## 0.1.0 — <date>`. [Pattern: release.yml:68-75]

### Banner text in config (sketch)
```ts
// website/src/site.config.ts (add; remove `stage`)
banner: {
  text: 'Helpwright 0.1 is new. Flutter only for now; expect changes.',
  linkText: 'Report an issue',
  linkHref: 'https://github.com/CodeCleverOG/helpwright/issues/new/choose',
},
```
```astro
---
// website/src/components/starlight/Banner.astro
import Banner from '../Banner.astro';
---
<Banner />
```
```js
// website/astro.config.mjs, in starlight({ components: { ... } })
Banner: './src/components/starlight/Banner.astro',
```
Style with `--sl-color-banner-bg` / `--sl-color-banner-text` on docs pages (the variables the default `Banner.astro` reads), and the site's own tokens on the landing page. [Source: website/node_modules/@astrojs/starlight/dist/components/Banner.astro]

### og label (render-assets.mjs:82)
```js
// before: `${siteConfig.stage[0].toUpperCase()}${siteConfig.stage.slice(1)} · v${siteConfig.version} · Flutter · No API key · Runs 100% local`
`v${siteConfig.version} · Flutter · No API key · Runs 100% local`
```

### Rename commands
```bash
git mv website/src/content/docs/docs/reference/beta-results.mdx \
       website/src/content/docs/docs/reference/test-results.mdx
```
Then fix the four inbound links and the sidebar slug (Item 1), run `pnpm assets` and `pnpm sync` in `website/`.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | A job skipped by a job-level `if` counts as passing for a required check (Phase 1 relied on this design) | Item 5 order, step 6 | A pull request that skips `Website` could be blocked; then drop `Website` from the required list |
| A2 | GitHub topics: lower case, digits, hyphens, up to 20 | Item 5 step 5 | A suggested topic is rejected; the maintainer edits it |
| A3 | GitHub and Starlight anchors drop the apostrophe: `#who-its-for` | Pitfall 6 | A dead contents link; verify on the rendered README |
| A4 | GitHub's social preview is uploaded by hand and is not taken from the website's meta tags | Item 2 | None of consequence |
| A5 | The widened diagram stays readable at 900 px (about 6 percent smaller) | Item 4 | The maintainer may prefer a shorter wording; see Open Question 2 |
| A6 | A failed tag run is fixed by re-running failed jobs (transient) or by moving the tag / bumping the patch (code) | Item 5 | Only affects the recovery advice |
| A7 | `releases/latest` ignores pre-releases (set by Phase 2 research) | Item 5 | Not used by this phase's steps; 0.1.0 is stable |

## Open Questions (RESOLVED)

All eight are settled: by the maintainer's decisions after research (D-14 to D-20 in 04-CONTEXT.md) or by a plan task.

1. **The social image has no "Beta results" text.**
   - Known: the label line is `Beta · v0.1.0 · Flutter ...` (`og.svg:41`); the criterion 6 text says "Beta results" is "Test results" in the image.
   - Recommendation: change the label line as in Item 2 and say in the plan that the criterion is met by removing "Beta". Optionally upload `og.png` to GitHub's social preview (maintainer).
   - RESOLVED by D-20: the label line drops "Beta"; the image has no "Beta results" text to rename (Plan 01).

2. **The new scan wording does not fit its 200 px box.**
   - Known: 230 px of text, 200 px box; D-12 forbids added lines or boxes. Measured in Item 4.
   - Recommendation: widen the first column and shift the rest (tested). The alternative is "a deterministic app graph, no AI" (175 px, fits), which drops "and gaps" from D-13. Ask the maintainer only if the widening is rejected.
   - RESOLVED by D-15: "a deterministic app graph, no AI"; it fits, so nothing is widened (Plan 03 Task 2).

3. **"rewrites only what it touched" has `helpwright diff` as its subject in the diagram.**
   - Known: `diff` lists; the agent rewrites. The SVG lines read "After a code change, / helpwright diff / ...".
   - Recommendation: in the SVG use "only what it touched is rewritten" (174 px, fits), and use "rewrites only what it touched" where the subject is the update step or the agent (README step 6, website step 7). The words are the same; the sentence stays true.
   - RESOLVED by D-18: the diagram says "only what it touched is rewritten" (Plan 03 Task 2).

4. **The opening paragraph still compares with "an AI from scratch".**
   - Known: `README.md:29` and `docs/index.mdx:8` end "Written by an AI from scratch, it guesses."; D-07 moves the comparison to "your agent alone"; the "guesses" claim is not tested.
   - Recommendation: reword to what is tested, e.g. "An agent that reads the code on its own has nothing that checks what it writes." Confirm with the maintainer when the plan is reviewed.
   - RESOLVED by D-17: "Asked alone, your agent writes from whatever it reads, and nothing checks it." in the README and the docs home (Plan 03 Task 1).

5. **"Who it's for" exists twice in the README.**
   - Known: `README.md:164` is a bold "Who it's for" for the knowledge base (6 bullets). The website's section (4 bullets, `index.mdx:38`) is for Helpwright as a whole.
   - Recommendation: add the website's four bullets as `## Who it's for` after "Why Helpwright", add it to the contents line, and rename the bold label at line 164 to "Who reads it". Same text on both surfaces.
   - RESOLVED by D-19: "Who it's for" stays as it is; nothing is added or renamed.

6. **Do the results apply to 0.1.0?**
   - Known: the numbers are from November-December 2026 runs; the rename and export changes came later.
   - Recommendation: keep "re-measured for each release" and the dates; do not add the word "release" to the figures.
   - RESOLVED by Plan 02 Tasks 1 and 2: the renamed results page and the README keep "re-measured for each release" and the dates ("Numbers from tests run in November–December 2026").

7. **Changelog date placeholder.**
   - Recommendation: `## 0.1.0 — unreleased` on the branch (the workflow refuses it), then a one-commit PR on tag day.
   - RESOLVED by Plan 02 Task 3 (the `## 0.1.0 — unreleased` heading) and Plan 04 Task 3 (the maintainer dates it in a small pull request before the tag).

8. **"Deterministic is bold once".**
   - Recommendation: once per surface, in the explaining spot (Item 4). Confirm at plan review.
   - RESOLVED by D-14: bold once per surface and explained once ("same code, same graph"), plain words elsewhere; the bold one is in the table (Plan 03 Task 1).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | tests, scripts | Yes, but wrong major | v24.22.2 (repo needs 26 per `.node-version`) | `main.test.ts` and `release.test.ts` pass on it; use CI for the rest |
| pnpm | `pnpm assets`, `pnpm sync` | Yes | `/usr/local/bin/pnpm` | `node scripts/render-assets.mjs` and `node scripts/sync-from-helpwright.mjs` run directly (done this session) |
| `sharp`, `wawoff2` in `website/node_modules` | `pnpm assets` | Yes | work (ran, output byte-identical) | — |
| Astro build | `website` checks | No | `node node_modules/astro/bin/astro.mjs build` fails with `Cannot find module '@bruits/satteri-darwin-x64'` (native module missing for this machine; `dist/` and `.astro/` were removed again) | CI `website` job; no local build claim |
| Flutter, Dart | fixtures, `check:full` | No | — | Maintainer's machine; CI |
| `gh` | read-only checks | Yes | signed in | — |
| `curl` | URL checks | Yes | — | — |

**Missing with no fallback:** none for the agent's file work. `pnpm check:full` and the three-OS install check can only be done by the maintainer.

## Security Domain

`security_enforcement` is enabled (ASVS level 1).

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V1 Architecture / V14 Configuration | Yes (release and Pages config) | Actions pinned to commit SHAs (REL-03, already done), job-level least permissions in `release.yml` and `pages.yml` |
| V2 Authentication, V3 Session, V4 Access control | No (static docs, no accounts) | — |
| V5 Input validation | Minimal | Link and content checks on the site |
| V6 Cryptography | No new use | Build attestation (Sigstore via `actions/attest`), `SHA256SUMS`; do not hand-roll |
| V10 Malicious code / supply chain | Yes | Attestation verified end to end on the first release (criterion 5) |
| Information disclosure | Yes | The pre-tag review of tracked files and history |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Private names, paths or notes left in files or history | Information disclosure | The greps in Item 5, `.planning/` read-through, the maintainer's own private-name list |
| A tag that publishes a build from an unreviewed commit | Tampering | Tag only a commit on `main` after CI is green; `release.yml` version gate; branch rule on `main` |
| Tampered release archive | Tampering | `gh attestation verify` and `SHA256SUMS` (installers check the sum) |
| Over-broad workflow token | Elevation of privilege | `release.yml` gives `id-token` and `attestations` write only to the `attest` job, `contents: write` only to `release` |
| Dated changelog skipped | Repudiation (wrong notes) | Heading `unreleased` makes the tag run fail |

## Sources

### Primary (HIGH confidence): this repository, read this session
- `.planning/phases/04-public-launch/04-CONTEXT.md`, `.planning/REQUIREMENTS.md`, `.planning/ROADMAP.md`, `.planning/STATE.md`, `.planning/PROJECT.md`, `.planning/config.json`
- `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `CLAUDE.md`
- `.github/workflows/release.yml`, `pages.yml`, `ci.yml`; `.github/assets/what-helpwright-makes-{light,dark}.svg`; `.github/ISSUE_TEMPLATE/config.yml`
- `website/src/site.config.ts`, `astro.config.mjs`, `src/pages/index.astro`, `src/components/*`, `src/content/docs/docs/**`, `scripts/*.mjs`, `README.md`, `package.json`
- `packages/cli/src/kb/validate.ts`, `diff.ts`, `review.ts`; `packages/cli/test/main.test.ts`, `release.test.ts`, `contributing.test.ts`; `skills/helpwright/SKILL.md`
- `website/node_modules/@astrojs/starlight/dist/components/Page.astro`, `Banner.astro`
- Read-only `gh repo view`, `gh api .../pages`, `gh run list`, `gh release list`; `curl -I` on the installers, the latest-release URL and the site

### Secondary / Tertiary
- None. No web research was needed; GitHub UI steps are tagged `[ASSUMED]` in the Assumptions Log.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH, nothing new.
- Architecture (where each change goes): HIGH, every line number read this session.
- Pitfalls: HIGH for repository-internal ones; MEDIUM for GitHub settings behaviour.
- Claims check: HIGH, read from the validation, diff and review code and the skill text.

**Research date:** 2026-12-11
**Valid until:** until the next commit touching `README.md`, `website/` or `release.yml`; line numbers move with edits, so the planner should re-grep the strings, not trust the numbers after another change lands.
