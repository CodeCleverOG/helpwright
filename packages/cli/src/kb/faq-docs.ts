/**
 * `helpwright export`: the approved FAQs as one Markdown file and one Word document, for the support
 * platforms and AI tools, beside the KB. Made from the same export as `faq.json`, so the answers
 * are word for word what the app shows. Grouped by kind, each FAQ is its question, its answer and
 * the other ways users ask it; links between FAQs lead to their heading.
 */
import type { FaqExport, FaqKind } from '@helpwright/core';
import { docx } from './docx.ts';
import { PENDING, deeper, linked, plain } from './kb-export.ts';

export interface FaqDocs {
  markdown: string;
  docx: Buffer;
}

export interface FaqDocsOptions {
  /** The app's name as users see it. */
  app: string;
  /** The docs version (`2.4.0 r3`). */
  version: string;
}

/** The groups, in the files' order. */
const KINDS: readonly [FaqKind, string][] = [
  ['how_to', 'How to'],
  ['problem', 'Troubleshooting'],
  ['meaning', 'Good to know'],
];
export const ASKED_HEADING = 'Also asked as';
const TITLE = 'FAQ';

export function exportFaqDocs(doc: FaqExport, options: FaqDocsOptions): FaqDocs {
  const groups = KINDS.map(([kind, name]) => ({
    name,
    faqs: doc.faqs.filter((f) => f.kind === kind),
  })).filter((g) => g.faqs.length);
  const faqs = groups.flatMap((g) => g.faqs);
  const ids = new Set(faqs.map((f) => f.id));
  const texts = faqs.map((f) => {
    const answer = deeper(f.answer_markdown).replace(/\]\((faq\.[^)\s]+)\)/g, (link, id: string) =>
      ids.has(id) ? `](${PENDING}${id})` : link,
    );
    const others = f.questions.filter((q) => q !== f.question);
    return [
      `## ${plain(f.question)}`,
      answer,
      ...(others.length
        ? [`### ${ASKED_HEADING}`, others.map((q) => `- ${plain(q)}`).join('\n')]
        : []),
    ].join('\n\n');
  });
  const contents = [
    '## Contents',
    groups
      .map(
        (g) =>
          `- **${plain(g.name)}:** ${g.faqs.map((f) => `[${plain(f.question)}](${PENDING}${f.id})`).join(' · ')}`,
      )
      .join('\n'),
  ].join('\n\n');
  const head = [`# ${plain(options.app)} ${TITLE}`, `Docs version ${plain(options.version)}`].join(
    '\n\n',
  );
  const { markdown, anchors } = linked(
    [head, contents, ...texts],
    faqs.map((f) => f.id),
  );
  return {
    markdown,
    docx: docx(markdown, {
      title: `${options.app} ${TITLE}`,
      locale: doc.locale,
      bookmarks: new Map(anchors.map((a, i) => [a, `_faq${i + 1}`])),
    }),
  };
}
