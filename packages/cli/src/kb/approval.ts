/**
 * What a person approved: `.helpwright/content.lock` holds, per approved FAQ, the hash of its file
 * and of every fact and code line it cites itself. A FAQ is approved only as long as all of them
 * are the same. (Its section's other facts don't count: `helpwright diff` asks to read a FAQ whose
 * section changed.)
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ContentLock,
  type ArtifactNode,
  SCHEMA_VERSION,
  TOOL_NAME,
  type Artifacts,
  type LockedCode,
  type LockedFact,
  type LockedFaq,
} from '@helpwright/core';
import { hash8 } from '../artifacts/hash.ts';
import { HELPWRIGHT_DIR } from '../config.ts';
import { HelpwrightError, newerFormat } from '../output.ts';
import { groundedIds, type Document } from './documents.ts';
import { enclosing, type CodeDecl } from './code.ts';
import { linesHash, sameCode, type SourceFiles } from './source.ts';
import { NEAR_LINES } from './texts.ts';

export const LOCK_FILE = `${HELPWRIGHT_DIR}/content.lock`;

export type LockedFaqs = Record<string, LockedFaq>;

/** Everything `content.lock` holds: the approved FAQs and the code baseline. */
export interface Lock {
  faqs: LockedFaqs;
  /** The commit everything was approved at; undefined: written before code baselines; null: no git. */
  commit?: string | null | undefined;
  /** The docs version (`docsVersion`); undefined: written before docs versions. */
  appVersion?: string | null | undefined;
  docsRevision?: number | undefined;
  fingerprints: Record<string, string>;
}

/** A parsed `content.lock` as Helpwright uses it. */
export const toLock = (data: ContentLock): Lock => ({
  faqs: data.faqs,
  ...('commit' in data ? { commit: data.commit ?? null } : {}),
  ...(data.docs_revision !== undefined
    ? { appVersion: data.app_version ?? null, docsRevision: data.docs_revision }
    : {}),
  fingerprints: data.fingerprints ?? {},
});

/** The approved FAQs by id; none when nothing was approved yet. */
export function readLock(projectDir: string): LockedFaqs {
  return readFullLock(projectDir).faqs;
}

/** The whole lock; empty when nothing was approved yet. */
export function readFullLock(projectDir: string): Lock {
  const file = join(projectDir, LOCK_FILE);
  if (!existsSync(file)) return { faqs: {}, fingerprints: {} };
  let why: string;
  try {
    const data: unknown = JSON.parse(readFileSync(file, 'utf8'));
    newerFormat(LOCK_FILE, data);
    const r = ContentLock.safeParse(data);
    if (r.success) return toLock(r.data);
    const issue = r.error.issues[0];
    why = `${issue?.path.join('.') ?? ''}: ${issue?.message ?? 'not valid'}`;
  } catch (err) {
    if (err instanceof HelpwrightError) throw err;
    why = err instanceof Error ? (err.message.split('\n')[0] ?? '') : String(err);
  }
  throw new HelpwrightError(
    'lock_unreadable',
    `${LOCK_FILE} can't be read (${why}). Only ${TOOL_NAME} approve writes it.`,
    `Restore it from git: git checkout -- ${LOCK_FILE}. Without a good copy, delete it and approve the FAQs again.`,
  );
}

/** The lock's text: sorted, one line per fact and code line, so a git diff says what changed. */
export function lockText(full: Lock): string {
  const { faqs } = full;
  const list = (items: readonly unknown[]) =>
    items.length
      ? `[\n${items.map((x) => `        ${JSON.stringify(x)}`).join(',\n')}\n      ]`
      : '[]';
  const entries = Object.entries(faqs)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(
      ([id, f]) =>
        `    ${JSON.stringify(id)}: {\n      "file": ${JSON.stringify(f.file)},\n      "facts": ${list(f.facts)},\n      "code": ${list(f.code)}${f.code_deps ? `,\n      "code_deps": ${list(f.code_deps)}` : ''}\n    }`,
    );
  const body = entries.length ? `{\n${entries.join(',\n')}\n  }` : '{}';
  const prints = Object.entries(full.fingerprints).sort(([a], [b]) => (a < b ? -1 : 1));
  const commit = full.commit === undefined ? '' : `\n  "commit": ${JSON.stringify(full.commit)},`;
  const version =
    full.docsRevision === undefined
      ? ''
      : `\n  "app_version": ${JSON.stringify(full.appVersion ?? null)},\n  "docs_revision": ${full.docsRevision},`;
  const fingerprints = prints.length
    ? `,\n  "fingerprints": {\n${prints.map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n  }`
    : full.commit === undefined
      ? ''
      : ',\n  "fingerprints": {}';
  return `{\n  "schema_version": ${SCHEMA_VERSION},${commit}${version}\n  "faqs": ${body}${fingerprints}\n}\n`;
}

// ── The docs version ─────────────────────────────────────────────────────────────────────────

/** The app version docs are for: the manifest's version without the build number (`2.4.0+12` → `2.4.0`). */
export const versionName = (version: string | null | undefined): string | null =>
  version ? (version.split('+')[0] ?? null) || null : null;

/** The docs version in words: `2.4.0 r3`, `r3` for an app with no version, null before any. */
export const docsVersion = (lock: Lock): string | null =>
  lock.docsRevision === undefined
    ? null
    : `${lock.appVersion ? `${lock.appVersion} ` : ''}r${lock.docsRevision}`;

/**
 * The docs version after an approval: the revision goes up when what is approved changed, and
 * starts again at 1 with another app version (or a lock that had none).
 */
export function nextVersion(
  old: Lock,
  appVersion: string | null,
  changed: boolean,
): { appVersion: string | null; docsRevision: number } {
  if (old.docsRevision === undefined || (old.appVersion ?? null) !== appVersion)
    return { appVersion, docsRevision: 1 };
  return { appVersion, docsRevision: old.docsRevision + (changed ? 1 : 0) };
}

/** A file's hash, the same whatever its line ends are (git may change them). */
export const fileHash = (source: string) =>
  hash8(source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));

/** The hashes of everything a `[ref:…]` can cite: every node, and the derived flows. */
export function factHashes(artifacts: Artifacts): Map<string, Omit<LockedFact, 'ref'>> {
  const none = hash8(null);
  return new Map([
    ...artifacts.nodes.map((n) => [n.id, n.hash] as const),
    ...artifacts.derived.flows.map(
      ({ id, ...flow }) => [id, { meaning: hash8(flow), text: none }] as const,
    ),
  ]);
}

/**
 * What a FAQ rests on: what it cites itself, not its section's other facts (a FAQ about
 * downloading a map doesn't change when the Copy button on the same screen goes; `helpwright diff`
 * still asks to read a FAQ whose section changed). A FAQ that cites nothing rests on its section.
 */
export const restsOn = (faq: Document, section: Document | undefined): Document[] =>
  faq.citations.length || !section ? [faq] : [faq, section];

/** What an approved FAQ rests on (`restsOn`): the hashes of its facts and code lines. */
export function lockEntry(
  faq: Document,
  section: Document | undefined,
  artifacts: Artifacts,
  files: SourceFiles,
): LockedFaq {
  const hashes = factHashes(artifacts);
  const known = new Set(hashes.keys());
  const docs = restsOn(faq, section);
  const facts = [...new Set(docs.flatMap((d) => [...groundedIds(d, known)]))]
    .sort()
    .flatMap((ref) => {
      const hash = hashes.get(ref);
      return hash ? [{ ref, meaning: hash.meaning, text: hash.text }] : [];
    });
  const code = new Map<string, LockedCode>();
  for (const c of docs.flatMap((d) => d.citations)) {
    if (c.kind !== 'code') continue;
    // With the lines around them, where the words may be (`findInCode`).
    const lines = files.get(c.file)?.lines ?? [];
    const line = Math.max(1, c.line - NEAR_LINES);
    const end = Math.max(line, Math.min(lines.length, c.end + NEAR_LINES));
    code.set(`${c.file}:${line}-${end}`, {
      file: c.file,
      line,
      end,
      hash: linesHash(lines, line, end),
    });
  }
  const byPlace = (a: LockedCode, b: LockedCode) =>
    a.file === b.file ? a.line - b.line || a.end - b.end : a.file < b.file ? -1 : 1;
  return { file: fileHash(faq.source), facts, code: [...code.values()].sort(byPlace) };
}

/**
 * What is no longer as it was approved, in words. With the FAQ, only what it cites itself counts
 * (locks written before 2026-11-26 held its section's facts and code too); a FAQ that cites
 * nothing rests on all of it.
 */
export function changes(
  entry: LockedFaq,
  artifacts: Artifacts,
  files: SourceFiles,
  faq?: Document,
): string[] {
  const hashes = factHashes(artifacts);
  const own = faq?.citations.length
    ? groundedIds(faq, new Set([...hashes.keys(), ...entry.facts.map((f) => f.ref)]))
    : null;
  const cited = faq?.citations.flatMap((c) => (c.kind === 'code' ? [c] : [])) ?? [];
  const facts = entry.facts.filter((f) => !own || own.has(f.ref));
  const windows = entry.code.filter(
    (w) => !own || cited.some((c) => c.file === w.file && c.line >= w.line && c.end <= w.end),
  );
  const factReasons = facts.flatMap(({ ref, meaning, text }) => {
    const now = hashes.get(ref);
    if (!now) return [`${ref} is gone`];
    if (now.meaning !== meaning) return [`${ref} changed`];
    return now.text === text ? [] : [`the text of ${ref} changed`];
  });
  const code = windows.flatMap((c) => {
    const file = files.get(c.file);
    if (!file) return [`${c.file} is gone`];
    return sameCode(file.lines, c) ? [] : [`the code at ${c.file}:${c.line}-${c.end} changed`];
  });
  return [...new Set([...factReasons, ...code])];
}

/**
 * - `approved`: as a person approved it, and so is everything it rests on.
 * - `changed`: as approved, but a fact or code line it rests on is not.
 * - `edited`: says approved, but no person approved this text.
 * - `check`: as approved, facts and code lines too, but code behind it changed: someone
 *   reads the change and approves it again. Set from the code's fingerprints, not here.
 */
export type FaqState = 'draft' | 'approved' | 'edited' | 'changed' | 'check';

const statusOf = (doc: Document) => (doc.meta as { status?: unknown } | null)?.status;
const idOf = (doc: Document) => (doc.meta as { id?: unknown } | null)?.id;

/** Whether a person approved exactly this text. */
export function isApproved(doc: Document, lock: LockedFaqs): boolean {
  const id = idOf(doc);
  if (statusOf(doc) !== 'approved' || typeof id !== 'string') return false;
  return lock[id]?.file === fileHash(doc.source);
}

export function faqState(
  doc: Document,
  lock: LockedFaqs,
  artifacts: Artifacts,
  files: SourceFiles,
): { state: FaqState; reasons: string[] } {
  if (statusOf(doc) !== 'approved') return { state: 'draft', reasons: [] };
  const id = idOf(doc);
  const entry = typeof id === 'string' ? lock[id] : undefined;
  if (!entry || !isApproved(doc, lock)) return { state: 'edited', reasons: [] };
  const reasons = changes(entry, artifacts, files, doc);
  return { state: reasons.length ? 'changed' : 'approved', reasons };
}

// ── The code baseline ──────────────────────────────────────────────────────────────────

/**
 * Where the facts and code lines a FAQ cites live, as code symbols: every cited
 * action's `reaches`, every cited fact's source declaration (`file#symbol`), and the files of
 * their code lines (whose declarations come from the fingerprints).
 */
export function citedCode(
  docs: readonly Document[],
  artifacts: Artifacts,
): { symbols: Set<string>; lines: { file: string; line: number; end: number }[] } {
  const byId = new Map<string, ArtifactNode>(artifacts.nodes.map((n) => [n.id, n]));
  const known = new Set(factHashes(artifacts).keys());
  const symbols = new Set<string>();
  for (const id of new Set(docs.flatMap((d) => [...groundedIds(d, known)]))) {
    const node = byId.get(id);
    if (!node) continue;
    for (const key of nodeCode(node)) symbols.add(key);
  }
  const lines = docs.flatMap((d) =>
    d.citations.flatMap((c) =>
      c.kind === 'code' ? [{ file: c.file, line: c.line, end: c.end }] : [],
    ),
  );
  return { symbols, lines };
}

/** The code symbols a fact rests on: its source declaration and, for an action, what it reaches. */
export function nodeCode(node: ArtifactNode): string[] {
  const out: string[] = [];
  if (node.source.symbol) out.push(`${node.source.file}#${node.source.symbol}`);
  if (node.kind === 'action') for (const r of node.reaches ?? []) out.push(`${r.file}#${r.symbol}`);
  return out;
}

/** The files whose declarations a FAQ's `code_deps` need. */
export function citedFiles(cited: ReturnType<typeof citedCode>): string[] {
  return [
    ...new Set([
      ...[...cited.symbols].map((k) => k.slice(0, k.lastIndexOf('#'))),
      ...cited.lines.map((l) => l.file),
    ]),
  ].sort();
}

/**
 * A FAQ's `code_deps`: the cited symbols the code still declares, plus the innermost declaration
 * around each cited code line (several lines: each one's). Sorted.
 */
export function codeDeps(
  cited: ReturnType<typeof citedCode>,
  decls: ReadonlyMap<string, readonly CodeDecl[]>,
): string[] {
  const declared = new Set([...decls.values()].flatMap((ds) => ds.map((d) => d.symbol)));
  const deps = new Set([...cited.symbols].filter((k) => declared.has(k)));
  for (const { file, line, end } of cited.lines)
    for (let l = line; l <= end; l++) {
      const d = enclosing(decls.get(file) ?? [], l);
      if (d) deps.add(d.symbol);
    }
  return [...deps].sort();
}

/** The code symbols of `deps` whose fingerprint now isn't the approved one (or is gone). */
export function codeChanges(
  deps: readonly string[] | undefined,
  approved: Readonly<Record<string, string>>,
  now: ReadonlyMap<string, string>,
): string[] {
  return (deps ?? []).filter((k) => approved[k] !== undefined && approved[k] !== now.get(k));
}

/** More actions than this reach one declaration: it is shared code, one item, not one per FAQ. */
export const SHARED_ACTIONS = 10;

/** The declarations more than {@link SHARED_ACTIONS} actions reach (a toast helper). */
export function sharedCode(artifacts: Artifacts): Set<string> {
  const count = new Map<string, number>();
  for (const n of artifacts.nodes)
    if (n.kind === 'action')
      for (const r of n.reaches ?? []) {
        const k = `${r.file}#${r.symbol}`;
        count.set(k, (count.get(k) ?? 0) + 1);
      }
  return new Set([...count].filter(([, n]) => n > SHARED_ACTIONS).map(([k]) => k));
}
