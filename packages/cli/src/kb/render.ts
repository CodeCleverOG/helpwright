/**
 * A FAQ's answer as the app's users read it: its text without citations and without what
 * leads to the KB, which users don't have. Nothing is rewritten: a sentence stays or goes.
 */
import { LINK, linkedFile, type Document } from './documents.ts';

export interface Rendered {
  markdown: string;
  /** Sentences left out because they lead to a file the user doesn't have. */
  dropped: string[];
  /** List items nothing is left of: a step the user would miss. */
  lost: string[];
}

const CITATION = String.raw`\[(?:ref|code):[^\]\n]*\]`;
const CITATIONS = String.raw`${CITATION}(?:[ \t]*[,;]?[ \t]*${CITATION})*`;

/** Text without its citations, nor the parentheses that hold nothing else. */
export function withoutCitations(text: string): string {
  const group = String.raw`(?:\([ \t]*${CITATIONS}[ \t]*\)|${CITATIONS})`;
  return text
    .replace(new RegExp(String.raw`(?<=\S)[ \t]*\n?[ \t]*${group}`, 'g'), '')
    .replace(new RegExp(String.raw`${group}[ \t]*`, 'g'), '');
}

/** The same length, with nothing in it that could end a sentence but its last mark. */
const mask = (span: string) => {
  const end = /[.!?…。！？]?["”*]+$/.exec(span)?.[0] ?? '';
  return 'x'.repeat(span.length - end.length) + end;
};

/** A text's sentences; joined they are the text. */
export function sentences(text: string): string[] {
  let masked = text
    .replace(LINK, (m) => 'x'.repeat(m.length))
    .replace(/\*\*(?:(?!\*\*)[^\n])+\*\*/g, mask)
    .replace(/“[^”]*”/g, mask);
  // An odd mark is not a quote (5").
  if ((masked.split('"').length - 1) % 2 === 0) masked = masked.replace(/"[^"]*"/g, mask);
  const ends = masked.matchAll(
    /(?<!\b(?:e\.g|i\.e|etc|vs))[.!?…]["”)\]*]*\s+(?=[^\s\p{Ll}])|[。！？]["”）)\]*]*\s*/gu,
  );
  const out: string[] = [];
  let from = 0;
  for (const m of ends) {
    const to = m.index + m[0].length;
    out.push(text.slice(from, to));
    from = to;
  }
  return from < text.length ? [...out, text.slice(from)] : out;
}

export interface Block {
  /** Empty lines before it. */
  gap: number;
  /** A list item's indent and marker. */
  marker: string | null;
  text: string;
}

export function blocksOf(text: string): Block[] {
  const blocks: Block[] = [];
  let open = false;
  let gap = 0;
  for (const line of text.split('\n')) {
    if (!line.trim()) {
      gap++;
      open = false;
      continue;
    }
    const marker = /^\s*(?:[-*+]|\d+[.)])[ \t]+/.exec(line)?.[0] ?? null;
    const heading = /^#{1,6}[ \t]/.test(line);
    const last = blocks.at(-1);
    if (open && last && marker === null && !heading) last.text += `\n${line}`;
    else
      blocks.push({ gap: blocks.length ? gap : 0, marker, text: line.slice(marker?.length ?? 0) });
    open = !heading;
    gap = 0;
  }
  return blocks;
}

/**
 * The answer for users. `faqId` gives the id of a FAQ file the user will have; every other file a
 * link leads to is one they don't.
 */
export function renderAnswer(doc: Document, faqId: (path: string) => string | null): Rendered {
  const dropped: string[] = [];
  const lost: string[] = [];
  const leadsNowhere = (text: string) =>
    [...text.matchAll(LINK)].some((m) => {
      const path = linkedFile(doc.path, m[1] ?? '');
      return path !== null && faqId(path) === null;
    });
  const drop = (text: string) => {
    dropped.push(text.trim().replace(/\s+/g, ' '));
    return '';
  };
  const answer = withoutCitations(doc.body.replace(/^\s*##[ \t]+.*\n?/, ''));
  const kept = blocksOf(answer).flatMap((block) => {
    if (!leadsNowhere(block.text)) return [block];
    const text = block.text
      // "… after a month (see [Send a gift](…))." keeps what it says.
      .replace(/\s*\((?:[^()\n]|\[[^\]\n]*\]\([^)\s]+\))*\)/g, (m) =>
        leadsNowhere(m) ? drop(m) : m,
      )
      .replace(/^[\s\S]+$/, (all) =>
        sentences(all)
          .map((s) => (leadsNowhere(s) ? drop(s) : s))
          .join(''),
      )
      .trimEnd();
    if (text) return [{ ...block, text }];
    if (block.marker !== null) lost.push(block.text.trim().replace(/\s+/g, ' '));
    return [];
  });
  const markdown = kept
    .map((b, i) => `${i ? '\n'.repeat(b.gap + 1) : ''}${b.marker ?? ''}${b.text}`)
    .join('')
    .replace(LINK, (m, target: string) => {
      const path = linkedFile(doc.path, target);
      const id = path === null ? null : faqId(path);
      return id === null ? m : m.replace(`(${target})`, () => `(${id})`);
    })
    .trim();
  return { markdown, dropped, lost };
}

/** "More is in …", "See …": says where the rest is, and nothing else. */
export function onlyPoints(sentence: string): boolean {
  if (/\*\*|["“”]/.test(sentence)) return false;
  const words = sentence
    .replace(LINK, '@')
    .replace(/[().\s]+$/, '')
    .replace(/^[(\s]+/, '');
  const links = String.raw`@(?:(?:,|,? and|,? or) @)*`;
  return (
    new RegExp(`^(?:see(?: also)?\\s+)?${links}$`, 'i').test(words) ||
    new RegExp(`^(?:for [^.:;]+, )?see(?: also)? ${links}$`, 'i').test(words) ||
    new RegExp(
      `^[^.:;,]+ (?:is|are)(?: (?:also|all|explained|listed|described))? in ${links}$`,
      'i',
    ).test(words)
  );
}

/** Words only a developer knows, in text for users. */
/** Values the app fills into a text (`{days}`), left as they are: users would read them as is. */
export function placeholders(text: string): string[] {
  return [...new Set(text.match(/\{[^{}\n]*\}/g) ?? [])];
}

export function developerWords(markdown: string, symbols: ReadonlySet<string>): string[] {
  const found = new Set<string>();
  for (const m of markdown.matchAll(/`[^`\n]+`/g)) found.add(m[0]);
  // What the app shows is written as the app shows it.
  const own = markdown
    .replace(LINK, (m) => m.slice(1, m.indexOf(']')))
    .replace(/\*\*(?:(?!\*\*)[^\n])+\*\*|"[^"\n]*"|“[^”\n]*”|`[^`\n]+`|https?:\S+/g, ' ');
  for (const m of own.matchAll(
    /[A-Za-z]\w*\(\)|[\p{L}\p{N}]+(?:_+[\p{L}\p{N}]+)+|[\w/]+\.(?:dart|yaml|json|arb|xml|kt|swift|ts)\b|[A-Za-z]\w*/gu,
  )) {
    const word = m[0];
    if (!/^[A-Za-z]\w*$/.test(word) || word.includes('_') || symbols.has(word)) found.add(word);
  }
  return [...found];
}
