/**
 * `helpwright validate --fix`: the bookkeeping Helpwright can write itself. A file that says approved
 * but isn't what a person approved becomes a draft again. Each draft's `grounded_in` becomes
 * what its text cites, and a citation repeated right after itself is written once. Nothing else
 * changes: the words, the order of ids already listed, files as a person approved them.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Artifacts } from '@helpwright/core';
import { isMap, isScalar, parseDocument } from 'yaml';
import {
  fileHash,
  isApproved,
  lockText,
  LOCK_FILE,
  type Lock,
  type LockedFaqs,
} from './approval.ts';
import {
  REPEATED_CITATION,
  groundedIds,
  parseMarkdown,
  readFaqs,
  readKb,
  type Document,
} from './documents.ts';
import { lineMap, showAt, trustedCommit } from './git.ts';

/** A YAML list item: quoted only when it could be read as something other than a word. */
const item = (id: string) => (/^\p{L}[\p{L}\p{N}._-]*$/u.test(id) ? id : JSON.stringify(id));

/** The frontmatter with one key's value replaced, everything else as it was. */
function withValue(yaml: string, key: string, value: string): string {
  const map = parseDocument(yaml).contents;
  if (!isMap(map)) return yaml;
  const pair = map.items.find((p) => isScalar(p.key) && p.key.value === key);
  if (!pair?.key.range) return yaml;
  const start = pair.key.range[1];
  let end = pair.value?.range[1] ?? start;
  // A block list's range runs to the next key's line.
  while (end > start && /\s/.test(yaml[end - 1] ?? '')) end--;
  return `${yaml.slice(0, start)}: ${value}${yaml.slice(Math.max(end, start + 1))}`;
}

const FRONTMATTER = /^(\uFEFF?---\r?\n)([\s\S]*?\r?\n)(---(?:\r?\n|$))/;

/** The file's text with another status. */
export const withStatus = (source: string, status: 'draft' | 'approved'): string =>
  source.replace(
    FRONTMATTER,
    (_, open: string, yaml: string, close: string) =>
      open + withValue(yaml, 'status', status) + close,
  );

/** The file's text with its bookkeeping put right. */
export function fixDocument(doc: Document, artifacts: Artifacts, lock: LockedFaqs): string {
  const meta = doc.meta as { status?: unknown; grounded_in?: unknown } | null;
  const reopened = meta?.status === 'approved' && !isApproved(doc, lock);
  const source = reopened ? withStatus(doc.source, 'draft') : doc.source;
  const m = FRONTMATTER.exec(source);
  if (!m || (meta?.status !== 'draft' && !reopened)) return source;
  const [head = '', open = '', yaml = '', close = ''] = m;
  const body = source.slice(head.length).replace(REPEATED_CITATION, '$1');
  const needed = groundedIds(doc, new Set(artifacts.nodes.map((n) => n.id)));
  const before = Array.isArray(meta.grounded_in) ? (meta.grounded_in as string[]) : null;
  // Ids already listed keep their order, so a rerun and a small edit change little.
  const ids = [...new Set([...(before ?? []).filter((id) => needed.has(id)), ...needed])];
  const same = before !== null && JSON.stringify(ids) === JSON.stringify(before);
  const list = `[${ids.map(item).join(', ')}]`;
  return open + (same ? yaml : withValue(yaml, 'grounded_in', list)) + close + body;
}

/**
 * Code citations whose lines only moved since the lock's commit, renumbered ("moved"): for a
 * file not edited since that commit, each cited range that git's diff moves whole, unchanged.
 */
export function renumbered(
  doc: Document,
  projectDir: string,
  appDir: string,
  commit: string,
  maps: Map<string, ReturnType<typeof lineMap>>,
): string {
  const text = doc.source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  // Only a text as it was at the commit (the status line aside) cites the commit's lines.
  const was = showAt(projectDir, commit, doc.path);
  if (was === null || parseMarkdown(doc.path, was).body !== doc.body) return doc.source;
  let body = doc.body;
  for (const c of [...doc.citations].reverse()) {
    if (c.kind !== 'code') continue;
    if (!maps.has(c.file)) maps.set(c.file, lineMap(appDir, commit, c.file));
    const map = maps.get(c.file);
    const line = map?.(c.line) ?? null;
    const end = map?.(c.end) ?? null;
    if (line === null || end === null || line === c.line || end - line !== c.end - c.line) continue;
    let whole = true;
    for (let l = c.line; l <= c.end; l++) if (map?.(l) === null) whole = false;
    if (!whole) continue;
    const raw = `[code:${c.file}:${line}${c.end > c.line ? `-${end}` : ''}]`;
    body = body.slice(0, c.index) + raw + body.slice(c.index + c.raw.length);
  }
  return body === doc.body ? doc.source : text.slice(0, text.length - doc.body.length) + body;
}

/** Fixes the KB and the FAQs on disk: the files that changed, and those that are drafts again. */
export function fixContent(
  projectDir: string,
  artifacts: Artifacts,
  lock: LockedFaqs,
  full?: Lock,
): { fixed: string[]; reopened: string[]; renumbered: string[] } {
  const fixed: string[] = [];
  const reopened: string[] = [];
  const moved: string[] = [];
  const commit = full?.commit ? trustedCommit(projectDir, full.commit) : null;
  const appDir = join(projectDir, artifacts.manifest.app.root);
  const maps = new Map<string, ReturnType<typeof lineMap>>();
  const faqs = { ...lock };
  for (const original of [...readKb(projectDir), ...readFaqs(projectDir)]) {
    let doc = original;
    if (commit) {
      const text = renumbered(doc, projectDir, appDir, commit, maps);
      if (text !== doc.source) {
        // Renumbering isn't an edit of what it says: an approved file stays approved.
        const id = (doc.meta as { id?: unknown } | null)?.id;
        const entry = typeof id === 'string' ? faqs[id] : undefined;
        if (entry && typeof id === 'string' && isApproved(doc, faqs))
          faqs[id] = { ...entry, file: fileHash(text) };
        doc = parseMarkdown(doc.path, text);
        moved.push(doc.path);
      }
    }
    const text = fixDocument(doc, artifacts, faqs);
    if (text === original.source) continue;
    writeFileSync(join(projectDir, doc.path), text);
    fixed.push(doc.path);
    if (
      (original.meta as { status?: unknown } | null)?.status === 'approved' &&
      !isApproved(parseMarkdown(doc.path, text), faqs)
    )
      reopened.push(doc.path);
  }
  if (full && moved.length && JSON.stringify(faqs) !== JSON.stringify(lock))
    writeFileSync(join(projectDir, LOCK_FILE), lockText({ ...full, faqs }));
  return { fixed, reopened, renumbered: moved };
}
