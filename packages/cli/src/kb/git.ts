/** What change detection asks git. No git, or a failing command: null. */
import { execFileSync } from 'node:child_process';

/** Runs git in `cwd` and returns its stdout as it is; null when git fails or isn't there. */
export function git(cwd: string, args: readonly string[]): string | null {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 256 * 1024 * 1024,
    });
  } catch {
    return null;
  }
}

/**
 * Whether git keeps the files under `cwd`: a work tree, and not a folder it ignores (an app copied
 * into another project's ignored folder, where that project's commits say nothing about it).
 */
export const gitKeeps = (cwd: string): boolean =>
  git(cwd, ['rev-parse', '--is-inside-work-tree'])?.trim() === 'true' &&
  git(cwd, ['check-ignore', '-q', '.']) === null;

/** The commit `HEAD` is at; null outside git, in an ignored folder, or before the first commit. */
export const headCommit = (cwd: string): string | null =>
  gitKeeps(cwd)
    ? git(cwd, ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}'])?.trim() || null
    : null;

/**
 * A commit git still has, as its full hash; null when it can't be trusted as a base (not a git
 * work tree or an ignored folder in one, an unknown or rewritten commit, a shallow clone without it).
 */
export function trustedCommit(cwd: string, ref: string): string | null {
  if (!gitKeeps(cwd)) return null;
  if (git(cwd, ['cat-file', '-e', `${ref}^{commit}`]) === null) return null;
  return git(cwd, ['rev-parse', `${ref}^{commit}`])?.trim() || null;
}

/** Files under `cwd` that differ from what is committed (outside `.helpwright/`), relative to `cwd`. */
export function uncommitted(cwd: string): string[] {
  const out = git(cwd, ['status', '--porcelain', '-z', '--untracked-files=all', '--', '.']);
  if (out === null) return [];
  const files: string[] = [];
  const parts = out.split('\0');
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i] ?? '';
    if (entry.length < 4) continue;
    // A rename's old path follows it.
    if (entry[0] === 'R' || entry[0] === 'C') i++;
    files.push(entry.slice(3));
  }
  // Porcelain paths are relative to the repository's top; make them relative to cwd.
  const prefix = git(cwd, ['rev-parse', '--show-prefix'])?.trim() ?? '';
  return files
    .filter((f) => f.startsWith(prefix))
    .map((f) => f.slice(prefix.length))
    .filter((f) => !f.startsWith('.helpwright/'))
    .sort();
}

/** What changed since `base` under `cwd`, committed or not, untracked included; paths relative to cwd. */
export function changedSince(
  cwd: string,
  base: string,
): { file: string; status: 'added' | 'deleted' | 'modified' }[] | null {
  const diff = git(cwd, [
    'diff',
    '--name-status',
    '--no-renames',
    '-z',
    '--relative',
    base,
    '--',
    '.',
  ]);
  const untracked = git(cwd, ['ls-files', '--others', '--exclude-standard', '-z', '--', '.']);
  if (diff === null || untracked === null) return null;
  const out = new Map<string, 'added' | 'deleted' | 'modified'>();
  const parts = diff.split('\0');
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const status = parts[i] ?? '';
    const file = parts[i + 1] ?? '';
    out.set(file, status === 'A' ? 'added' : status === 'D' ? 'deleted' : 'modified');
  }
  for (const file of untracked.split('\0')) if (file) out.set(file, 'added');
  return [...out]
    .map(([file, status]) => ({ file, status }))
    .sort((a, b) => (a.file < b.file ? -1 : 1));
}

/** The commits after `from` up to `HEAD` that change `file` (relative to cwd), oldest first. */
export function commitsChanging(cwd: string, from: string, file: string): string[] {
  const out = git(cwd, ['log', '--reverse', '--format=%H', `${from}..HEAD`, '--', file]);
  return out?.split('\n').filter(Boolean) ?? [];
}

/** A file as it was at `commit`, relative to `cwd`; null when it wasn't there. */
export const showAt = (cwd: string, commit: string, file: string): string | null =>
  git(cwd, ['show', `${commit}:./${file}`]);

/** The files under a folder (relative to cwd) at `commit`, relative to that folder. */
export function filesAt(cwd: string, commit: string, dir: string): string[] {
  const out = git(cwd, ['ls-tree', '-r', '-z', '--name-only', '--full-name', commit, '--', dir]);
  if (!out) return [];
  const prefix = git(cwd, ['rev-parse', '--show-prefix'])?.trim() ?? '';
  const full = `${prefix}${dir.replace(/\/$/, '')}/`;
  return out
    .split('\0')
    .filter((f) => f.startsWith(full))
    .map((f) => f.slice(full.length))
    .sort();
}

/**
 * How a file's lines moved since `commit`: for each old line, its new line, or null when a hunk
 * changed it. From `git diff -U0`.
 */
export function lineMap(
  cwd: string,
  commit: string,
  file: string,
): ((line: number) => number | null) | null {
  const out = git(cwd, ['diff', '-U0', '--no-renames', '--relative', commit, '--', file]);
  if (out === null) return null;
  const hunks = [...out.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)].map((m) => ({
    oldStart: Number(m[1]),
    oldCount: m[2] === undefined ? 1 : Number(m[2]),
    newStart: Number(m[3]),
    newCount: m[4] === undefined ? 1 : Number(m[4]),
  }));
  return (line) => {
    let shift = 0;
    for (const h of hunks) {
      // A pure insertion (`-n,0`) sits after old line n.
      const oldEnd = h.oldStart + h.oldCount - 1;
      if (h.oldCount > 0 && line >= h.oldStart && line <= oldEnd) return null;
      const before = h.oldCount === 0 ? line > h.oldStart : line > oldEnd;
      if (before) shift += h.newCount - h.oldCount;
    }
    return line + shift;
  };
}
