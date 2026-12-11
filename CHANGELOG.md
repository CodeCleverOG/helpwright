# Changelog

Helpwright's CLI, its Dart analyzer helper and its skill share one version. The files Helpwright writes carry a format number (`schema_version`); a newer Helpwright reads every older format, and an older Helpwright stops at a newer one and asks you to update.

## Unreleased

## 0.1.0 — unreleased

The first public release, for Flutter apps. All file formats are at version 1.

- **Install** with one line: `install.sh` for macOS and Linux, `install.ps1` for Windows. The installer checks both programs against the release's checksums and can install the skill at the same time (`--skill claude,codex --global --project <app>`; on Windows `-Skill`, `-Global`, `-Project`). Running it again updates Helpwright, and `--uninstall` removes it (Windows: `HELPWRIGHT_UNINSTALL=1`). It installs the latest stable release, or the version `HELPWRIGHT_VERSION` names.
- **The skill** for Claude Code, Cursor and Codex. Type `/helpwright` (`$helpwright` in Codex) and the agent does what the app needs next: the user manual (`.helpwright/kb/`) and the FAQs users ask (`.helpwright/content/faq/`) for a new app, the rest of a manual an earlier run left, or an update of only what a code change touched. `helpwright skill install claude cursor codex` writes it into the app, into other apps with `--project <path>`, or for every project with `--global`.
- **Scan** (`helpwright scan`): reads a Flutter app's code without running it and without AI, and writes the app graph to `.helpwright/artifacts/`: screens, actions, texts, forms, messages, navigation, conditions and permissions, plus every gap it couldn't work out, with the file and line. The same code always gives the same files.
- **Prepare** (`helpwright init`, `helpwright prepare`): sets up `.helpwright/` and fetches dependencies and generated code. If the app doesn't build, the scan stops with exit code 4 and prints the fix.
- **Validate** (`helpwright validate`): checks every citation, the format, and that every screen, task, error and permission is covered. `--fix` first fills in what Helpwright can.
- **Approve** (`helpwright approve`): only a person approves a FAQ, with a typed `yes` in a terminal, or `--yes` when they said yes to their agent in the chat. Each approval records what the FAQ rests on and the docs version: the app's version and a revision (`2.4.0 r1`).
- **Export** (`helpwright export`): writes the knowledge base and the approved FAQs together: `kb.docx`, `kb.md`, `faq.docx` and `faq.md` for support platforms, and `faq.json` for a Help screen in the app. Before there are FAQs it writes the knowledge base alone; it writes nothing while a FAQ waits for approval or while `helpwright validate` finds errors. `--support-out <folder>` and `--app-out <file>` write elsewhere.
- **Update** (`helpwright diff`): after a code change, lists the manual sections and FAQs it made stale, those to check, and what is new.
- **Inspect** (`helpwright status`, `helpwright show`): what the scan found and what it missed.
- **Uninstall** (`helpwright uninstall`): removes Helpwright from the computer after a typed `yes`; `--skills` also removes the skills installed with `--global`. Apps' `.helpwright/` folders stay.
- **Downloads you can check:** each release archive holds `LICENSE`, `NOTICE` and `THIRD-PARTY-NOTICES`, and has a GitHub build attestation that `gh attestation verify <archive> --repo CodeCleverOG/helpwright --signer-workflow CodeCleverOG/helpwright/.github/workflows/release.yml` checks.
