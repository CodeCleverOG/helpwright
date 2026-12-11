/** What a person sees when approving: each FAQ as users read it, and what to check in it. */
import { kbFile } from '@helpwright/core';
import { faqState, type FaqState } from './approval.ts';
import { KB_DIR, faqIdOf, type Document } from './documents.ts';
import { renderAnswer } from './render.ts';
import type { Finding, ValidateInput, ValidateReport } from './validate.ts';

export interface FaqReview {
  id: string;
  doc: Document;
  title: string;
  state: FaqState;
  /** What changed since it was approved. */
  reasons: string[];
  /** The KB section it comes from. */
  section: string;
  /** Code lines its answer rests on: Helpwright checked that they exist, not what they mean. */
  code: string[];
  /** What to look at, in words. */
  check: string[];
  /** Errors in it or in its section: it can't be approved with them. */
  errors: Finding[];
  answer: string;
}

/** Every FAQ, those resting on code first: there a person's eye matters most. */
export function reviewFaqs(input: ValidateInput, report: ValidateReport): FaqReview[] {
  const paths = new Set(input.faqs.map((d) => d.path));
  const reviews = input.faqs.map((doc): FaqReview => {
    const meta = doc.meta as { from?: unknown; title?: unknown; open_questions?: unknown } | null;
    const id = faqIdOf(doc.path);
    const section = typeof meta?.from === 'string' ? `${KB_DIR}/${kbFile(meta.from)}` : '';
    const open = (
      input.kb.find((d) => d.path === section)?.meta as { open_questions?: unknown } | undefined
    )?.open_questions;
    const code = [
      ...new Set(doc.citations.flatMap((c) => (c.kind === 'code' ? [c.raw.slice(6, -1)] : []))),
    ];
    const { state, reasons } = faqState(doc, input.lock, input.artifacts, input.source);
    const warnings = report.warnings.filter((w) => w.file === doc.path);
    return {
      id,
      doc,
      title: typeof meta?.title === 'string' ? meta.title : id,
      state,
      reasons,
      section,
      code,
      check: [
        ...(code.length ? [`from the code, not from a fact: ${code.join(', ')}`] : []),
        ...reasons.map((r) => `since you approved it, ${r}`),
        ...warnings.map((w) => w.message.replace(`${doc.path}:`, '').trim()),
        ...(Array.isArray(open) && open.length
          ? [`its section leaves open: ${open.map(String).join('; ')}`]
          : []),
      ],
      // Approving it is what puts its status right.
      errors: report.errors.filter(
        (e) => (e.file === doc.path && e.code !== 'status') || e.file === section,
      ),
      answer: renderAnswer(doc, (p) => (paths.has(p) ? faqIdOf(p) : null)).markdown,
    };
  });
  return reviews.sort(
    (a, b) =>
      Number(b.code.length > 0) - Number(a.code.length > 0) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

const STATES: Record<FaqState, string> = {
  draft: 'draft',
  approved: 'approved',
  edited: 'edited since a person approved it',
  changed: 'approved, but the app changed since',
  check: 'approved, but code behind it changed since',
};

/** A FAQ for the terminal: with its answer, or only what there is to check. */
export function reviewText(r: FaqReview, full: boolean): string {
  return [
    `── ${r.id} (${STATES[r.state]})  ${r.doc.path}`,
    r.title,
    ...(full ? ['', r.answer, ''] : []),
    ...r.check.map((c) => `  check: ${c}`),
    ...(r.errors.length
      ? [
          `  ${r.errors.length === 1 ? '1 error' : `${r.errors.length} errors`}: run helpwright validate`,
        ]
      : []),
  ].join('\n');
}
