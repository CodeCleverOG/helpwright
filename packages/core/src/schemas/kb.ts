/**
 * The KB (manual) and the FAQs written from it: their frontmatter,
 * the body headings of each section type, and the citations in their text. The skill's
 * `kb-format.md` and `faq-format.md` tell an agent the same rules in words; `helpwright validate`
 * checks them.
 */
import * as z from 'zod';
import { schemaRegistry } from './common.ts';

/** A section's headings, in order. `optional` ones may be left out, no others may be added. */
export interface Heading {
  title: string;
  optional?: true;
}

/** Section types: the folder they live in (null: one file, `<type>.md`) and their headings. */
export const KB_TYPES = {
  overview: {
    folder: null,
    headings: [
      { title: 'What the app is for' },
      { title: 'Who uses it', optional: true },
      { title: 'Main areas' },
      { title: 'Signing in', optional: true },
    ],
  },
  navigation: {
    folder: null,
    headings: [
      { title: 'Where the app opens' },
      { title: 'Moving between parts' },
      { title: 'Going back' },
    ],
  },
  limitations: {
    folder: null,
    headings: [{ title: 'Left out on purpose' }, { title: 'Unknowns' }, { title: 'Not reachable' }],
  },
  screen: {
    folder: 'screens',
    headings: [
      { title: "What it's for" },
      { title: 'How to get here' },
      { title: "What's on it" },
      { title: 'Where it leads' },
    ],
  },
  task: {
    folder: 'tasks',
    headings: [
      { title: 'Goal' },
      { title: 'Before you start', optional: true },
      { title: 'Steps' },
      { title: 'Result' },
      { title: "If it doesn't work" },
    ],
  },
  concept: {
    folder: 'concepts',
    headings: [{ title: 'What it means' }, { title: 'Where you meet it' }],
  },
  setting: {
    folder: 'settings',
    headings: [{ title: 'What it changes' }, { title: 'Where to find it' }, { title: 'Options' }],
  },
  permission: {
    folder: 'permissions',
    headings: [
      { title: 'Why the app asks' },
      { title: 'When it asks' },
      { title: 'If you say no' },
    ],
  },
  troubleshooting: {
    folder: 'troubleshooting',
    headings: [{ title: 'What you see' }, { title: 'Why it happens' }, { title: 'How to fix it' }],
  },
} as const satisfies Record<string, { folder: string | null; headings: readonly Heading[] }>;
export type KbType = keyof typeof KB_TYPES;
export const KbType = z.enum(Object.keys(KB_TYPES) as [KbType, ...KbType[]]);

/** Section types whose `questions` may be empty; every other type must have some. */
const NO_QUESTIONS: readonly KbType[] = ['overview', 'navigation', 'limitations', 'screen'];

const SLUG = '[a-z0-9]+(?:_[a-z0-9]+)*';
const folderTypes = (Object.keys(KB_TYPES) as KbType[]).filter((t) => KB_TYPES[t].folder !== null);
const singleTypes = (Object.keys(KB_TYPES) as KbType[]).filter((t) => KB_TYPES[t].folder === null);

/** `kb.overview`, `kb.task.send_a_gift`. */
export const KbId = z.string().regex(
  // A screen section reuses the artifact screen's slug, which may have letters of any script.
  new RegExp(
    `^kb\\.(?:${singleTypes.join('|')}|screen\\.[\\p{L}\\p{N}_-]+|(?:${folderTypes.join('|')})\\.${SLUG})$`,
    'u',
  ),
  'expected kb.<type>.<slug> (lowercase a-z, 0-9 and _)',
);

/** The section's file, relative to `.helpwright/kb/`: `kb.task.send_a_gift` → `tasks/send_a_gift.md`. */
export function kbFile(id: string): string {
  const [, type = '', slug] = id.split('.');
  const folder = type in KB_TYPES ? KB_TYPES[type as KbType].folder : null;
  return folder === null ? `${type}.md` : `${folder}/${slug ?? ''}.md`;
}

const Text = z.string().min(1);
/** Artifact ids; that they exist is checked against the artifacts. */
const GroundedIn = z
  .array(Text)
  .refine((ids) => new Set(ids).size === ids.length, 'lists the same id twice');

/** Keys are in the order the file must have them. */
export const KbFrontmatter = z
  .strictObject({
    id: KbId,
    type: KbType,
    title: Text,
    summary: Text,
    /** The main area it belongs to, as the overview names it. */
    area: z.string('is empty: leave the key out when it has no area').min(1).optional(),
    /** What users would type into a help search. */
    questions: z.array(Text),
    grounded_in: GroundedIn,
    open_questions: z.array(Text),
    status: z.enum(['draft', 'approved']),
  })
  .superRefine((s, ctx) => {
    const [, type] = s.id.split('.');
    if (type !== s.type)
      ctx.addIssue({
        code: 'custom',
        message: `is "${s.type}", but the id is of type "${type ?? ''}"`,
        path: ['type'],
      });
    if (!s.questions.length && !NO_QUESTIONS.includes(s.type))
      ctx.addIssue({
        code: 'custom',
        message: `a ${s.type} needs questions users would ask`,
        path: ['questions'],
      });
  });
export type KbFrontmatter = z.infer<typeof KbFrontmatter>;

/** FAQ kinds, with the section types each one is taken from. */
export const FAQ_KINDS = {
  how_to: ['task', 'setting', 'screen', 'navigation'],
  problem: ['task', 'troubleshooting', 'permission', 'setting', 'screen'],
  meaning: ['concept', 'setting', 'permission', 'screen'],
} as const satisfies Record<string, readonly KbType[]>;
export type FaqKind = keyof typeof FAQ_KINDS;

export const FaqId = z
  .string()
  .regex(new RegExp(`^faq\\.${SLUG}$`), 'expected faq.<slug> (lowercase a-z, 0-9 and _)');

/** The one heading of a FAQ's body. */
export const FAQ_HEADINGS: readonly Heading[] = [{ title: 'Answer' }];

export const FaqFrontmatter = z
  .strictObject({
    id: FaqId,
    type: z.literal('faq'),
    kind: z.enum(Object.keys(FAQ_KINDS) as [FaqKind, ...FaqKind[]]),
    title: Text.regex(/[?？؟]$/, 'must end with "?"'),
    questions: z.array(Text).min(2).max(6),
    from: KbId,
    grounded_in: GroundedIn,
    status: z.enum(['draft', 'approved']),
  })
  .superRefine((f, ctx) => {
    if (f.questions[0] !== f.title)
      ctx.addIssue({
        code: 'custom',
        message: 'must be exactly the title',
        path: ['questions', 0],
      });
    const type = f.from.split('.')[1] as KbType;
    const allowed: readonly KbType[] = FAQ_KINDS[f.kind];
    if (!allowed.includes(type))
      ctx.addIssue({
        code: 'custom',
        message: `a ${f.kind} FAQ is taken from a ${allowed.join(', ')} section, not from ${f.from}`,
        path: ['from'],
      });
  });
export type FaqFrontmatter = z.infer<typeof FaqFrontmatter>;

// ── Citations ────────────────────────────────────────────────────────────────────────────────

interface CitationBase {
  /** Offset of its `[` in the body. */
  index: number;
  raw: string;
  /** The UI text written right before it: bold (`**Approve**`) or quoted (`"Saved"`). */
  text: string | null;
  /** Whether that text is in quotes: a quote may be a part of a longer text. */
  quoted: boolean;
}
export type Citation = CitationBase &
  (
    | { kind: 'ref'; id: string }
    /** `[code:lib/a.dart:12]` or a range, `[code:lib/a.dart:12-14]`. */
    | { kind: 'code'; file: string; line: number; end: number }
  );

/** What the text names may stand between it and its citation: `the **Orders** tab [ref:…]`. */
const NOUNS =
  'action|area|bar|bottom|box|button|card|checkbox|chip|dialog|drawer|field|heading|icon|input|item|label|link|list|menu|message|option|page|panel|row|screen|section|setting|sheet|slider|switch|tab|text|title|toggle|top|window';
const WORDS = String.raw`(?:\s+(?:${NOUNS})){0,2}`;
const BOLD = new RegExp(String.raw`\*\*((?:(?!\*\*)[^\n])+)\*\*${WORDS}$`, 'u');
const QUOTED = new RegExp(String.raw`(?:"([^"\s](?:[^"\n]*[^"\s])?)"|“([^”\n]+)”)${WORDS}$`, 'u');

/** Text as written in Markdown, without its escapes (`\*` → `*`). */
export const unescapeMarkdown = (text: string) =>
  text.replace(/\\([\\`*_{}[\]()#+\-.!"|<>])/g, '$1');

/** Finds every `[ref:…]` and `[code:…]`, and those not written as the format says. */
export function parseCitations(body: string): {
  citations: Citation[];
  malformed: { index: number; raw: string }[];
} {
  const citations: Citation[] = [];
  const malformed: { index: number; raw: string }[] = [];
  for (const m of body.matchAll(/\[(ref|code):([^\]\n]*)\]?/g)) {
    const { index } = m;
    const [raw, kind, inside = ''] = m;
    const before = body.slice(0, index).trimEnd();
    const bold = BOLD.exec(before);
    const quote = QUOTED.exec(before);
    const written = bold?.[1] ?? quote?.[1] ?? quote?.[2];
    const text = written === undefined ? null : unescapeMarkdown(written);
    const quoted = bold === null && quote !== null;
    const code = /^([^\s:,]+):(\d+)(?:[-–](\d+))?$/.exec(inside);
    if (!raw.endsWith(']')) malformed.push({ index, raw });
    else if (kind === 'ref' && /^[^\s,:]+$/.test(inside))
      citations.push({ kind: 'ref', id: inside.normalize('NFC'), index, raw, text, quoted });
    else if (kind === 'code' && code?.[1] !== undefined) {
      const line = Number(code[2]);
      const end = Number(code[3] ?? code[2]);
      if (line >= 1 && end >= line)
        citations.push({ kind: 'code', file: code[1], line, end, index, raw, text, quoted });
      else malformed.push({ index, raw });
    } else malformed.push({ index, raw });
  }
  return { citations, malformed };
}

KbFrontmatter.register(schemaRegistry, {
  id: 'kb-frontmatter',
  description: 'KB section frontmatter',
});
FaqFrontmatter.register(schemaRegistry, {
  id: 'faq-frontmatter',
  description: 'FAQ frontmatter',
});
