/**
 * The KB sections (`.helpwright/kb/`) and FAQs (`.helpwright/content/faq/`) on disk: Markdown files with YAML
 * frontmatter, read as they are so the validator can say what's wrong with each one.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { parseCitations, unescapeMarkdown, type Citation } from '@helpwright/core';
import { parseDocument } from 'yaml';
import { HELPWRIGHT_DIR } from '../config.ts';

export const KB_DIR = `${HELPWRIGHT_DIR}/kb`;
export const FAQ_DIR = `${HELPWRIGHT_DIR}/content/faq`;
export const REPORT_FILE = `${KB_DIR}/_report.md`;

export interface Document {
  /** Relative to the project, POSIX. */
  path: string;
  /** The whole file, as written. */
  source: string;
  /** The frontmatter as parsed, or null with the reason it couldn't be. */
  meta: unknown;
  /** Its top-level keys, as written. */
  keys: string[];
  problem: string | null;
  body: string;
  /** The file's line at which the body starts (1-based). */
  bodyLine: number;
  citations: Citation[];
  malformed: { index: number; raw: string }[];
}

export function parseMarkdown(path: string, source: string): Document {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const m = /^---\n([\s\S]*?\n)?---(?:\n|$)/.exec(text);
  const body = m ? text.slice(m[0].length) : text;
  let meta: unknown = null;
  let keys: string[] = [];
  let problem: string | null = null;
  if (!m) problem = 'has no frontmatter (a block between two --- lines at the top)';
  else {
    const yaml = parseDocument(m[1] ?? '');
    const error = yaml.errors[0];
    if (error) {
      const line = (error.linePos?.[0].line ?? 0) + 1;
      const why = error.message.replace(/ at line \d+[\s\S]*$/, '');
      problem = `its frontmatter is not valid YAML at line ${line}: ${why}`;
    } else {
      meta = yaml.toJS() as unknown;
      if (meta === null || typeof meta !== 'object' || Array.isArray(meta)) {
        meta = null;
        problem = 'its frontmatter is not a list of keys';
      } else keys = Object.keys(meta);
    }
  }
  const bodyLine = m ? m[0].split('\n').length : 1;
  return { path, source, meta, keys, problem, body, bodyLine, ...parseCitations(body) };
}

/** Every `.md` file under a folder, by path. */
function markdownFiles(projectDir: string, dir: string): string[] {
  const full = join(projectDir, dir);
  if (!existsSync(full)) return [];
  return readdirSync(full, { withFileTypes: true })
    .flatMap((e) => {
      const path = `${dir}/${e.name}`;
      if (e.isDirectory()) return markdownFiles(projectDir, path);
      return e.name.endsWith('.md') ? [path] : [];
    })
    .sort();
}

const load = (projectDir: string, path: string) =>
  parseMarkdown(path, readFileSync(join(projectDir, path), 'utf8'));

/** The sections; the run report (`_report.md`) isn't part of the manual. */
export function readKb(projectDir: string): Document[] {
  return markdownFiles(projectDir, KB_DIR)
    .filter((p) => p !== REPORT_FILE)
    .map((p) => load(projectDir, p));
}

export function readFaqs(projectDir: string): Document[] {
  return markdownFiles(projectDir, FAQ_DIR).map((p) => load(projectDir, p));
}

/** The id a FAQ's file name gives it. */
export const faqIdOf = (path: string) =>
  `faq.${path.slice(FAQ_DIR.length + 1).replace(/\.md$/, '')}`;

/** What the run report says under one of its headings. */
function reported(projectDir: string, heading: string): string {
  const file = join(projectDir, REPORT_FILE);
  if (!existsSync(file)) return '';
  const text = readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
  const part = new RegExp(`^## ${heading}[ \\t]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm');
  return part.exec(text)?.[1] ?? '';
}

/** The ids the run report lists as left out of the manual. */
export const leftOut = (projectDir: string): Set<string> =>
  new Set(
    [
      ...reported(projectDir, 'Left out of the manual').matchAll(/[a-z_]+(?:\.[\p{L}\p{N}_-]+)+/gu),
    ].map((m) => m[0]),
  );

/** A question as compared: its case, spaces, quote marks and end don't matter. */
export const sameQuestion = (text: string): string =>
  text
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[\s?？؟.]+$/, '')
    .trim()
    .toLowerCase();

/** The bullets of the run report's list of sections that get no FAQ, as compared. */
export const skippedQuestions = (projectDir: string): string[] =>
  [...reported(projectDir, 'FAQs you skipped').matchAll(/^[ \t]*[-*][ \t]+(.+)$/gm)].map((m) =>
    sameQuestion(unescapeMarkdown(m[1] ?? '')),
  );

/** A citation written again right after itself. */
export const REPEATED_CITATION = /(\[(?:ref|code):[^\]\n]+\])(?:[ \t]+\1)+/g;

/**
 * What a document's `grounded_in` holds: every fact its body cites, in order, and a screen
 * section's own screen (`kb.screen.home` → `screen.home`) when the artifacts have it.
 */
export function groundedIds(doc: Document, known: ReadonlySet<string>): Set<string> {
  const ids = new Set(doc.citations.flatMap((c) => (c.kind === 'ref' ? [c.id] : [])));
  const id = (doc.meta as { id?: unknown } | null)?.id;
  if (typeof id === 'string' && id.startsWith('kb.screen.')) {
    const own = id.slice('kb.'.length).normalize('NFC');
    if (known.has(own)) ids.add(own);
  }
  return ids;
}

/** A Markdown link. */
export const LINK = /\[[^\]\n]*\]\(([^)\s]+)\)/g;

/** The project file a link in a document points at; null when it isn't one (a URL, a heading). */
export function linkedFile(docPath: string, target: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) return null;
  const file = target.replace(/#.*$/, '');
  const dir = posix.dirname(docPath);
  try {
    return posix.join(dir, decodeURIComponent(file));
  } catch {
    return posix.join(dir, file);
  }
}

/** The line of the file an offset of the body is on. */
export const lineAt = (doc: Document, index: number) =>
  doc.bodyLine + doc.body.slice(0, index).split('\n').length - 1;
