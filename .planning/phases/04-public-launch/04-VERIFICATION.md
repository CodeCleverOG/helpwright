---
phase: 04-public-launch
verified: 2026-12-11T15:27:00Z
status: passed
score: 8/8 must-haves verified
covered_files:
  - .github/assets/what-helpwright-makes-dark.svg
  - .github/assets/what-helpwright-makes-light.svg
  - .github/pull_request_template.md
  - .planning/phases/04-public-launch/04-01-PLAN.md
  - .planning/phases/04-public-launch/04-01-SUMMARY.md
  - .planning/phases/04-public-launch/04-02-PLAN.md
  - .planning/phases/04-public-launch/04-02-SUMMARY.md
  - .planning/phases/04-public-launch/04-03-PLAN.md
  - .planning/phases/04-public-launch/04-03-SUMMARY.md
  - .planning/phases/04-public-launch/04-04-PLAN.md
  - .planning/phases/04-public-launch/04-04-SUMMARY.md
  - .planning/phases/04-public-launch/04-LAUNCH-CHECKLIST.md
  - CHANGELOG.md
  - CONTRIBUTING.md
  - README.md
  - packages/cli/test/release.test.ts
  - website/assets/og.svg
  - website/astro.config.mjs
  - website/public/og.png
  - website/scripts/render-assets.mjs
  - website/src/components/FlowDiagram.astro
  - website/src/components/Footer.astro
  - website/src/components/starlight/Footer.astro
  - website/src/components/starlight/SiteTitle.astro
  - website/src/content/docs/docs/changelog.md
  - website/src/content/docs/docs/concepts/app-graph.mdx
  - website/src/content/docs/docs/concepts/how-it-works.mdx
  - website/src/content/docs/docs/concepts/updates.mdx
  - website/src/content/docs/docs/index.mdx
  - website/src/content/docs/docs/reference/test-results.mdx
  - website/src/pages/index.astro
  - website/src/site.config.ts
  - website/src/styles/docs.css
covered_digest: "v3:sha256:e40462d4589898defc22a609a526749ca908d26ea27d7b63cc8ba42108176f91"
behavior_unverified: 0
overrides_applied: 0
re_verification: false
decision_coverage:
  honored: 14
  total: 14
  not_honored: []
human_verification:
  - test: "Sign off the three places where the launch differs from the letter of the roadmap: `pnpm check:full` was not run as one command; `CHANGELOG.md` has no empty `## Unreleased` heading; the Why Helpwright table has a \"What you get\" row again."
    expected: "The maintainer accepts that CI and the release run on the tagged commit stand in for `pnpm check:full` (and ticks that box with its note, or leaves it unticked on purpose). The maintainer accepts the changes made in pull requests #2 and #3 in place of D-05 and D-16."
    why_human: "Criterion 1 asks for every checklist box ticked and an empty `## Unreleased`. Only the maintainer can accept a different record. The evidence is in the report; the decision is not an agent's."
---

# Phase 4: Public launch Verification Report

**Phase Goal:** The repository is public with its website live and a first tagged release that anyone can install with one command. A maintainer, not an agent, makes the repository public in GitHub settings; this phase prepares for that and records a checklist.
**Verified:** 2026-12-11T15:27:00Z
**Status:** passed (maintainer sign-off)
**Re-verification:** No, initial verification

Everything below was read from the files in the repository, from read-only `gh` and `curl` calls to the public repository, its release and its website, and from commands run during this verification. The SUMMARY files were used only to find the files. The success criteria are the roadmap's 1 to 8, read with D-15 to D-22 in `04-CONTEXT.md`.

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | A launch checklist is recorded and ticked: files and history reviewed, CI green, `pnpm check:full`, version files and a dated 0.1.0 changelog agree, Pages source set to GitHub Actions | VERIFIED (see the sign-off item) | `04-LAUNCH-CHECKLIST.md` has 17 boxes; 15 are ticked. The two open boxes are `pnpm check:full` (with a note) and the optional social preview. **Review:** my own run of the checklist's greps over the tree and every commit found no personal paths (only made-up test values), no tokens or private keys, no key files and one author address. **CI:** the CI run on `main` at the tagged commit passed all five jobs, and pull requests #1, #2 and #3 each passed the same five checks. **Pages:** the Pages API reports `build_type: workflow`. **Versions:** both `package.json` files, `pubspec.yaml`, `helperVersion`, the skill's version line and `site.config.ts` say 0.1.0; the one-version test passes. **Changelog:** one section, `## 0.1.0 — 2026-12-11`, no history from before; the website copy matches (the changelog test passes) and the live page shows the date. **`pnpm check:full`:** my judgement is that it is met in substance. It runs lint, typecheck, unit tests, fixtures, Dart tests and `pnpm build`. On the tagged commit, CI ran the first five (`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:fixtures` with Flutter, `pnpm test:dart`) and the release run ran `pnpm build` on all five platforms, all green. What is missing is one run on one machine and the tick. The empty `## Unreleased` heading was removed in #3; `CONTRIBUTING.md` and the pull request template now say to add it back when needed. Both differences are for the maintainer to sign off. |
| 2 | A signed-out visitor sees the repository, its description, website link and topics | VERIFIED | An unauthenticated `curl` of the GitHub API returns `private: false`, the description, `homepage: https://codecleverog.github.io/helpwright/` and the 12 topics. The signed-out repository page answers 200 and links all 12 topics and the website. The description has one more sentence than the checklist's text ("Supports Flutter today; more mobile and web stacks next."). |
| 3 | The website is reachable at its Pages address, and its install commands and links work | VERIFIED | The home page, `/docs/`, the installation page, `/docs/reference/test-results/`, `/docs/changelog/`, `og.png` and `llms.txt` answer 200. All 35 internal links found on the home page, the docs home, the installation page and the test results page answer 200. The install commands point at `raw.githubusercontent.com/.../main/install.sh` and `install.ps1`; both answer 200 and equal the files on `main` (the `.ps1` differs only in CRLF line ends, as `.gitattributes` sets). The GitHub and releases links answer 200. The old `beta-results` page is gone (404). The live `og.png` is byte-identical to the one in the repository. The `Website` run on `main` at the tagged commit passed `build` and `deploy`. |
| 4 | Pushing `v0.1.0` publishes a release with the five archives and `SHA256SUMS`, and the one-line install on macOS, Linux and Windows prints `helpwright 0.1.0` | VERIFIED (install: the maintainer's check) | The tag is on the remote at the merge of #3, the head of `main`. The `Release` run on the tag passed all seven jobs: five builds, `Attest the archives`, `Publish the release`. Release "helpwright 0.1.0" is not a draft or a pre-release and holds exactly the five archives and `SHA256SUMS`. Its notes equal the changelog's 0.1.0 section. `releases/latest` redirects to `v0.1.0`, and `releases/latest/download/SHA256SUMS` and an archive download. Both install scripts fetch `releases/latest/download/<archive>` and stop unless the archive matches `SHA256SUMS`. A downloaded `helpwright-linux-x64.tar.gz` matches `SHA256SUMS` and holds `helpwright`, `helpwright_dart_helper`, `LICENSE`, `NOTICE` and `THIRD-PARTY-NOTICES` (3585 lines, headed "Third-party notices for Helpwright 0.1.0"). The installs on the three systems and the printed version are the maintainer's check, recorded in the checklist. |
| 5 | `gh attestation verify` succeeds on an archive downloaded from the release | VERIFIED | Re-run here on the downloaded `helpwright-linux-x64.tar.gz` with `--repo CodeCleverOG/helpwright --signer-workflow CodeCleverOG/helpwright/.github/workflows/release.yml --source-ref refs/tags/v0.1.0`: exit 0. The certificate names the repository, `refs/tags/v0.1.0`, the `release.yml` workflow at that tag and the tagged commit. The statement covers all five archives with the same digests as `SHA256SUMS`. A control run with `--source-ref refs/tags/v9.9.9` fails (exit 1). Phase 2's two deferred items are closed by this and by the five-platform release run. |
| 6 | "Beta" is no longer a product label; "Test results" everywhere; the social image's label drops "Beta" | VERIFIED | `git grep -i beta` outside `.planning`, fixtures and Dart tests finds only test data, the pre-release example `0.2.0-beta.1`, and code comments about the private beta's format 0 (kept on purpose). No `beta-results` or "Beta results" is left. The README badge is `0.1.0`, its section and contents entry say "Test results" with the `#test-results` anchor. The website page is `docs/reference/test-results.mdx`, titled "Test results", with its sidebar entry; the live docs show it. The site config has no stage key. `og.svg` and `og.png` read "v0.1.0 · Flutter · No API key · Runs 100% local"; I viewed `og.png`. No live page I fetched has "beta" except the installation page's pre-release example. |
| 7 | "Why Helpwright" is accurate, compares with a coding agent alone, and the README and the website say the same thing | VERIFIED | The table in `README.md` and in `website/src/content/docs/docs/index.mdx` is the same, line for line. Its columns are "By hand", "Your agent alone" and "Your agent + Helpwright", with D-16's seven rows. Both openings end with D-17's sentence. The claims match the code. `validate.ts` checks every citation and fails while a screen, flow (task), error with text or permission is in no section and not listed as left out. "Setting" in the Coverage cell is the maintainer's explicit choice (D-16), although validation does not count settings. Gaps carry file and line by design. `helpwright diff` lists what a change touched. No limits line, by the maintainer; Flutter-only is in the badges and "Supported today". The live docs home shows the same table. Pull request #2 added a last row, "What you get", which D-16 had dropped; see the sign-off item. |
| 8 | The edge is named at each step: the diagrams, the README's opening and How it works, the website's home and docs home | VERIFIED | Both SVGs: the scan box says "a deterministic app graph, no AI" (D-15), the knowledge base line "· every fact cited and checked", the update line "only what it touched is rewritten" (D-18). Their `<desc>` and both README alt texts say the same. I rendered both SVGs and viewed them: the three lines sit inside their spaces, and nothing else moved. The README's opening says "the same way every time and with no AI" and "every fact cited and checked"; its text diagram and steps match. `FlowDiagram.astro`, its screen-reader caption, `how-it-works.mdx`, the landing page's steps and pillars ("A deterministic app graph.", "Only what a change touched is rewritten.") and the docs home carry the same words. "Deterministic" is bold once per surface, in the Starts from row. The live pages show the new wording. |

**Score:** 8/8 truths verified (0 behavior-unverified)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `.planning/phases/04-public-launch/04-LAUNCH-CHECKLIST.md` | the ticked launch checklist | VERIFIED | Linked from `CONTRIBUTING.md` "Releasing (maintainers)". Two boxes open, each with a note. |
| `CHANGELOG.md`, `website/src/content/docs/docs/changelog.md` | one dated 0.1.0 section, synced | VERIFIED | Guarded by the new changelog test in `release.test.ts`. |
| `README.md`, `website/src/content/docs/docs/index.mdx` | the Why table, the openings, Test results | VERIFIED | Tables identical. |
| `.github/assets/what-helpwright-makes-{light,dark}.svg` | the edge wording, no geometry change | VERIFIED | Rendered and viewed. |
| `website/src/components/FlowDiagram.astro`, `website/src/pages/index.astro`, `website/src/content/docs/docs/concepts/how-it-works.mdx` | the edge wording on the website | VERIFIED | Live on Pages. |
| `website/src/content/docs/docs/reference/test-results.mdx`, `website/astro.config.mjs` | the renamed page and its sidebar entry | VERIFIED | Live, 200. |
| `website/assets/og.svg`, `website/public/og.png`, `website/scripts/render-assets.mjs`, `website/src/site.config.ts` | the label without a stage | VERIFIED | Viewed. |
| `packages/cli/test/release.test.ts` | the website changelog equals `CHANGELOG.md` | VERIFIED | Passes. |

### Key Link Verification

| From | To | Status | Details |
|------|----|--------|---------|
| The `v0.1.0` tag | the `Release` run | WIRED | The run on the tag passed all seven jobs. |
| `Attest the archives` | `gh attestation verify` | WIRED | Re-run here: passes for the right tag, fails for a wrong one. |
| `install.sh`, `install.ps1` on `main` | `releases/latest/download` | WIRED | `latest` resolves to `v0.1.0`; `SHA256SUMS` and the archives download. |
| The website's install commands | the raw install scripts | WIRED | Both answer 200 and equal `main`. |
| `CHANGELOG.md` | the website changelog and the release notes | WIRED | The sync test passes; the release notes equal the 0.1.0 section. |
| The About box | the Pages site | WIRED | `homepageUrl` is the live site. |

### Data-Flow Trace (Level 4)

Not applicable: the phase changes docs, images, a test, settings and a release. It renders no dynamic data.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| The website changelog equals `CHANGELOG.md` | `vitest run packages/cli/test/release.test.ts -t 'the changelog'` | 1 passed | PASS |
| One version across the CLI, core, the helper, the skill and the changelog | `vitest run packages/cli/test/main.test.ts -t 'is one version'` | 1 passed | PASS |
| The repository is public with its About box | unauthenticated `curl` of the GitHub API | public, description, website, 12 topics | PASS |
| The release | `gh release view v0.1.0` | 6 files, not a draft or pre-release | PASS |
| The release, CI and Website runs on the tagged commit | `gh run view` | all jobs success | PASS |
| A download checks out | `shasum -c SHA256SUMS`, `gh attestation verify ... --source-ref refs/tags/v0.1.0` | OK, exit 0 | PASS |
| The website | `curl` of 7 pages and 35 internal links | all 200 | PASS |
| The rule on `main` | `gh api .../rulesets/<id>` | active: pull request, the five checks, no force push, no deletion, no bypass | PASS |
| `helpwright --version` from a downloaded macOS archive | not run | The tool permission was denied for a second download and running the binary. | SKIP (the maintainer's check covers it) |

### Probe Execution

Step 7c: SKIPPED (the phase declares no `probe-*.sh`).

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| LNCH-01 | 04-01 to 04-04 | The website is deployed on GitHub Pages and reachable | SATISFIED | Truth 3 |
| LNCH-02 | 04-04 | Description, website link and topics set | SATISFIED | Truth 2 |
| LNCH-03 | 04-04 | The repository is public | SATISFIED | Truth 2: `visibility: public`, opens signed out |
| LNCH-04 | 04-04 | A first tagged release, installed by the one-line commands | SATISFIED | Truths 4 and 5 |

No orphaned requirements. `REQUIREMENTS.md` still shows LNCH-01 to LNCH-04 as Pending, and `ROADMAP.md` shows Phase 4 as Planned, 0/4, with its plans unticked. These are bookkeeping for the orchestrator to update.

### Decision Coverage

All trackable CONTEXT.md decisions are honored by shipped artifacts (14/14, from `check.decision-coverage-verify`). Two later changes by the maintainer, in merged pull requests: #2 put "What you get" back as the last row of the Why table (D-16 had dropped it), and #3 removed the empty `## Unreleased` heading (D-05 had kept it). D-04 (no `SECURITY.md`), D-19 (Who it's for unchanged), D-20 and D-21 (no banner) hold.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| none | | No TBD, FIXME or XXX in the files changed by this phase | | |

Info only:

- The checklist's description text is shorter than the live one. The live one adds "Supports Flutter today; more mobile and web stacks next." This is not a problem for criterion 2.
- `https://codecleverog.github.io/helpwright/install.sh` is 404. Nothing points there: the commands use `raw.githubusercontent.com`.
- The optional social preview (Settings, General) is not uploaded.
- The checklist records one accepted leftover: a commit id from the private repository in the first commit's history of `.planning/STATE.md`.
- A `Website` run on `main` failed before Pages was turned on. That was expected (D-22). Every run since then passed.

### Human Verification Required

1. **Sign off the record for criterion 1, and the two later wording changes.**
   **Test:** Read truth 1 and truth 7 above. Decide whether the CI run and the release run on the tagged commit stand in for `pnpm check:full`. Decide whether the changelog without an empty `## Unreleased` and the Why table with its "What you get" row are what you want.
   **Expected:** You accept them, and either tick the `pnpm check:full` box with its note or leave it unticked on purpose. Optionally run `pnpm check:full` once on a machine with Flutter.
   **Why human:** Criterion 1 asks for every box ticked and an empty `## Unreleased`. Only the maintainer can accept a different record.

Not verified here, and taken from the maintainer's report in the checklist: the one-line install on macOS, Linux and Windows, and `helpwright --version` printing `helpwright 0.1.0` after it. The release, the checksums, the attestation and the install scripts' download path were checked here.

### Gaps Summary

No gaps. The repository is public with its description, website and topics. The website is live on GitHub Pages, and its install commands and links work. `v0.1.0` published a normal release with five archives and `SHA256SUMS`, and the attestation checks out on a downloaded archive. "Beta" is gone as a label, "Test results" is used everywhere, and the Why table and the edge wording are the same in the README, the website and the diagrams. The status is `human_needed` only for one sign-off: `pnpm check:full` was covered by CI and the release run, not by one local run, and two wordings changed after the plan by the maintainer's own pull requests.

---

_Verified: 2026-12-11T15:27:00Z_
_Verifier: Claude (gsd-verifier)_

## Maintainer Sign-off

2026-12-11: the maintainer accepted the three differences from the letter of criterion 1 and of D-05 and D-16: `pnpm check:full` is covered by CI on the tagged commit and by the release build on all five platforms; the empty `## Unreleased` heading was removed in #3; "What you get" is back as the last row of the "Why Helpwright" table in #2. The installs on macOS, Linux and Windows are the maintainer's report.
