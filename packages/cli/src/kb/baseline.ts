/**
 * The code baseline in `content.lock`: the commit everything was approved at, each approved
 * FAQ's `code_deps`, and their fingerprints. `helpwright diff` compares against it.
 */
import { join } from 'node:path';
import type { Artifacts, LockedFaq } from '@helpwright/core';
import type { WarningItem } from '../output.ts';
import {
  changes,
  citedCode,
  citedFiles,
  codeChanges,
  codeDeps,
  restsOn,
  sharedCode,
  type Lock,
} from './approval.ts';
import { currentContents, keyFile, type Code, type CodeDecl } from './code.ts';
import type { Document } from './documents.ts';
import { headCommit, uncommitted } from './git.ts';
import type { SourceFiles } from './source.ts';

/** The app's code now, for the files asked: declarations by file, fingerprints by symbol. */
export interface CodeNow {
  decls: Map<string, CodeDecl[]>;
  prints: Map<string, string>;
  /** Files that don't parse now, with why. */
  broken: Map<string, string>;
}

export async function codeNow(
  code: Code,
  appDir: string,
  files: Iterable<string>,
): Promise<CodeNow> {
  const decls = new Map<string, CodeDecl[]>();
  const prints = new Map<string, string>();
  const broken = new Map<string, string>();
  for (const f of await code.fingerprint(currentContents(appDir, files))) {
    if ('error' in f) {
      broken.set(f.file, f.error);
      continue;
    }
    decls.set(f.file, f.decls);
    for (const d of f.decls) prints.set(d.symbol, d.fingerprint);
  }
  return { decls, prints, broken };
}

/** The files every locked FAQ's `code_deps` live in. */
export const lockedFiles = (lock: Lock): string[] =>
  [...new Set(Object.values(lock.faqs).flatMap((f) => (f.code_deps ?? []).map(keyFile)))].sort();

/**
 * Per approved FAQ, the code behind it that isn't as approved; shared code (`sharedCode`) apart,
 * since it is one item for all of them.
 */
export function codeChecks(
  lock: Lock,
  now: CodeNow,
  shared: ReadonlySet<string>,
): { faqs: Map<string, string[]>; shared: string[] } {
  const faqs = new Map<string, string[]>();
  const changedShared = new Set<string>();
  for (const [id, f] of Object.entries(lock.faqs)) {
    const changed = codeChanges(f.code_deps, lock.fingerprints, now.prints);
    for (const k of changed) if (shared.has(k)) changedShared.add(k);
    const own = changed.filter((k) => !shared.has(k));
    if (own.length) faqs.set(id, own);
  }
  return { faqs, shared: [...changedShared].sort() };
}

export interface Approved {
  id: string;
  faq: Document;
  /** Its KB section, which it rests on when it cites nothing itself. */
  section: Document | undefined;
  entry: LockedFaq;
}

/**
 * The lock after approving `approved`. The others keep what they were approved with. The commit
 * moves to `HEAD` only when every FAQ that stays approved is still as approved (else `helpwright diff`
 * would lose what changed under them); a fingerprint stays as approved while a FAQ not approved
 * now depends on it.
 */
export async function withBaseline(opts: {
  projectDir: string;
  artifacts: Artifacts;
  source: SourceFiles;
  old: Lock;
  /** The FAQs on disk, by id: a FAQ deleted since leaves the lock. */
  present: ReadonlyMap<string, Document>;
  approved: readonly Approved[];
  code: Code;
  /**
   * `helpwright approve --all`: the person has seen what changed in shared code (`helpwright diff` lists it
   * once), so its new fingerprints become the baseline of every FAQ that rests on it.
   */
  acknowledgeShared?: boolean;
}): Promise<{ lock: Lock; warnings: WarningItem[] }> {
  const { projectDir, artifacts, source, old, approved, code } = opts;
  const shared = opts.acknowledgeShared ? sharedCode(artifacts) : new Set<string>();
  const appDir = join(projectDir, artifacts.manifest.app.root);
  const now = new Set(approved.map((a) => a.id));
  const kept = Object.entries(old.faqs).filter(([id]) => opts.present.has(id) && !now.has(id));
  const warnings: WarningItem[] = [];
  const head = headCommit(projectDir);
  const cited = new Map(
    approved.map((a) => [a.id, citedCode(restsOn(a.faq, a.section), artifacts)]),
  );
  const files = new Set([
    ...[...cited.values()].flatMap(citedFiles),
    ...kept.flatMap(([, f]) => (f.code_deps ?? []).map(keyFile)),
  ]);

  let current: CodeNow;
  try {
    current = await codeNow(code, appDir, files);
  } catch (err) {
    const why = err instanceof Error ? (err.message.split('\n')[0] ?? '') : String(err);
    warnings.push({
      code: 'no_fingerprints',
      message: `The approval has no code baseline: the app's code could not be read (${why}). helpwright diff can still use git, but not tell what was approved from what changed later.`,
      fix: 'Run helpwright scan to see what is wrong, then approve again.',
    });
    const faqs = Object.fromEntries([...kept, ...approved.map((a) => [a.id, a.entry] as const)]);
    const keep = new Set(kept.flatMap(([, f]) => f.code_deps ?? []));
    return {
      lock: {
        faqs,
        commit: old.commit ?? head,
        fingerprints: Object.fromEntries(
          Object.entries(old.fingerprints).filter(([k]) => keep.has(k)),
        ),
      },
      warnings,
    };
  }
  for (const [file, why] of current.broken)
    warnings.push({
      code: 'code_unparsed',
      message: `${file} doesn't parse (${why}), so the FAQs that rest on it have no code baseline there.`,
      fix: 'Fix the file, run helpwright scan, then approve again.',
    });

  const fingerprints: Record<string, string> = {};
  const unclean: string[] = [];
  for (const [id, f] of kept) {
    for (const k of f.code_deps ?? []) {
      const fp = shared.has(k)
        ? (current.prints.get(k) ?? old.fingerprints[k])
        : old.fingerprints[k];
      if (fp !== undefined) fingerprints[k] = fp;
    }
    const faqChanged =
      changes(f, artifacts, source, opts.present.get(id)).length > 0 ||
      codeChanges(f.code_deps, old.fingerprints, current.prints).some((k) => !shared.has(k));
    if (faqChanged) unclean.push(id);
  }
  const faqs: Record<string, LockedFaq> = Object.fromEntries(kept);
  for (const a of approved) {
    const deps = codeDeps(cited.get(a.id) ?? { symbols: new Set(), lines: [] }, current.decls);
    faqs[a.id] = { ...a.entry, code_deps: deps };
    for (const k of deps) {
      const fp = current.prints.get(k);
      if (fingerprints[k] === undefined && fp !== undefined) fingerprints[k] = fp;
    }
  }
  const commit = unclean.length ? (old.commit ?? head) : head;
  if (unclean.length && old.commit && old.commit !== head)
    warnings.push({
      code: 'baseline_kept',
      message: `${unclean.length} approved FAQs rest on facts or code that changed since they were approved (${unclean.sort().join(', ')}), so the baseline stays at ${old.commit.slice(0, 12)} and helpwright diff still lists what changed.`,
      fix: 'Update them (helpwright diff), then approve them too.',
    });
  const dirty = uncommitted(appDir);
  if (dirty.length)
    warnings.push({
      code: 'uncommitted_code',
      message: `${dirty.length} files of the app aren't committed (${dirty.slice(0, 5).join(', ')}${dirty.length > 5 ? ', …' : ''}). helpwright diff compares with the last commit, so their changes will show up as changes.`,
      fix: 'Commit the app, then approve, so the baseline is a commit.',
    });
  return { lock: { faqs, commit, fingerprints }, warnings };
}
