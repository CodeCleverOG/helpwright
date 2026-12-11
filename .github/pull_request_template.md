## What changed and why

<!-- What this pull request does and why. For a change users see, what they will notice. -->

Related issue or plan: <!-- #123, or the plan in .planning/phases/ it carries out -->

## How it was tested

<!-- The commands you ran, the fixture you added or changed, anything you checked by hand. -->

## Checklist

<!-- Tick what applies. -->

- [ ] `pnpm check` passes.
- [ ] A new engine rule or profile line comes with a fixture in `fixtures/` that shows only that pattern, with its expected output.
- [ ] A file-format change: `pnpm schemas` run, the examples updated, and an entry in `CHANGELOG.md`.
- [ ] A change users see, or a change to what `helpwright scan` writes, has a line under `## Unreleased` in `CHANGELOG.md` (add the heading above the latest release if it isn't there).
- [ ] The docs the change affects are updated (README.md, ARCHITECTURE.md, CLAUDE.md, the website).
- [ ] No private code, app names, personal paths or keys in the code, tests, fixtures or this description.
