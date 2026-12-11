# Launch checklist: Helpwright 0.1.0

The steps to the first public release, in order. A maintainer does each one and ticks it here. The repository is already public, so each check meant for "before the repository is made public" is done before the `v0.1.0` tag instead.

- Repository: https://github.com/CodeCleverOG/helpwright
- Website: https://codecleverog.github.io/helpwright/

Agents prepare files and pull requests. They never push to `main`, never push a tag and never change a setting: every step below that does one of those is a maintainer's.

## 1. Before the launch pull request merges

- [ ] **Files and history reviewed** for secrets, personal paths, private app names and internal notes, `.planning/` included. From the repository root:
  - `git grep -n -I -E '(^|[^A-Za-z0-9_.-])(/Users/[A-Za-z]|/home/[a-z]+/)|[A-Z]:\\Users' -- . ':!pnpm-lock.yaml'` finds only made-up test values (`/Users/x/`, `/home/me/`, `/home/dev/`) and the planning notes that quote them.
  - `git grep -n -I -E 'ghp_[A-Za-z0-9]{20}|github_pat_[A-Za-z0-9_]{20}|AKIA[0-9A-Z]{12}|-----BEGIN [A-Z ]*PRIVATE KEY' $(git rev-list --all) -- . ':!pnpm-lock.yaml'` prints nothing.
  - `git ls-files | grep -i -E '(^|/)\.env|\.pem$|\.key$|secret|credential'` prints nothing.
  - `git log --format='%an <%ae>' | sort | uniq -c` shows only the names and addresses you mean to publish.
  - Your own list of private app and repository names, searched in the tree and the history. The list is not kept in this repository.
  - `.planning/` and `CHANGELOG.md` read once.
- [ ] **GitHub Pages is on:** Settings → Pages → Build and deployment → Source: GitHub Actions. Do it before the merge: the merge starts the `Website` workflow, which fails while Pages is off.
- [ ] **CI is green** on the launch pull request: `Lint, types and unit tests`, `Flutter fixtures`, `Dart helper`, `Which parts changed` and `Website`.
- [ ] **Merged** into `main`.

## 2. After the merge

- [ ] **The website is live.** The `Website` workflow run on `main` passed (if it failed or did not run, start it by hand from the Actions tab). https://codecleverog.github.io/helpwright/ opens, and its install commands, the docs, the GitHub link and https://codecleverog.github.io/helpwright/docs/reference/test-results/ work.
- [ ] **The About box** has the description, website and topics:
  - Description: `Helpwright turns your app's code into a complete user manual, writes the FAQs from it, and keeps both up to date when the code changes.`
  - Website: `https://codecleverog.github.io/helpwright/`
  - Topics: `flutter`, `dart`, `documentation`, `user-manual`, `faq`, `knowledge-base`, `help-center`, `claude-code`, `cursor`, `codex`, `cli`, `developer-tools`
  - Check with `gh repo view CodeCleverOG/helpwright --json description,homepageUrl,repositoryTopics,visibility`, and open the repository in a private window, signed out: it opens, with the description, website and topics.
- [ ] **A rule on `main`** (Settings → Rules → Rulesets, or Settings → Branches) requires a pull request and the five CI checks above. A check skipped because the website did not change counts as passed.
- [ ] **`pnpm check:full` passes** on `main`, on a machine with Flutter.
- [ ] **The version files agree on 0.1.0:** `packages/cli/package.json`, `packages/core/package.json`, `analyzers/dart/pubspec.yaml`, `helperVersion` in `analyzers/dart/lib/helpwright_dart_helper.dart` and the version line in `skills/helpwright/SKILL.md` (a test checks these), and `version` in `website/src/site.config.ts` (no test checks it).

## 3. Release day

- [ ] **The changelog is dated** in a small pull request: in `CHANGELOG.md`, `## 0.1.0 — unreleased` becomes `## 0.1.0 — <today, YYYY-MM-DD>`; then `pnpm sync` in `website/` copies it to the website (a unit test fails until it does). CI green, merged. The release workflow refuses the tag while the heading says "unreleased".
- [ ] **The tag is pushed** from `main` at that merge: `git switch main && git pull && git tag v0.1.0 && git push origin v0.1.0`.
- [ ] **The release run passed:** five builds, `Attest the archives` and `Publish the release`. The release holds `helpwright-macos-arm64.tar.gz`, `helpwright-macos-x64.tar.gz`, `helpwright-linux-x64.tar.gz`, `helpwright-linux-arm64.tar.gz`, `helpwright-windows-x64.zip` and `SHA256SUMS`; its notes are the changelog's 0.1.0 section; it is not marked as a pre-release.
- [ ] **A download checks out:** download your platform's archive from the release page, then `gh attestation verify helpwright-macos-arm64.tar.gz --repo CodeCleverOG/helpwright --signer-workflow CodeCleverOG/helpwright/.github/workflows/release.yml --source-ref refs/tags/v0.1.0` (with your archive's name) passes.
- [ ] **The one-line install works** on macOS, Linux and Windows (the commands in the README's "Detailed guide"), and `helpwright --version` prints `helpwright 0.1.0` on each.
- [ ] **The website's changelog** shows the dated 0.1.0 section.
- [ ] Optional: upload `website/public/og.png` as the repository's social preview (Settings → General → Social preview).

## 4. Afterwards

- [ ] This list ticked and committed in a docs pull request.

If a build fails after the tag: re-run the failed jobs when the cause was passing (the release job uploads into the release it already made). If the code needs a fix, decide then whether to move the tag or release 0.1.1.
