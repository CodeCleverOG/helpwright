---
last_mapped_at: 2026-12-11
---
# External Integrations

**Analysis Date:** 2026-12-11

Helpwright is a local command-line tool. It makes no network calls while it scans, exports or approves. It has no hosted service, no user accounts and no API keys. The integrations below are the programs it starts, the files it reads and writes, and the network downloads in the install and release scripts.

## APIs & External Services

**Language model providers:**
- None in the CLI or library. The LLM work is done by the user's own AI agent (Claude Code, Cursor or Codex) following the skill in `skills/helpwright/`. The agent's provider is outside this repository.

**Flutter and Dart toolchain (local programs, run as child processes):**
- Flutter SDK - located by `packages/cli/src/dart/toolchain.ts` (`.fvm/flutter_sdk`, `FLUTTER_ROOT`, `flutter` on `PATH`); versions read from SDK files, never by running Flutter
  - Run by `packages/cli/src/dart/prepare.ts`: `flutter pub get`, `flutter gen-l10n`, `dart run slang`, `dart run build_runner build --delete-conflicting-outputs` (only when the app uses them)
  - Run by the preflight: `packages/cli/src/dart/analysis.ts` (analyzer errors)
  - Child process runner: `packages/cli/src/exec.ts`, with a Windows batch-file path in `packages/cli/src/dart/toolchain.ts`
- Dart analyzer helper - `helpwright_dart_helper`, started by `packages/cli/src/dart/helper.ts` (`HELPWRIGHT_DART_HELPER` overrides its path). Talks JSON-RPC 2.0 over stdin and stdout (`analyzers/dart/lib/src/server.dart`); methods defined in `packages/core/src/schemas/protocol.ts` and `analyzers/dart/lib/src/api.dart`. Uses the app's own SDK through `analyzer` 14.5.0.

**Git (local program):**
- `git` is run by `packages/cli/src/kb/git.ts` and `packages/cli/src/kb/export.ts` for change detection: `rev-parse`, `check-ignore`, changed-file listing since the commit saved in `content.lock`. If git is missing or fails, the code falls back to a fingerprint comparison against the lock.

**GitHub (release and install):**
- `install.sh` and `install.ps1` download the latest release's files from `https://github.com/CodeCleverOG/helpwright/releases` (repository set by `REPO` in each script) and check them against the release's `SHA256SUMS`. `HELPWRIGHT_DOWNLOAD_BASE` overrides the download base.
- `install.sh` and `install.ps1` are fetched from `raw.githubusercontent.com/CodeCleverOG/helpwright/main/`.
- `.github/workflows/release.yml` builds the five platform archives on a version tag and uploads them with `gh release`.
- `.github/workflows/pages.yml` publishes `website/` to GitHub Pages on pushes to `main` that change the website.

**Node.js distribution (build only):**
- `scripts/build.ts` downloads the pinned official Node build from `https://nodejs.org/dist/v26.13.0/` and checks it against `SHASUMS256.txt` before embedding it in the binary. Not used at run time for users.

## Data Storage

**Databases:**
- None at run time. Artifacts, the KB and FAQs are plain files.
- SQLite via `node:sqlite` (FTS5): reserved for the planned bundle format; currently only tested in `packages/core/test/sqlite.test.ts`.

**File Storage:**
- Local filesystem only, inside the user's app:
  - `.helpwright/artifacts/` - the deterministic facts and gaps written by `helpwright scan` (`packages/cli/src/artifacts/files.ts`)
  - `.helpwright/kb/`, `.helpwright/content/` - the KB and FAQ files the agent writes (`packages/cli/src/kb/`)
  - `.helpwright/content/content.lock` - approval state, hashes and the git commit of the last approval (`packages/cli/src/kb/approval.ts`, schema `schemas/v1/content-lock.json`)
  - `.helpwright/export/` - exported files: `faq.json` for the app (`--app-out`), and `kb.docx`, `kb.md`, `faq.docx`, `faq.md` for support tools (`--support-out`) from `packages/cli/src/kb/export.ts`, `kb-export.ts`, `faq-docs.ts`, `docx.ts`
  - `.helpwright/helpwright.yaml` - the app's own rules, optional
  - `.helpwright/cache/` - gitignored cache (`.gitignore`)
- Reads from the app: `pubspec.yaml`, `pubspec.lock`, `l10n.yaml`, `slang.yaml`, `build.yaml`, ARB and JSON/YAML translation files, `ios/Runner/Info.plist`, `*.entitlements`, `android/app/src/main/AndroidManifest.xml` (`packages/cli/src/resources/`)

**Caching:**
- None as a service. `node_modules/.cache/` holds local check and build stamps (`scripts/check.ts`, `scripts/build.ts`).

## Authentication & Identity

**Auth Provider:**
- Not applicable. The CLI has no users, accounts or sessions.
- Approval is recorded by a person or by the user's agent on the user's own yes: `helpwright approve` (`packages/cli/src/kb/approval.ts`), which asks for a typed yes in a terminal or takes `--yes` when the agent runs it after the user's chat confirmation. No identity is stored beyond git's own history.

## Monitoring & Observability

**Error Tracking:**
- None.

**Logs:**
- Standard output and error only. `--json` output uses a fixed envelope with exit codes (`packages/cli/src/output.ts`, `main.ts`). Debug logging with `HELPWRIGHT_DEBUG=1` (`packages/cli/src/log.ts`).

## CI/CD & Deployment

**Hosting:**
- Downloads: GitHub Releases on `CodeCleverOG/helpwright`.
- Website: GitHub Pages, built by Astro in `website/` (`.github/workflows/pages.yml`, `actions/deploy-pages@v5`).

**CI Pipeline:**
- GitHub Actions, release workflow only (`.github/workflows/release.yml`), triggered by tags `v*`. It runs no tests; the release is built on macOS (arm64 and x64), Ubuntu 22.04 (x64 and arm64) and Windows 2022 (x64), packed with checksums, and each binary's `--version` is checked against the tag.
- The Pages workflow runs on pushes to `main` that change `website/**` or the workflow, and on manual dispatch.
- No test CI runs on pushes or pull requests. Checks run locally with `pnpm check` and `pnpm check:full`.

## Environment Configuration

**Required env vars:**
- None for normal use. The CLI runs with the user's `PATH`, plus Flutter (`FLUTTER_ROOT` or Flutter on `PATH` or FVM).
- Optional: `HELPWRIGHT_DEBUG`, `FLUTTER_ROOT`, `HELPWRIGHT_DART_HELPER`, and the install-script variables listed in `STACK.md`.

**Secrets location:**
- No secrets are used or stored. The repository has no `.env` loading and no credential files. `.gitignore` excludes build output, caches (plus two leftover entries for folders not in this repository; see CONCERNS.md).

## Webhooks & Callbacks

**Incoming:**
- None.

**Outgoing:**
- None. The CLI makes no HTTP requests at run time. The only outgoing downloads are the install scripts (GitHub Releases), the build script (nodejs.org) and the website build's package installs.

---

*Integration audit: 2026-12-11*
