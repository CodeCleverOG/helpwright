---
phase: 01-ci-on-pull-requests
reviewed: 2026-12-11T00:00:00Z
depth: standard
files_reviewed: 10
files_reviewed_list:
  - .github/workflows/ci.yml
  - .github/workflows/release.yml
  - packages/cli/test/ci.test.ts
  - .prettierignore
  - CONTRIBUTING.md
  - README.md
  - CLAUDE.md
  - ARCHITECTURE.md
  - website/README.md
findings:
  critical: 0
  warning: 3
  info: 4
  total: 7
status: issues_found
---

# Phase 1: Code Review Report

**Reviewed:** 2026-12-11
**Depth:** standard
**Files Reviewed:** 9 (10 entries counting the `release.yml` pnpm step separately from the docs set)
**Status:** issues_found

## Summary

The workflow security posture is sound. There is no `pull_request_target`, no secrets or vars, a workflow-level `contents: read` and no job-level overrides. `persist-credentials: false` is set on every checkout. No `${{ }}` expression reaches a `run:` body, and `GITHUB_EVENT_NAME` is read from the environment. Fork PRs get the same read-only token and no secrets. Every job has a timeout, and runners are pinned. `pnpm/action-setup` sits after `setup-node` and before the first pnpm call. The website `package_json_file` path is correct (relative to the workspace root). I found no injection, token-leak or fork-escalation path. Major-tag actions were excluded as instructed.

The defects are in the `changes` filter's failure mode, the push-to-main concurrency semantics, and test robustness. I ran `packages/cli/test/ci.test.ts` here (13 passed, about 470 ms per filter test) and reproduced the filter defect directly.

## Warnings

### WR-01: The `changes` filter fails open to "skip the website" when `git diff` errors

**Status: fixed.** The diff is captured in a variable so a failing `git diff` fails the step; `ci.test.ts` covers the single-commit failure and asserts `fetch-depth` is at least 2.

**File:** `.github/workflows/ci.yml:103-109` (test gap: `packages/cli/test/ci.test.ts:188-208`)
**Issue:** `[ -z "$(git diff ... )" ]` discards the exit status of the command substitution. If `git diff` fails, the output is empty, the test is true, and the script writes `website=false` and exits 0. Reproduced in a one-commit repo, which is what a default `fetch-depth: 1` checkout of a merge commit looks like:

```
fatal: bad revision 'HEAD^1'
website=false
exit=0
```

So `fetch-depth: 2` (line 100) is the only thing keeping the Website gate alive. If someone removes it or changes it to the default, the job stays green and the website checks silently stop running on every PR. The same happens if HEAD is ever not a merge commit. A gate that quietly turns itself off is worse than one that fails loudly. `ci.test.ts` covers only the happy path: it never asserts `fetch-depth` or the failure case.

**Fix:** capture the diff in an assignment so `-e` aborts on failure, and cover it in the test.

```yaml
run: |
  website=true
  if [ "$GITHUB_EVENT_NAME" = pull_request ]; then
    changed="$(git diff --name-only HEAD^1 HEAD -- website .github/workflows/ci.yml)"
    [ -n "$changed" ] || website=false
  fi
  echo "website=$website" >> "$GITHUB_OUTPUT"
```

In `ci.test.ts`, add a case that runs the script in a repository with a single commit and expects a non-zero exit status. Also assert that the `changes` job's checkout has `with['fetch-depth']` of at least 2.

### WR-02: A push to `main` is not guaranteed to get a CI run, contrary to the comment

**Status: fixed.** Each push to `main` has its own concurrency group (its commit); pull requests keep per-ref cancellation. Comment and test assertion updated.

**File:** `.github/workflows/ci.yml:21-24`
**Issue:** The comment says "a run on main always finishes". With `cancel-in-progress: false`, GitHub keeps one running and one pending run per group. If a third push arrives while one is running and one is pending, the pending run is cancelled. Some commits on `main` then never get a CI run, which is exactly the post-merge safety net the push trigger exists for. `ci.test.ts:51-52` pins the current group string, so the gap is locked in.
**Fix:** give each push to `main` its own group, and keep per-PR cancellation:

```yaml
concurrency:
  group: ci-${{ github.event_name == 'pull_request' && github.ref || github.sha }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
```

Update the matching assertion in `ci.test.ts` and the comment. Alternatively, reword the comment to say what really happens.

### WR-03: The filter tests inherit the developer's git environment, and run under the default 5 s timeout

**Status: fixed.** Git runs through an isolated environment helper (`HOME` in the temp dir, no global or system config, no inherited `GIT_*`), `git init -b main` replaces reading the default branch, and the filter `describe` has a 30 s timeout.

**File:** `packages/cli/test/ci.test.ts:154-186`
**Issue:**
- **Environment inheritance.** The `git(...)` helper, and `execFileSync('git', ['branch', ...])`, inherit `process.env`, while the script itself runs with a scrubbed env. Inherited variables can redirect the "temporary" repository. `GIT_DIR`, `GIT_INDEX_FILE` and `GIT_WORK_TREE` are set when `pnpm test` is launched from a git hook or `git rebase --exec`, and they point `git add` and `git commit` at the real repository. A global `core.hooksPath`, `init.templateDir`, `merge.*` or signing config can also run hooks or prompt inside the temp repository. `commit.gpgsign` is disabled locally, but other global settings are not.
- **Timeout.** Each filter test spawns about 11 git processes plus bash, about 470 ms uncontended here, against vitest's default 5 s per test. The full suite runs about 36 files in parallel. The 01-03 summary records one unexplained local `pnpm test` failure that was never reproduced; a timeout under load in these tests is a plausible candidate.

**Fix:** run git with a clean, isolated environment and give the tests an explicit timeout.

```ts
const gitEnv = {
  PATH: process.env.PATH,
  HOME: dir,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
};
const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: dir, env: gitEnv, stdio: 'pipe' });
```

Use the same `gitEnv` for `git branch --show-current`. Pass `-b main` to `git init` instead of reading the default branch. Add a `30_000` timeout to the `describe` (or per test).

## Info

### IN-01: `.prettierignore` names an internal tool in a public file

**File:** `.prettierignore:5-6`
**Issue:** The comment "GSD's local run state (ignored by git)" is unrelated to CI and names internal planning tooling. `CLAUDE.md` says "Public files stay public: don't add ... internal notes". The workaround also exists only because the tool's `.gitignore` is nested and prettier does not read it.
**Fix:** Drop the line from the public repository and exclude `.gsd/` in the developer's own setup (e.g. `.git/info/exclude`, or a local `.prettierignore` that is not shipped). If it stays, make the comment neutral: "Local tool state".

### IN-02: No pnpm store caching in the workflows

**File:** `.github/workflows/ci.yml:35-40, 61-66, 81-87, 124-133`
**Issue:** `actions/setup-node` is used without `cache: pnpm`, so every job downloads the full store, including the heavy `fixtures` job. This is a speed issue only and deliberately out of scope for correctness. The `actions/setup-node` `cache: pnpm` option needs pnpm on PATH first, which is why the order matters.
**Fix:** If wanted later, move `pnpm/action-setup` before `setup-node` and add `cache: pnpm` (and `cache-dependency-path: website/pnpm-lock.yaml` for the website job). Adjust the ordering assertion in `ci.test.ts:100-115` at the same time.

### IN-03: `website/README.md` now says Node 26 is required, but the package allows Node 22

**File:** `website/README.md:9`; `website/package.json:7-9` (`"engines": {"node": ">=22"}`)
**Issue:** The doc change narrowed "Node 22 or later (the repository pins 26)" to "You need Node 26". The site's own `engines` still says `>=22`, and `pages.yml` is the only other consumer. The two now disagree on what is required.
**Fix:** Either restore the original wording ("Node 22 or later; `.node-version` pins 26") or raise `engines` to match.

### IN-04: Two small test brittleness points

**File:** `packages/cli/test/ci.test.ts:47, 49, 186`
**Issue:**
- `expect(Object.keys(ci.on)).toEqual(['pull_request', 'push'])` fails on harmless key reordering.
- `/secrets\.|vars\./` also matches ordinary prose such as "env vars." in a comment, so a comment can fail the test.
- The `filter` helper shells out to `bash`. On a Windows dev machine, `bash` can resolve to the WSL launcher, whose paths differ. The project does build for Windows, though CI is Linux only.

**Fix:** Compare `Object.keys(ci.on).sort()`. Anchor the secrets check on the expression form, `/\$\{\{\s*(secrets|vars)\./`. Skip the filter tests when `bash` is not a POSIX shell (`it.skipIf(process.platform === 'win32')`).

---

_Reviewed: 2026-12-11_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
