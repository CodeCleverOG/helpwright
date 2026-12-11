/**
 * `helpwright diff` (§ Git-first change detection): what a code change made stale in the
 * KB and the FAQs. Git says which files changed since the approved commit, fingerprints say which
 * declarations really changed, callers lead to the facts and screens, the facts are compared by
 * their two hashes, and every KB section and FAQ lands in one list or none.
 */
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, matchesGlob } from 'node:path';
import type { ArtifactNode, Artifacts, DiffReport } from '@helpwright/core';
import { readArtifacts } from '../artifacts/files.ts';
import { HELPWRIGHT_DIR } from '../config.ts';
import { LOCK_FILE, SHARED_ACTIONS, changes, factHashes, nodeCode, type Lock } from './approval.ts';
import { codeNow } from './baseline.ts';
import { enclosing, keyFile, keyName, type Code, type CodeDecl, type FileCode } from './code.ts';
import { faqIdOf, groundedIds, parseMarkdown, type Document } from './documents.ts';
import { changedSince, commitsChanging, filesAt, lineMap, showAt, trustedCommit } from './git.ts';
import type { SourceFiles } from './source.ts';

/** Files code generators write: they change with their sources and say nothing of their own. */
const GENERATED = /\.(?:g|freezed|gr|mocks|config|gen)\.dart$/;

/** The fact kinds that are something to document when new. */
const DOCUMENTED = new Set(['screen', 'action', 'field', 'message', 'permission', 'nav_section']);

export interface DiffInput {
  projectDir: string;
  /** The artifacts folder, relative to the project. */
  artifactsDir: string;
  artifacts: Artifacts;
  kb: readonly Document[];
  faqs: readonly Document[];
  lock: Lock;
  leftOut: ReadonlySet<string>;
  source: SourceFiles;
  /** `--base`, when given. */
  base?: string | undefined;
  /** `exclude.paths` from helpwright.yaml (relative to the app root). */
  exclude: readonly string[];
  code: Code;
}

type Change = 'added' | 'removed' | 'changed';
interface SymbolChange {
  symbol: string;
  change: Change;
  /** Where it is now (or was, when removed). */
  line: number;
  end: number;
}

/** What one changed declaration leads to. */
interface Link {
  facts: Set<string>;
  screens: Set<string>;
  /** Through actions that reach it (`facts`), or only to screens. */
  level: 'facts' | 'screens' | 'shared' | 'none';
  actions: number;
}

/** Compares two versions of the files, declaration by declaration. */
export function compareCode(
  before: readonly FileCode[],
  after: readonly FileCode[],
  approved: Readonly<Record<string, string>>,
): { changes: SymbolChange[]; broken: { file: string; why: string }[] } {
  const broken: { file: string; why: string }[] = [];
  const index = (files: readonly FileCode[]) => {
    const m = new Map<string, CodeDecl>();
    for (const f of files) {
      if ('error' in f) {
        broken.push({ file: f.file, why: f.error });
        continue;
      }
      for (const d of f.decls) m.set(d.symbol, d);
    }
    return m;
  };
  const old = index(before);
  const now = index(after);
  const out: SymbolChange[] = [];
  for (const [k, d] of now) {
    const was = old.get(k);
    if (was?.fingerprint === d.fingerprint) continue;
    if (approved[k] === d.fingerprint) continue; // already approved as it is
    out.push({ symbol: k, change: was ? 'changed' : 'added', line: d.line, end: d.end });
  }
  for (const [k, d] of old)
    if (!now.has(k)) out.push({ symbol: k, change: 'removed', line: d.line, end: d.end });
  // Moved to another file, token for token: not a change.
  const added = out.filter((c) => c.change === 'added');
  const moved = new Set<SymbolChange>();
  for (const r of out.filter((c) => c.change === 'removed')) {
    const fp = old.get(r.symbol)?.fingerprint;
    const twin = added.find(
      (a) =>
        !moved.has(a) &&
        keyName(a.symbol) === keyName(r.symbol) &&
        now.get(a.symbol)?.fingerprint === fp,
    );
    if (twin) moved.add(twin).add(r);
  }
  const brokenFiles = new Set(broken.map((b) => b.file));
  return {
    changes: out
      .filter((c) => !moved.has(c) && !brokenFiles.has(keyFile(c.symbol)))
      .sort((a, b) => (a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0)),
    broken: [...new Map(broken.map((b) => [b.file, b])).values()].sort((a, b) =>
      a.file < b.file ? -1 : 1,
    ),
  };
}

/** Where facts live and who reaches what, in one version of the artifacts. */
class Places {
  readonly screenOf = new Map<string, string>();
  readonly reach = new Map<string, Set<string>>();
  readonly sourced = new Map<string, Set<string>>();
  readonly container = new Map<string, Set<string>>();
  readonly file = new Map<string, Set<string>>();
  readonly nodes = new Map<string, ArtifactNode>();

  constructor(artifacts: Artifacts | null) {
    if (!artifacts) return;
    for (const e of artifacts.edges) if (e.type === 'contains') this.screenOf.set(e.to, e.from);
    const add = (m: Map<string, Set<string>>, k: string, v: string) => {
      const set = m.get(k) ?? new Set<string>();
      set.add(v);
      m.set(k, set);
    };
    for (const n of artifacts.nodes) {
      this.nodes.set(n.id, n);
      const screen = this.screen(n.id);
      if (n.kind === 'action')
        for (const r of n.reaches ?? []) add(this.reach, `${r.file}#${r.symbol}`, n.id);
      const [own] = nodeCode(n);
      if (own) add(this.sourced, own, n.id);
      if (screen && n.source.symbol) {
        const name = n.source.symbol.split('.')[0] ?? '';
        add(this.container, `${n.source.file}#${name}`, screen);
      }
      if (n.kind === 'screen') add(this.file, n.source.file, n.id);
    }
  }

  /** The screen a fact is on (a screen is its own). */
  screen(id: string): string | null {
    let at: string | undefined = id;
    for (let i = 0; at && i < 8; i++) {
      if (at.startsWith('screen.')) return at;
      at = this.screenOf.get(at);
    }
    return null;
  }

  link(symbol: string): Link {
    const actions = [...(this.reach.get(symbol) ?? [])];
    const screensOf = (ids: Iterable<string>) =>
      new Set([...ids].flatMap((id) => this.screen(id) ?? []));
    if (actions.length > SHARED_ACTIONS)
      return {
        facts: new Set(),
        screens: screensOf(actions),
        level: 'shared',
        actions: actions.length,
      };
    if (actions.length)
      return {
        facts: new Set(actions),
        screens: screensOf(actions),
        level: 'facts',
        actions: actions.length,
      };
    const sourced = this.sourced.get(symbol);
    if (sourced?.size)
      return { facts: new Set(sourced), screens: screensOf(sourced), level: 'facts', actions: 0 };
    const name = keyName(symbol).split('.')[0] ?? '';
    const screens =
      this.container.get(`${keyFile(symbol)}#${name}`) ?? this.file.get(keyFile(symbol));
    if (screens?.size)
      return { facts: new Set(), screens: new Set(screens), level: 'screens', actions: 0 };
    return { facts: new Set(), screens: new Set(), level: 'none', actions: 0 };
  }
}

/**
 * The commit that holds what was approved at `commit`: the first later commit whose
 * `content.lock` was approved at `commit`; null when no commit holds it yet. People approve and
 * then commit `.helpwright/`, so the approval commit has no artifacts, or older ones (a rescan
 * approved before it was committed): what was approved is the commit after, or, before that is
 * made, the files here.
 */
export function snapshotOf(projectDir: string, commit: string): string | null {
  for (const c of commitsChanging(projectDir, commit, LOCK_FILE)) {
    const text = showAt(projectDir, c, LOCK_FILE);
    let at: unknown;
    try {
      at = text === null ? null : (JSON.parse(text) as { commit?: unknown }).commit;
    } catch {
      continue;
    }
    if (at === commit) return c;
  }
  return null;
}

/** The artifacts committed at `commit`, or null when there were none (or they can't be read). */
export function artifactsAt(projectDir: string, commit: string, dir: string): Artifacts | null {
  const files = filesAt(projectDir, commit, dir);
  if (!files.includes('manifest.json')) return null;
  const tmp = mkdtempSync(join(tmpdir(), 'helpwright-base-'));
  try {
    for (const f of files) {
      const text = showAt(projectDir, commit, `${dir}/${f}`);
      if (text === null) return null;
      mkdirSync(dirname(join(tmp, f)), { recursive: true });
      writeFileSync(join(tmp, f), text);
    }
    return readArtifacts(tmp);
  } catch {
    return null;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const idOf = (doc: Document) => {
  const id = (doc.meta as { id?: unknown } | null)?.id;
  return typeof id === 'string' ? id : faqIdOf(doc.path);
};
const fromOf = (doc: Document) => {
  const from = (doc.meta as { from?: unknown } | null)?.from;
  return typeof from === 'string' ? from : null;
};
const sorted = <T>(items: Iterable<T>) => [...new Set(items)].sort();

export async function diff(input: DiffInput): Promise<DiffReport> {
  const { projectDir, artifacts, lock, code } = input;
  const appDir = join(projectDir, artifacts.manifest.app.root);
  const ref = input.base ?? lock.commit ?? null;
  const commit = ref ? trustedCommit(projectDir, ref) : null;
  const notes: string[] = [];

  // ── Code: what really changed ──
  let symbolChanges: SymbolChange[] = [];
  // Each changed file's declarations and lines, before and now (git mode).
  const declsBefore = new Map<string, CodeDecl[]>();
  const declsNow = new Map<string, CodeDecl[]>();
  const textBefore = new Map<string, string>();
  const textNow = new Map<string, string>();
  let broken: { file: string; why: string }[];
  const changedFiles = new Map<string, 'added' | 'deleted' | 'modified'>();
  if (commit) {
    const analyzed = new Set(await code.files());
    const listed = changedSince(appDir, commit);
    if (listed === null)
      notes.push(
        `git could not list what changed since ${commit.slice(0, 12)}, so no code change is listed: only facts.`,
      );
    for (const c of listed ?? []) {
      if (!c.file.startsWith('lib/') || !c.file.endsWith('.dart') || GENERATED.test(c.file))
        continue;
      const own =
        analyzed.has(c.file) ||
        (c.status === 'deleted' && !input.exclude.some((g) => matchesGlob(c.file, g)));
      if (own) changedFiles.set(c.file, c.status);
    }
    const files = [...changedFiles.keys()];
    const before = await code.fingerprint(
      files.flatMap((file) => {
        const content = changedFiles.get(file) === 'added' ? null : showAt(appDir, commit, file);
        if (content !== null) textBefore.set(file, content);
        return content === null ? [] : [{ file, content }];
      }),
    );
    const after = await code.fingerprint(
      files.flatMap((file) => {
        if (changedFiles.get(file) === 'deleted') return [];
        try {
          const content = readFileSync(join(appDir, file), 'utf8');
          textNow.set(file, content);
          return [{ file, content }];
        } catch {
          return [];
        }
      }),
    );
    for (const [into, from] of [
      [declsBefore, before],
      [declsNow, after],
    ] as const)
      for (const f of from) if ('decls' in f) into.set(f.file, f.decls);
    ({ changes: symbolChanges, broken } = compareCode(before, after, lock.fingerprints));
  } else {
    // No trusted base: what was approved, against the code now.
    const approved = Object.keys(lock.fingerprints);
    const now = await codeNow(code, appDir, sorted(approved.map(keyFile)));
    broken = [...now.broken].map(([file, why]) => ({ file, why }));
    const brokenFiles = new Set(now.broken.keys());
    for (const k of approved.sort()) {
      if (brokenFiles.has(keyFile(k))) continue;
      const fp = now.prints.get(k);
      if (fp === lock.fingerprints[k]) continue;
      const d = [...now.decls.values()].flat().find((x) => x.symbol === k);
      symbolChanges.push({
        symbol: k,
        change: fp === undefined ? 'removed' : 'changed',
        line: d?.line ?? 1,
        end: d?.end ?? 1,
      });
    }
    notes.push(
      ref
        ? `The base ${ref} is not a commit git has here (history rewritten, a shallow clone, or not a git repository), so this compares with what was approved instead.`
        : `There is no base commit (nothing approved in git yet), so this compares with what was approved instead.`,
      'Without a base it cannot see: new code (only new facts no section cites), changed code that no approved FAQ rests on, or KB sections without FAQs except through their facts.',
    );
  }

  // ── Facts: base artifacts against the current ones ──
  // The artifacts and docs as approved: with --base, at that commit; else where the lock is.
  const snapshot = !commit ? null : input.base ? commit : snapshotOf(projectDir, commit);
  const baseArtifacts = snapshot ? artifactsAt(projectDir, snapshot, input.artifactsDir) : null;
  if (commit && !snapshot)
    notes.push(
      `What was approved is not committed yet, so facts are compared with what content.lock says was approved. Commit ${HELPWRIGHT_DIR}/ to compare everything.`,
    );
  else if (snapshot && !baseArtifacts)
    notes.push(
      `The artifacts at ${snapshot.slice(0, 12)} can't be read (not committed then, or from another Helpwright version), so facts are compared with what was approved.`,
    );
  const nowHashes = factHashes(artifacts);
  const baseHashes = baseArtifacts ? factHashes(baseArtifacts) : null;
  const removedFacts = new Set<string>();
  const meaningFacts = new Set<string>();
  const textFacts = new Set<string>();
  const addedFacts = new Set<string>();
  if (baseHashes) {
    for (const [id, h] of baseHashes) {
      const n = nowHashes.get(id);
      if (!n) removedFacts.add(id);
      else if (n.meaning !== h.meaning) meaningFacts.add(id);
      else if (n.text !== h.text) textFacts.add(id);
    }
    for (const id of nowHashes.keys()) if (!baseHashes.has(id)) addedFacts.add(id);
  }

  // ── Links: changed code → facts and screens ──
  const current = new Places(artifacts);
  const base = new Places(baseArtifacts);
  const linked = symbolChanges.map((c) => ({
    c,
    link: (c.change === 'removed' ? base : current).link(c.symbol),
  }));

  // ── Docs ──
  const known = new Set([...nowHashes.keys(), ...(baseHashes?.keys() ?? [])]);
  const lockedIds = new Set(Object.keys(lock.faqs));
  const changedSymbols = new Map(symbolChanges.map((c) => [c.symbol, c]));
  const docs = [...input.kb, ...input.faqs];
  const stale = new Map<string, { doc: Document; reasons: string[] }>();
  const moved: DiffReport['moved'] = [];
  // Its citations still point at the base's lines only when its text is as it was (the status
  // line that approving changes doesn't count).
  const unchangedSince = (doc: Document) => {
    // Not committed yet: the files here are as approved (approval checks each FAQ's own hash).
    if (commit && !snapshot) return true;
    const was = snapshot === null ? null : showAt(projectDir, snapshot, doc.path);
    return was !== null && parseMarkdown(doc.path, was).body === doc.body;
  };
  const lineMaps = new Map<string, ReturnType<typeof lineMap>>();
  /**
   * Cited lines git sees as changed, inside a declaration whose tokens are the same (reformatted,
   * re-commented): not a change. Their line now when the cited line is found once in that
   * declaration, null when it isn't (rewrapped); undefined when the code really changed.
   */
  const reformatted = (file: string, line: number, end: number): number | null | undefined => {
    const was = enclosing(declsBefore.get(file) ?? [], line);
    if (!was || enclosing(declsBefore.get(file) ?? [], end)?.symbol !== was.symbol)
      return undefined;
    const now = (declsNow.get(file) ?? []).find((d) => d.symbol === was.symbol);
    if (now?.fingerprint !== was.fingerprint) return undefined;
    const cited = textBefore.get(file)?.split('\n')[line - 1]?.trim();
    const lines = textNow.get(file)?.split('\n') ?? [];
    const found: number[] = [];
    for (let l = now.line; l <= now.end; l++)
      if (cited && lines[l - 1]?.trim() === cited) found.push(l);
    return found.length === 1 ? found[0] : null;
  };
  for (const doc of docs) {
    const reasons: string[] = [];
    const grounded = groundedIds(doc, known);
    for (const id of sorted(grounded)) {
      if (removedFacts.has(id)) reasons.push(`${id} was removed`);
      else if (meaningFacts.has(id)) reasons.push(`${id} changed`);
      else if (textFacts.has(id)) reasons.push(`the text of ${id} changed (text only)`);
    }
    if (commit && unchangedSince(doc))
      for (const c of doc.citations) {
        if (c.kind !== 'code' || !changedFiles.has(c.file)) continue;
        if (changedFiles.get(c.file) === 'deleted') {
          reasons.push(`${c.file} is gone`);
          continue;
        }
        if (!lineMaps.has(c.file)) lineMaps.set(c.file, lineMap(appDir, commit, c.file));
        const map = lineMaps.get(c.file);
        if (!map) continue;
        const to = [];
        for (let l = c.line; l <= c.end; l++) to.push(map(l));
        if (to.some((l) => l === null)) {
          const reflowed = reformatted(c.file, c.line, c.end);
          if (reflowed === undefined) reasons.push(`the code at ${c.file}:${c.line} changed`);
          else if (reflowed !== c.line)
            moved.push({ doc: doc.path, file: c.file, line: c.line, to: reflowed });
        } else if (to[0] !== c.line)
          moved.push({ doc: doc.path, file: c.file, line: c.line, to: to[0] as number });
      }
    const entry = lockedIds.has(idOf(doc)) ? lock.faqs[idOf(doc)] : undefined;
    if (entry && !baseArtifacts) reasons.push(...changes(entry, artifacts, input.source, doc));
    if (reasons.length) stale.set(doc.path, { doc, reasons: sorted(reasons) });
  }
  const sectionPath = (from: string) => input.kb.find((d) => idOf(d) === from)?.path;

  const shared = new Set(
    linked.filter(({ link }) => link.level === 'shared').map(({ c }) => c.symbol),
  );
  // Check: only code behind it changed.
  const check = new Map<string, { doc: Document; symbols: Set<string>; reasons: string[] }>();
  // A stale doc keeps the code behind it that changed: its rewrite should read that too.
  const staleCode = new Map<string, Set<string>>();
  for (const doc of docs) {
    const grounded = groundedIds(doc, known);
    const screens = new Set(
      [...grounded].flatMap((id) => current.screen(id) ?? base.screen(id) ?? []),
    );
    const hits = new Set<string>();
    const entry = lock.faqs[idOf(doc)];
    // Shared code is one item of its own, not a reason to check every FAQ that rests on it.
    for (const k of entry?.code_deps ?? [])
      if (changedSymbols.has(k) && !shared.has(k)) hits.add(k);
    // A cited line in a declaration that really changed elsewhere (a section citing a
    // page's build, whose list changed around the line it cites).
    for (const c of doc.citations) {
      if (c.kind !== 'code' || !changedFiles.has(c.file)) continue;
      const d = enclosing(declsBefore.get(c.file) ?? [], c.line);
      if (d && changedSymbols.has(d.symbol) && !shared.has(d.symbol)) hits.add(d.symbol);
    }
    for (const { c, link } of linked) {
      if (link.level === 'shared' || link.level === 'none') continue;
      const byFact = [...link.facts].some((f) => grounded.has(f));
      const byScreen = [...link.screens].some(
        (s) => grounded.has(s) || (link.level === 'screens' && screens.has(s)),
      );
      if (byFact || byScreen) hits.add(c.symbol);
    }
    if (!hits.size) continue;
    if (stale.has(doc.path)) staleCode.set(doc.path, hits);
    else check.set(doc.path, { doc, symbols: hits, reasons: [] });
  }
  // A FAQ whose section is stale or to check is to check: its own facts and code are as they
  // were, but the section it answers from may now say something it should too.
  for (const faq of input.faqs) {
    const from = fromOf(faq);
    const section = from ? sectionPath(from) : undefined;
    if (!section || stale.has(faq.path)) continue;
    const staleSection = stale.has(section);
    const inherited = check.get(section);
    if (!staleSection && !inherited) continue;
    const own = check.get(faq.path);
    check.set(faq.path, {
      doc: faq,
      symbols: new Set([...(own?.symbols ?? []), ...(inherited?.symbols ?? [])]),
      reasons: [
        ...(own?.reasons ?? []),
        staleSection
          ? `its section ${from} is stale: after rewriting it, read whether this answer still holds`
          : `its section ${from} rests on code that changed`,
      ],
    });
  }

  // New, not documented yet.
  const grounding = new Set(docs.flatMap((d) => [...groundedIds(d, known)]));
  const candidates = baseHashes
    ? [...addedFacts]
    : [...nowHashes.keys()].filter((id) => /^(?:screen|permission)\./.test(id));
  const fresh = sorted(candidates).filter((id) => {
    const kind = id.slice(0, id.indexOf('.'));
    return DOCUMENTED.has(kind) && !grounding.has(id) && !input.leftOut.has(id);
  });

  const where = (c: SymbolChange) => ({
    symbol: c.symbol,
    change: c.change,
    lines: [c.line, c.end] as [number, number],
  });
  const read = (symbols: Iterable<string>) =>
    commit
      ? sorted([...symbols].map((k) => `git diff ${commit.slice(0, 12)} -- ${keyFile(k)}`))
      : [];
  const codeOf = (symbols: Iterable<string>) =>
    sorted(symbols).flatMap((k) => {
      const c = changedSymbols.get(k);
      return c ? [where(c)] : [];
    });
  const kindOf = (doc: Document) => (input.faqs.includes(doc) ? ('faq' as const) : ('kb' as const));

  return {
    base: {
      commit,
      from: input.base !== undefined ? 'option' : lock.commit ? 'lock' : null,
      fallback: commit === null,
    },
    notes,
    counts: {
      files: changedFiles.size,
      code: {
        added: symbolChanges.filter((c) => c.change === 'added').length,
        removed: symbolChanges.filter((c) => c.change === 'removed').length,
        changed: symbolChanges.filter((c) => c.change === 'changed').length,
      },
      facts: {
        added: addedFacts.size,
        removed: removedFacts.size,
        meaning: meaningFacts.size,
        text: textFacts.size,
      },
    },
    stale: [...stale.values()]
      .map(({ doc, reasons }) => {
        const symbols = staleCode.get(doc.path) ?? new Set<string>();
        return {
          id: idOf(doc),
          kind: kindOf(doc),
          file: doc.path,
          reasons,
          code: codeOf(symbols),
          read: read(symbols),
        };
      })
      .sort((a, b) => (a.file < b.file ? -1 : 1)),
    check: [...check.values()]
      .map(({ doc, symbols, reasons }) => ({
        id: idOf(doc),
        kind: kindOf(doc),
        file: doc.path,
        reasons,
        code: codeOf(symbols),
        read: read(symbols),
      }))
      .sort((a, b) => (a.file < b.file ? -1 : 1)),
    new: fresh.map((id) => ({ id, screen: current.screen(id) })),
    shared: linked
      .filter(({ link }) => link.level === 'shared')
      .map(({ c, link }) => ({
        ...where(c),
        actions: link.actions,
        screens: sorted(link.screens),
      })),
    unlinked: linked.filter(({ link }) => link.level === 'none').map(({ c }) => where(c)),
    moved: moved.sort((a, b) => (a.doc < b.doc ? -1 : a.doc > b.doc ? 1 : a.line - b.line)),
    not_read: broken,
  };
}

/**
 * Whether there is anything to update. Moved citations alone are not: `helpwright validate --fix`
 * renumbers them, and a formatting-only change must list nothing.
 */
export const anything = (r: DiffReport) =>
  r.stale.length +
    r.check.length +
    r.new.length +
    r.shared.length +
    r.unlinked.length +
    r.not_read.length >
  0;
