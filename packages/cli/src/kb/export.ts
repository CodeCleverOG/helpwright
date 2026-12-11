/** `helpwright export`: the approved FAQs as one JSON file for the app. */
import { execFileSync } from 'node:child_process';
import { FaqExport, SCHEMA_VERSION, type ExportedFaq, type FaqFrontmatter } from '@helpwright/core';
import { ARTIFACTS_DIR } from '../config.ts';
import { LOCK_FILE, faqState, type FaqState, type Lock } from './approval.ts';
import { FAQ_DIR, LINK, faqIdOf, linkedFile } from './documents.ts';
import { placeholders, renderAnswer } from './render.ts';
import type { ValidateInput } from './validate.ts';

export interface Skipped {
  id: string;
  state: FaqState;
  reasons: string[];
}

/** The approved FAQs, by id, and those left out. Null when none is approved as it is now. */
export function exportFaqs(
  input: ValidateInput,
  commit: string | null,
  /** Its docs version; `helpwright export` checks it is the app's first. */
  lock: Pick<Lock, 'appVersion' | 'docsRevision'>,
  /** FAQs whose cited code was only reformatted since approval (`helpwright export` works it out). */
  reformatted: ReadonlySet<string> = new Set(),
): { document: FaqExport | null; skipped: Skipped[] } {
  const { artifacts } = input;
  const skipped: Skipped[] = [];
  const approved = input.faqs.filter((doc) => {
    const { state, reasons } = faqState(doc, input.lock, artifacts, input.source);
    if (state !== 'approved' && !(state === 'changed' && reformatted.has(faqIdOf(doc.path)))) {
      skipped.push({ id: faqIdOf(doc.path), state, reasons });
      return false;
    }
    // Approved before validate refused it: never shipped with a value only the app can fill in.
    const { title, questions } = doc.meta as FaqFrontmatter;
    const holes = placeholders(
      [title, ...questions, renderAnswer(doc, () => null).markdown].join('\n'),
    );
    if (!holes.length) return true;
    skipped.push({
      id: faqIdOf(doc.path),
      state,
      reasons: [`users would read ${holes.join(', ')} as is`],
    });
    return false;
  });
  if (!approved.length) return { document: null, skipped };
  const metaOf = (meta: unknown) => meta as FaqFrontmatter; // checked when it was approved
  const ids = new Map(approved.map((d) => [d.path, metaOf(d.meta).id]));
  const faqId = (path: string) => ids.get(path) ?? null;
  const faqs = approved
    .map((doc): ExportedFaq => {
      const { id, kind, title, questions } = metaOf(doc.meta);
      const { markdown } = renderAnswer(doc, faqId);
      const related = [...doc.body.matchAll(LINK)].flatMap((m) => {
        const path = linkedFile(doc.path, m[1] ?? '');
        const to = path === null ? null : faqId(path);
        return to === null || to === id ? [] : [to];
      });
      return {
        id,
        kind,
        question: title,
        questions,
        answer_markdown: markdown,
        related: [...new Set(related)],
      };
    })
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const { app, default_locale } = artifacts.manifest;
  return {
    document: FaqExport.parse({
      schema_version: SCHEMA_VERSION,
      app: app.name,
      app_version: lock.appVersion ?? null,
      docs_revision: lock.docsRevision,
      locale: default_locale,
      generated_from: commit,
      faqs,
    }),
    skipped,
  };
}

/**
 * The commit that last changed what the FAQs are made from, or null when that isn't committed as it
 * is (or there is no git): then no commit has these FAQs. Not `HEAD`, which changes when the
 * exported file itself is committed.
 */
export function contentCommit(
  projectDir: string,
  paths: readonly string[] = [ARTIFACTS_DIR, FAQ_DIR, LOCK_FILE],
): string | null {
  const git = (...args: string[]) =>
    execFileSync('git', [...args, '--', ...paths], {
      cwd: projectDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  try {
    return git('status', '--porcelain') ? null : git('log', '-1', '--format=%H') || null;
  } catch {
    return null;
  }
}

/** The day a commit was made (`2026-12-01`), or null. */
export function commitDay(projectDir: string, commit: string): string | null {
  try {
    return (
      execFileSync('git', ['show', '-s', '--format=%cs', commit], {
        cwd: projectDir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim() || null
    );
  } catch {
    return null;
  }
}
