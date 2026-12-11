/**
 * `helpwright export`: the KB as one Markdown file and one Word document, for the support platforms
 * that take a file (Intercom Fin, Freshdesk Freddy, Gorgias, HubSpot) and for any AI tool. Each
 * section is its title, its summary, its body without citations and the questions it answers. What
 * a customer must never read is left out: "Unknown: …" notes and the limitations' Unknowns.
 */
import type { KbFrontmatter, KbType } from '@helpwright/core';
import { HEADING, docx, slug } from './docx.ts';
import { LINK, linkedFile, type Document } from './documents.ts';
import { blocksOf, sentences, withoutCitations, type Block } from './render.ts';
import { UNKNOWN } from './validate.ts';

export interface KbExport {
  markdown: string;
  docx: Buffer;
  /** The section ids, in the files' order. */
  sections: string[];
  /** What was left out for users, by section. */
  dropped: { id: string; text: string }[];
}

export interface KbExportOptions {
  app: string;
  version: string | null;
  /** The day of the commit it comes from (`2026-12-01`), when there is one. */
  date: string | null;
  locale: string;
}

/** Inside an area, the order of the types. */
const TYPE_ORDER: readonly KbType[] = [
  'screen',
  'task',
  'setting',
  'concept',
  'permission',
  'troubleshooting',
];
/** The questions each section answers, under its own heading. */
export const QUESTIONS_HEADING = 'Questions this answers';
export const CONTENTS_HEADING = 'Contents';
const TITLE = 'user manual';
const START_HERE = 'Start here';
const LIMITS = 'Limits';
const MORE = 'More';
/** Where a link to a section goes until its anchor is known. */
export const PENDING = '#helpwright-section:';

const metaOf = (doc: Document) => doc.meta as KbFrontmatter;

/**
 * Overview and navigation first, limitations last; between them by area, then by section. Areas
 * and sections come in the order the overview's "Main areas" first links to them (an area by its
 * first linked section, else where its name appears there); the rest after, by area name, type and
 * id, sections with no area last.
 */
export function ordered(kb: readonly Document[]): Document[] {
  const overview = kb.find((d) => metaOf(d).type === 'overview');
  const main = /^##[ \t]+Main areas[ \t]*\n([\s\S]*?)(?=^##[ \t]|(?![\s\S]))/m.exec(
    overview?.body ?? '',
  );
  const text = main?.[1] ?? '';
  const linkedAt = new Map<string, number>();
  if (overview)
    for (const m of text.matchAll(LINK)) {
      const path = linkedFile(overview.path, m[1] ?? '');
      if (path !== null && !linkedAt.has(path)) linkedAt.set(path, m.index);
    }
  const NONE = Number.MAX_SAFE_INTEGER;
  const sectionRank = (d: Document) => linkedAt.get(d.path) ?? NONE;
  const areaRank = new Map<string, number>();
  for (const d of kb) {
    const { area } = metaOf(d);
    if (area === undefined) continue;
    const named = text.indexOf(area);
    const rank = Math.min(sectionRank(d), named < 0 ? NONE : named, areaRank.get(area) ?? NONE);
    areaRank.set(area, rank);
  }
  const fixed = (type: KbType) =>
    type === 'overview' ? 0 : type === 'navigation' ? 1 : type === 'limitations' ? 3 : 2;
  const key = (d: Document) => {
    const { type, area, id } = metaOf(d);
    const first = fixed(type);
    if (first !== 2) return [first, 0, 0, '', 0, 0, id] as const;
    const group = area === undefined ? 2 : (areaRank.get(area) ?? NONE) < NONE ? 0 : 1;
    const at = area === undefined ? NONE : (areaRank.get(area) ?? NONE);
    return [2, group, at, area ?? '', sectionRank(d), TYPE_ORDER.indexOf(type), id] as const;
  };
  return [...kb].sort((a, b) => {
    const [x, y] = [key(a), key(b)];
    for (let i = 0; i < x.length; i++) {
      const [p, q] = [x[i] ?? 0, y[i] ?? 0];
      if (p !== q) return p < q ? -1 : 1;
    }
    return 0;
  });
}

const joinBlocks = (blocks: readonly Block[]) =>
  blocks.map((b, i) => `${i ? '\n'.repeat(b.gap + 1) : ''}${b.marker ?? ''}${b.text}`).join('');

const headingLevel = (b: Block) =>
  b.marker === null ? (/^(#{1,6})[ \t]/.exec(b.text)?.[1]?.length ?? 0) : 0;

/** The body as users read it, with the ids of the sections its links lead to. */
function cleanBody(
  doc: Document,
  sectionAt: ReadonlyMap<string, string>,
  dropped: string[],
): string {
  const { type } = metaOf(doc);
  let body = doc.body;
  if (type === 'limitations')
    body = body.replace(/^##[ \t]+Unknowns[ \t]*\n[\s\S]*?(?=^##[ \t]|(?![\s\S]))/m, (part) => {
      const items = part.match(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]/gm)?.length ?? 0;
      dropped.push(`its Unknowns${items ? ` (${items} ${items === 1 ? 'item' : 'items'})` : ''}`);
      return '';
    });
  const kept = blocksOf(withoutCitations(body)).flatMap((block) => {
    if (headingLevel(block) || !UNKNOWN.test(block.text)) return [block];
    const text = sentences(block.text)
      .filter((s) => {
        if (!UNKNOWN.test(s)) return true;
        dropped.push(s.trim().replace(/\s+/g, ' '));
        return false;
      })
      .join('')
      .trimEnd();
    return text ? [{ ...block, text }] : [];
  });
  // A heading with nothing left under it goes too.
  const blocks = kept.filter((b, i) => {
    const level = headingLevel(b);
    if (!level) return true;
    const next = kept[i + 1];
    const nextLevel = next ? headingLevel(next) : 1;
    return next !== undefined && (nextLevel === 0 || nextLevel > level);
  });
  return joinBlocks(blocks)
    .replace(LINK, (link, target: string) => {
      const label = link.slice(1, link.lastIndexOf(']('));
      if (/^[a-z][a-z0-9+.-]*:/i.test(target)) return link;
      const path = linkedFile(doc.path, target);
      const id = path === null ? undefined : sectionAt.get(path);
      return id === undefined ? label : `[${label}](${PENDING}${id})`;
    })
    .trim();
}

/** A text that a Markdown reader takes as it is, not as markup. */
export const plain = (text: string) =>
  text
    .replace(/\s+/g, ' ')
    .replace(/([\\`*[\]<])/g, '\\$1')
    .replace(/^([#>+-])/, '\\$1');

/** Body headings one level down: the manual's title is `#`, its sections `##`. */
export const deeper = (body: string) => {
  let code = false;
  return body
    .split('\n')
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) code = !code;
      return !code && /^#{1,5}[ \t]/.test(line) ? `#${line}` : line;
    })
    .join('\n');
};

/** The contents' group of a section: where it starts, its area, or what's left. */
const groupOf = (doc: Document) => {
  const { type, area } = metaOf(doc);
  if (type === 'overview' || type === 'navigation') return START_HERE;
  if (type === 'limitations') return LIMITS;
  return area ?? MORE;
};

export function exportKb(kb: readonly Document[], options: KbExportOptions): KbExport {
  const docs = ordered(kb);
  const sectionAt = new Map(docs.map((d) => [d.path, metaOf(d).id]));
  const dropped: KbExport['dropped'] = [];
  const texts = docs.map((doc) => {
    const { id, title, summary, questions } = metaOf(doc);
    const lost: string[] = [];
    const body = deeper(cleanBody(doc, sectionAt, lost));
    dropped.push(...lost.map((text) => ({ id, text })));
    return [
      `## ${plain(title)}`,
      plain(summary),
      ...(body ? [body] : []),
      ...(questions.length
        ? [`### ${QUESTIONS_HEADING}`, questions.map((q) => `- ${plain(q)}`).join('\n')]
        : []),
    ].join('\n\n');
  });

  const groups: { name: string; ids: string[] }[] = [];
  for (const doc of docs) {
    const name = groupOf(doc);
    const last = groups.at(-1);
    if (last?.name === name) last.ids.push(metaOf(doc).id);
    else groups.push({ name, ids: [metaOf(doc).id] });
  }
  const titleOf = new Map(docs.map((d) => [metaOf(d).id, plain(metaOf(d).title)]));
  const contents = [
    `## ${CONTENTS_HEADING}`,
    groups
      .map(
        (g) =>
          `- **${plain(g.name)}:** ${g.ids.map((id) => `[${titleOf.get(id) ?? id}](${PENDING}${id})`).join(' · ')}`,
      )
      .join('\n'),
  ].join('\n\n');
  const about = [
    ...(options.version ? [`App version ${plain(options.version)}`] : []),
    ...(options.date ? [`written from the app's code of ${options.date}`] : []),
  ];
  const head = [
    `# ${plain(options.app)} ${TITLE}`,
    ...(about.length ? [about.join(' · ').replace(/^w/, 'W')] : []),
  ].join('\n\n');

  const { markdown, anchors } = linked(
    [head, contents, ...texts],
    docs.map((d) => metaOf(d).id),
  );
  return {
    markdown,
    docx: docx(markdown, {
      title: `${options.app} ${TITLE}`,
      locale: options.locale,
      bookmarks: new Map(anchors.map((a, i) => [a, `_kb${i + 1}`])),
    }),
    sections: docs.map((d) => metaOf(d).id),
    dropped,
  };
}

/**
 * The parts joined by rules, with each link to `#helpwright-section:<id>` turned into the anchor of the
 * part that id heads (as a viewer numbers headings that repeat: steps, steps-1, …). The last
 * `ids.length` parts are the ones the ids head, in order.
 */
export function linked(
  parts: readonly string[],
  ids: readonly string[],
): { markdown: string; anchors: string[] } {
  const seen = new Map<string, number>();
  const firsts = parts.map((text) => {
    let own: string | null = null;
    let code = false;
    for (const line of text.split('\n')) {
      if (/^\s*(```|~~~)/.test(line)) code = !code;
      const heading = code ? null : HEADING.exec(line);
      if (!heading) continue;
      const base = slug(heading[1] ?? '');
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      own ??= n ? `${base}-${n}` : base;
    }
    return own ?? '';
  });
  const anchors = firsts.slice(parts.length - ids.length);
  const anchorOf = new Map(ids.map((id, i) => [id, anchors[i] ?? '']));
  const markdown = `${parts
    .map((t) =>
      t.replaceAll(
        /\(#helpwright-section:([^)\s]+)\)/g,
        (_, id: string) => `(#${anchorOf.get(id) ?? ''})`,
      ),
    )
    .join('\n\n---\n\n')}\n`;
  return { markdown, anchors };
}
