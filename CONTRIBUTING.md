# Contributing to Helpwright

Thanks for helping. Bug reports, fixes and new rulebooks for Flutter packages are all welcome.

## Reporting a problem

Open an issue on [GitHub](https://github.com/CodeCleverOG/helpwright/issues/new/choose) and pick a form. A bug report asks for:

- what you ran (`helpwright --version`, the command or the prompt you gave your agent),
- what you expected, and what happened instead,
- for a wrong or missing fact: the screen or widget, and the `file:line` in your app if you can share it,
- your operating system, and your Flutter version for a problem with a scan.

A feature or package request asks what it's for and, for a package, its name and version and a small example of how an app uses it.

Please don't paste private code or keys into an issue. A small app that shows the same pattern is the most useful thing you can send.

## Making a change

Start with [ARCHITECTURE.md](ARCHITECTURE.md): how the parts fit together and the rules every change keeps. To support a new widget or package, see [profiles/README.md](profiles/README.md).

You need Node 26, pnpm 10 or later (install it any way you like; in this repository it switches itself to the version pinned in `package.json`) and Flutter:

```bash
git clone https://github.com/CodeCleverOG/helpwright.git && cd helpwright
pnpm install
pnpm test        # unit tests, in seconds
pnpm check       # lint, types, tests; the Flutter fixture tests run when their inputs changed
pnpm check:full  # everything, plus the release build
```

- **Rules come from patterns, not from one app.** A new engine rule or rulebook line comes with a small fixture app in `fixtures/` that shows only that pattern, and its expected output.
- **The scan stays deterministic.** Same code, same output, byte for byte. Anything that writes output gets a test for that.
- **One mechanism per role.** A new widget or package is a rulebook line in `profiles/`, not a new branch in the engine.
- Run `pnpm check` before opening a pull request. The pull request template lists what else to include.

By sending a pull request, you agree that your contribution is licensed under the [Apache License 2.0](LICENSE), like the rest of Helpwright.

## Planned work

The roadmap and the plans for each piece of work are public, in [`.planning/`](.planning/):

- `PROJECT.md` says what Helpwright is for and the decisions so far, `REQUIREMENTS.md` what the current milestone delivers, `ROADMAP.md` its phases in order, and `STATE.md` where the work stands.
- `phases/<NN>-<name>/` is one folder per phase: its decisions (`CONTEXT`), research (`RESEARCH`), one `PLAN` file per plan with its tasks and checks, and a `SUMMARY` of what each plan did.
- `codebase/` describes the stack, conventions, structure, tests and known concerns in more detail.

Maintainers own `PROJECT.md`, `REQUIREMENTS.md` and `ROADMAP.md`. To change what is planned, open an issue first.

To take a piece of work, comment on its issue (or open one) to say you're taking it, then work it through:

- **With [GSD](https://github.com/open-gsd/gsd-core)**, which runs in Claude Code and other agents: `/gsd-execute-phase <N>` carries out a planned phase, `/gsd-quick` makes a small fix, and `/gsd-debug` tracks down a bug.
- **Without GSD:** read the phase's `PLAN` files and follow their tasks by hand.

The same rules and checks apply either way. GSD is a convenience, never a requirement.

## Versioning

Helpwright follows [semantic versioning](https://semver.org). Before 1.0, a minor version (0.2.0) brings new features and breaking changes, and a patch (0.1.1) brings fixes.

- **What counts as breaking:** a change to a command, a flag, an exit code, the `--json` output, a `helpwright.yaml` key, a file format, or what the skill does.
- **Scan output:** a change to what `helpwright scan` writes is always called out in `CHANGELOG.md`, even when it is a fix, because it makes `helpwright diff` flag approved docs.
- **File formats:** `schema_version` moves only with a file-format change.
- **The changelog:** every pull request that changes what users see adds a line under `## Unreleased` in `CHANGELOG.md`, adding that heading above the latest release if it isn't there yet.
- **1.0** comes when the CLI's flags, its `--json` output and the file formats are stable enough to promise compatibility.
- **Pre-releases:** a version such as `0.2.0-beta.1`, set in every version file, tagged `v0.2.0-beta.1`, with a dated `CHANGELOG.md` section of its own. It is published as a GitHub pre-release, which the install scripts never pick; `HELPWRIGHT_VERSION=0.2.0-beta.1` installs one on purpose.

## Releasing (maintainers)

1. Run `pnpm check:full`.
2. Set the version (a pre-release version such as `0.2.0-beta.1` is fine) in `packages/cli/package.json`, `packages/core/package.json`, `analyzers/dart/pubspec.yaml`, the Dart helper's `helperVersion` and the skill's version line. A test checks they agree.
3. Date the version's section in `CHANGELOG.md` (a heading such as `## 0.2.0 — 2027-01-05`), run `pnpm sync` in `website/` so the website's changelog matches (a test checks it), and commit.
4. Push the tag:

```bash
git tag v0.1.0 && git push origin v0.1.0
```

The release workflow builds for macOS (Apple chips and Intel), Linux (x64 and arm64) and Windows, and publishes the files with their checksums. It runs on version tags only. A tag with a pre-release version is published as a pre-release.

The first public release, 0.1.0, also has steps in GitHub's settings (Pages, the repository's description, website and topics, the rule on `main`) and checks after the tag (a download's attestation, the install on each system). [The launch checklist](.planning/phases/04-public-launch/04-LAUNCH-CHECKLIST.md) lists them in order.
