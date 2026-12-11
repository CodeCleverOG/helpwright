# Phase 4: Public launch - Context

**Gathered:** 2026-12-11
**Status:** Ready for planning

<domain>
## Phase Boundary

Get Helpwright ready for its first public release, 0.1.0, and record the launch checklist. Covers LNCH-01 to LNCH-04 and Phase 4's success criteria 1 to 8. Agents prepare files and pull requests; the maintainer does every step in GitHub settings, pushes the tag and checks the release.

</domain>

<decisions>
## Implementation Decisions

Agreed with the maintainer on 2026-12-11.

### Where the work happens
- **D-01:** The repository is already public (the maintainer's choice: the code was moved here as one commit and pushed to `main`). Checklist items worded "before the repository is made public" now mean "before the `v0.1.0` tag". The first commit was scanned for private names, personal paths and private commit references before it was pushed.
- **D-02:** Work goes on a branch and lands through a pull request to `main`, with CI green. Agents never push to `main` and never push tags.
- **D-03:** Maintainer-only steps, planned as human checkpoints and listed in the launch checklist: Pages source set to GitHub Actions (the first deploy failed only because Pages was off), the repository description, website link and topics, required checks on `main`, pushing `v0.1.0`, `gh attestation verify` on a downloaded archive, and the install command on macOS, Linux and Windows.
- **D-04:** No `SECURITY.md` for now (the maintainer).

### CHANGELOG and "beta" (criteria 1 and 6)
- **D-05:** `CHANGELOG.md` becomes an empty `## Unreleased` plus one `## 0.1.0 — <date>` entry saying what 0.1.0 does, with no pre-release history. The date is filled in on the day of the tag. The website's copy follows through `pnpm sync`.
- **D-06:** "Beta" goes as a product label everywhere criterion 6 lists, including the README's version badge (`0.1.0 beta` becomes `0.1.0`) and its contents line.

### "Why Helpwright" (criterion 7)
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

### The edge at each step (criterion 8)
- **D-12:** Keep it short: diagrams must not turn into blocks of text (the maintainer). Change words, never add lines or boxes. The agent's box in the first diagram stays as it is.
- **D-13:** Wordings, the same wherever they appear:
  - scan: "a deterministic app graph and gaps, no AI" (the first diagram's scan box, light and dark);
  - knowledge base: "every fact cited and checked";
  - update: "rewrites only what it touched".
  The SVG `<title>`/`<desc>` and both images' alt text follow, e.g. "Helpwright scans your code into a deterministic app graph, with no AI; your agent writes …".
- **D-14:** "Deterministic" is bold once and explained once, "same code, same graph, byte for byte"; plain words elsewhere. The README's opening paragraph adds that the app graph is made the same way every time, with no AI. The README's "How it works", the website's home and docs home and "How it works", and "Trust and privacy" are checked for the same wording.

### Claude's Discretion
- Exact cell wording within D-08's meaning, the checklist's file and layout, how the social preview image is rebuilt (the existing script or source, if any).

</decisions>

<decisions_after_research>
## Decisions after research (the maintainer, 2026-12-11)

These replace the matching parts of D-08, D-11 and D-13 above.

- **D-15:** The first diagram's scan box says "a deterministic app graph, no AI". It fits the current box, so the diagram keeps its size; nothing is widened.
- **D-16:** The "Why Helpwright" table, the whole of it, in the README and the website docs home alike ("What you get" goes):

  |  | By hand | Your agent alone | **Your agent + Helpwright** |
  |---|---|---|---|
  | **Starts from** | Memory | The files it opens | A **deterministic** app graph: same code, same graph |
  | **Coverage** | What someone remembers | What it happened to read | Every screen, task, setting, error and permission, or a reason why not |
  | **Unknowns** | Found by users | Not listed | Gaps, with file and line |
  | **Accuracy** | Until the next release | Unchecked | Every citation checked |
  | **After a change** | Reread everything | Start over | Only what the change touched is rewritten |
  | **Review** | The writer | You read it all | Every page and FAQ cites its source, so you can check it; you approve each FAQ |
  | **Cost** | Weeks of writing | Your agent's usage | Your agent's usage; no server, API key or account |

  "Setting" stays in Coverage for now (the maintainer), although validation's coverage check counts screens, tasks, errors and permissions.
- **D-17:** The opening line "Written by an AI from scratch, it guesses." becomes "Asked alone, your agent writes from whatever it reads, and nothing checks it." in the README and the docs home.
- **D-18:** The diagram's update line says "only what it touched is rewritten" (`helpwright diff` finds it; the agent rewrites). The knowledge base line says "every fact cited and checked".
- **D-19:** "Who it's for" stays as it is: the README's existing one is not renamed and the website's section is not added to the README (replaces D-11).
- **D-20:** The social preview image drops "Beta" from its label line; there is no "Beta results" text in it.
- **D-21:** No website banner for now (the maintainer): criterion 6 is met by dropping "beta" everywhere; no new banner component.
- **D-22:** The maintainer turns on GitHub Pages (Source: GitHub Actions) before the Phase 4 pull request merges.
</decisions_after_research>
