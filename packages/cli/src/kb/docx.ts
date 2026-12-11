/**
 * A Word document (`.docx`) from Markdown, for the help desks that take a file: headings with
 * Word's heading styles, paragraphs, bullet and numbered lists, bold, italic and links. Nothing
 * else in Markdown is read as markup; it stays text. The same input gives the same bytes: no dates
 * and no ids from the clock.
 */
import { crc32, deflateRawSync } from 'node:zlib';

export interface DocxOptions {
  title: string;
  /** BCP 47, e.g. `en` or `pt-BR`. */
  locale: string;
  /** Bookmarks by the anchor of the heading they mark; links to `#<anchor>` go there. */
  bookmarks: ReadonlyMap<string, string>;
}

/** A Markdown heading line; its text is the first group. */
export const HEADING = /^#{1,6}[ \t]+(.+?)[ \t#]*$/;

/** The anchor a Markdown viewer gives a heading (GitHub's rule), before numbering repeats. */
export const slug = (heading: string) =>
  heading
    .replace(/\[([^\]\n]*)\]\([^)\s]*\)/g, '$1')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s/g, '-');

interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  /** A bookmark (`#…`) or a URL. */
  link?: { bookmark: string } | { url: string };
}

type Block =
  | { kind: 'heading'; level: number; runs: Run[]; anchor: string }
  | { kind: 'paragraph'; runs: Run[] }
  | { kind: 'item'; level: number; ordered: boolean; start: number; runs: Run[] };

const RTL = new Set(['ar', 'he', 'fa', 'ur', 'yi', 'ps', 'dv', 'ckb', 'sd', 'ug']);

/** Text Word can hold: control characters other than tab and newline are dropped. */
const xml = (text: string) =>
  text
    .replace(/[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Inline Markdown: `**bold**`, `*italic*`, `[text](target)`, `` `code` `` and `\` escapes. */
function inline(
  text: string,
  links: ReadonlyMap<string, string>,
  style: Omit<Run, 'text'> = {},
): Run[] {
  const runs: Run[] = [];
  const push = (t: string) => {
    if (!t) return;
    const last = runs.at(-1);
    if (
      last &&
      last.bold === style.bold &&
      last.italic === style.italic &&
      last.link === style.link
    )
      last.text += t;
    else runs.push({ ...style, text: t });
  };
  const token =
    /\\([\\`*_{}[\]()#+\-.!"|<>~])|\*\*((?:(?!\*\*)[\s\S])+)\*\*|\[([^\]\n]*)\]\(([^)\s]+)\)|`([^`\n]+)`|(?<![\p{L}\p{N}*])\*(?![\s*])((?:(?!\*)[^\n])+?)(?<!\s)\*(?![\p{L}\p{N}*])/gu;
  let from = 0;
  for (const m of text.matchAll(token)) {
    push(text.slice(from, m.index));
    from = m.index + m[0].length;
    const [, escaped, bold, label, target, code, italic] = m;
    if (escaped !== undefined) push(escaped);
    else if (bold !== undefined) runs.push(...inline(bold, links, { ...style, bold: true }));
    else if (label !== undefined && target !== undefined) {
      const bookmark = target.startsWith('#') ? links.get(target.slice(1)) : undefined;
      const link = bookmark
        ? { bookmark }
        : /^[a-z][a-z0-9+.-]*:/i.test(target)
          ? { url: target }
          : undefined;
      runs.push(...inline(label, links, link ? { ...style, link } : style));
    } else if (code !== undefined) push(code);
    else if (italic !== undefined) runs.push(...inline(italic, links, { ...style, italic: true }));
  }
  push(text.slice(from));
  return runs;
}

/** Markdown's blocks: headings, paragraphs and list items; code, quotes and tables as text. */
function blocks(markdown: string, links: ReadonlyMap<string, string>): Block[] {
  const out: Block[] = [];
  /** The text of the paragraph or item still open, so the next line joins it. */
  let open: { text: string; at: number } | null = null;
  const indents: number[] = [];
  let code = false;
  /** How often each heading's anchor was seen, to number repeats as a Markdown viewer does. */
  const seen = new Map<string, number>();
  const close = () => {
    if (open) {
      const block = out[open.at];
      if (block) block.runs = inline(open.text.trim(), links);
    }
    open = null;
  };
  for (const line of markdown.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      close();
      code = !code;
      continue;
    }
    if (code) {
      out.push({ kind: 'paragraph', runs: [{ text: line }] });
      continue;
    }
    if (!line.trim()) {
      close();
      continue;
    }
    const heading = /^(#{1,6})[ \t]+(.+?)[ \t#]*$/.exec(line);
    const item = /^([ \t]*)([-*+]|(\d{1,9})[.)])[ \t]+(.*)$/.exec(line);
    if (heading) {
      close();
      indents.length = 0;
      const base = slug(heading[2] ?? '');
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      out.push({
        kind: 'heading',
        level: heading[1]?.length ?? 1,
        runs: inline(heading[2] ?? '', links),
        anchor: n ? `${base}-${n}` : base,
      });
    } else if (/^[ \t]*([-*_])([ \t]*\1){2,}[ \t]*$/.test(line)) {
      close();
    } else if (item) {
      close();
      const indent = (item[1] ?? '').replace(/\t/g, '    ').length;
      while (indents.length && (indents.at(-1) ?? 0) > indent) indents.pop();
      if (!indents.length || (indents.at(-1) ?? 0) < indent) indents.push(indent);
      out.push({
        kind: 'item',
        level: Math.min(indents.length - 1, 2),
        ordered: item[3] !== undefined,
        start: Number(item[3] ?? 1),
        runs: [],
      });
      open = { text: item[4] ?? '', at: out.length - 1 };
    } else if (/^\s*\|/.test(line)) {
      close();
      if (!/^\s*\|?[\s:|-]+\|?\s*$/.test(line)) {
        const cells = line
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|');
        out.push({
          kind: 'paragraph',
          runs: inline(cells.map((c) => c.trim()).join(' · '), links),
        });
      }
    } else if (open) {
      (open as { text: string }).text += ` ${line.trim().replace(/^>\s?/, '')}`;
    } else {
      if (!/^\s/.test(line)) indents.length = 0;
      out.push({ kind: 'paragraph', runs: [] });
      open = { text: line.trim().replace(/^>\s?/, ''), at: out.length - 1 };
    }
  }
  close();
  return out;
}

function runXml(run: Run): string {
  const props = [
    run.link ? '<w:rStyle w:val="Hyperlink"/>' : '',
    run.bold ? '<w:b/>' : '',
    run.italic ? '<w:i/>' : '',
  ].join('');
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${xml(run.text)}</w:t></w:r>`;
}

/** The runs, links grouped into one hyperlink each; `rel` gives a URL its relationship id. */
function runsXml(runs: readonly Run[], rel: (url: string) => string): string {
  let out = '';
  for (let i = 0; i < runs.length;) {
    const link = runs[i]?.link;
    let j = i + 1;
    while (j < runs.length && link && runs[j]?.link === link) j++;
    const inner = runs.slice(i, j).map(runXml).join('');
    if (!link) out += inner;
    else if ('bookmark' in link)
      out += `<w:hyperlink w:anchor="${xml(link.bookmark)}" w:history="1">${inner}</w:hyperlink>`;
    else out += `<w:hyperlink r:id="${rel(link.url)}" w:history="1">${inner}</w:hyperlink>`;
    i = j;
  }
  return out;
}

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** Bullets at three levels. */
const BULLETS = ['•', '◦', '▪']
  .map(
    (text, l) =>
      `<w:lvl w:ilvl="${l}"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (l + 1)}" w:hanging="360"/></w:pPr></w:lvl>`,
  )
  .join('');

function styles(locale: string): string {
  const rtl = RTL.has(locale.split('-')[0]?.toLowerCase() ?? '');
  const lang = rtl
    ? `<w:lang w:val="en-US" w:bidi="${xml(locale)}"/>`
    : `<w:lang w:val="${xml(locale)}"/>`;
  const heading = (n: number, size: number) =>
    `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${n === 1 ? 360 : 240}" w:after="120"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;
  return `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/>${lang}</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>${rtl ? '<w:bidi/>' : ''}<w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="10"/><w:qFormat/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:b/><w:sz w:val="48"/><w:szCs w:val="48"/></w:rPr></w:style>${heading(1, 32)}${heading(2, 26)}${heading(3, 24)}${heading(4, 22)}<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="60"/><w:contextualSpacing/></w:pPr></w:style><w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style></w:styles>`;
}

/** The document's parts, by path in the package. */
function parts(markdown: string, options: DocxOptions): [string, string][] {
  const urls: string[] = [];
  const rel = (url: string) => {
    let i = urls.indexOf(url);
    if (i < 0) i = urls.push(url) - 1;
    return `rId${i + 3}`;
  };
  /**
   * The next number of the numbered list running at each level. Numbers are written as text, not
   * as Word numbering: readers that pull the text out of a document (and some that show it) drop
   * Word's numbers, and the order of steps matters.
   */
  const running = new Map<number, number>();
  let bookmark = 0;
  const body = blocks(markdown, options.bookmarks)
    .map((b) => {
      if (b.kind !== 'item') running.clear();
      if (b.kind === 'heading') {
        // `#` is the document's title; `##` and below are Word's headings 1 to 4.
        const style = b.level === 1 ? 'Title' : `Heading${Math.min(b.level - 1, 4)}`;
        const name = options.bookmarks.get(b.anchor);
        const mark = name
          ? [
              `<w:bookmarkStart w:id="${bookmark}" w:name="${xml(name)}"/>`,
              `<w:bookmarkEnd w:id="${bookmark++}"/>`,
            ]
          : ['', ''];
        return `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${mark[0]}${runsXml(b.runs, rel)}${mark[1]}</w:p>`;
      }
      if (b.kind === 'paragraph') return `<w:p>${runsXml(b.runs, rel)}</w:p>`;
      for (const l of [...running.keys()]) if (l > b.level) running.delete(l);
      if (!b.ordered) {
        running.delete(b.level);
        return `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="${b.level}"/><w:numId w:val="1"/></w:numPr></w:pPr>${runsXml(b.runs, rel)}</w:p>`;
      }
      const n = running.get(b.level) ?? b.start;
      running.set(b.level, n + 1);
      return `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:ind w:left="${720 * (b.level + 1)}" w:hanging="360"/></w:pPr><w:r><w:t xml:space="preserve">${n}.</w:t><w:tab/></w:r>${runsXml(b.runs, rel)}</w:p>`;
    })
    .join('');
  const numbering = `${HEAD}<w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${BULLETS}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
  const document = `${HEAD}<w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const rels = `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>${urls
    .map(
      (u, i) =>
        `<Relationship Id="rId${i + 3}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xml(u)}" TargetMode="External"/>`,
    )
    .join('')}</Relationships>`;
  return [
    [
      '[Content_Types].xml',
      `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    ],
    [
      '_rels/.rels',
      `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    ],
    [
      'docProps/core.xml',
      `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xml(options.title)}</dc:title><dc:language>${xml(options.locale)}</dc:language></cp:coreProperties>`,
    ],
    ['word/document.xml', document],
    ['word/styles.xml', styles(options.locale)],
    ['word/numbering.xml', numbering],
    ['word/_rels/document.xml.rels', rels],
  ];
}

/** A zip archive, deflated, every file dated 1980-01-01 so the bytes depend on the content only. */
export function zip(files: readonly [string, Buffer][]): Buffer {
  const DATE = (0 << 9) | (1 << 5) | 1;
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, data] of files) {
    const path = Buffer.from(name, 'utf8');
    const packed = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(8, 8);
    header.writeUInt16LE(0, 10);
    header.writeUInt16LE(DATE, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(packed.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(path.length, 26);
    header.writeUInt16LE(0, 28);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt16LE(0, 12);
    entry.writeUInt16LE(DATE, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(path.length, 28);
    entry.writeUInt32LE(offset, 42);
    local.push(header, path, packed);
    central.push(entry, path);
    offset += header.length + path.length + packed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

/** The Word document for a Markdown text. */
export function docx(markdown: string, options: DocxOptions): Buffer {
  return zip(parts(markdown, options).map(([name, text]) => [name, Buffer.from(text, 'utf8')]));
}
