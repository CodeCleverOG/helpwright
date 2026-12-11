/**
 * What happens to FAQs after they are written: `.helpwright/content.lock`, which records what
 * a person approved, and the JSON `helpwright export` builds for the app.
 */
import * as z from 'zod';
import { Hash, Locale, ReadableVersion, SCHEMA_VERSION, schemaRegistry } from './common.ts';
import { FAQ_KINDS, FaqId, type FaqKind } from './kb.ts';

const Text = z.string().min(1);

// ── content.lock ─────────────────────────────────────────────────────────────────────────────

/** A fact as it was when the FAQ was approved. */
export const LockedFact = z.strictObject({ ref: Text, meaning: Hash, text: Hash });
export type LockedFact = z.infer<typeof LockedFact>;

/**
 * Cited code lines and those around them, as they were. `hash` is of the lines' text, so moving
 * them is not a change.
 */
export const LockedCode = z
  .strictObject({ file: Text, line: z.int().min(1), end: z.int().min(1), hash: Hash })
  .refine((c) => c.end >= c.line, 'end is before line');
export type LockedCode = z.infer<typeof LockedCode>;

/** One approved FAQ, with the facts and code it cites itself (before 2026-11-26: its section's too). */
export const LockedFaq = z.strictObject({
  /** Hash of the approved file: any edit afterwards makes it a draft again. */
  file: Hash,
  facts: z.array(LockedFact),
  code: z.array(LockedCode),
  /**
   * The app's declarations its facts rest on, as `<file>#<name>`: every cited action's
   * `reaches`, every cited fact's source declaration, the declarations around its code lines.
   * Their fingerprints are the lock's `fingerprints`. Left out by locks written before code baselines.
   */
  code_deps: z.array(Text).optional(),
});
export type LockedFaq = z.infer<typeof LockedFaq>;

/** Written only by `helpwright approve`. Who approved and when is git's to say: same inputs, same file. */
export const ContentLock = z.strictObject({
  schema_version: ReadableVersion,
  /**
   * The git commit everything approved was as at: `helpwright diff` asks git what changed since.
   * Null outside git; left out by locks written before code baselines.
   */
  commit: z
    .string()
    .regex(/^[0-9a-f]{40,64}$/, 'expected a git commit')
    .nullable()
    .optional(),
  /**
   * The docs version: the app version the approved docs are for, without the build number
   * (`2.4.0`; null when the app manifest has none), and the revision within it, which goes up with
   * every approval that changes what is approved and starts again at 1 with a new app version.
   * Written by `helpwright approve`; left out by locks written before docs versions.
   */
  app_version: Text.nullable().optional(),
  docs_revision: z.int().min(1).optional(),
  faqs: z.record(FaqId, LockedFaq),
  /** The fingerprint of every `code_deps` entry as approved, each once. */
  fingerprints: z.record(Text, z.string().regex(/^[0-9a-f]{16}$/)).optional(),
});
export type ContentLock = z.infer<typeof ContentLock>;

// ── FAQ export ───────────────────────────────────────────────────────────────────────────────

export const ExportedFaq = z
  .strictObject({
    id: FaqId,
    kind: z.enum(Object.keys(FAQ_KINDS) as [FaqKind, ...FaqKind[]]),
    question: Text,
    /** Every way to ask it, the `question` first: what a search matches. */
    questions: z.array(Text).min(1),
    /** Markdown: numbered lists, bold UI text, and links to other FAQs by id (`[…](faq.sign_in)`). */
    answer_markdown: Text,
    /** The FAQs the answer links to. */
    related: z.array(FaqId),
  })
  .refine((f) => f.questions[0] === f.question, 'questions[0] must be the question');
export type ExportedFaq = z.infer<typeof ExportedFaq>;

/** The approved FAQs of one app, as its users read them. */
export const FaqExport = z
  .strictObject({
    schema_version: z.literal(SCHEMA_VERSION),
    app: Text,
    /** The docs version (`content.lock`): the app version they are for, without the build number. */
    app_version: Text.nullable(),
    docs_revision: z.int().min(1),
    locale: Locale,
    /** The git commit the FAQs were exported from, or null when they aren't committed as they are. */
    generated_from: z
      .string()
      .regex(/^[0-9a-f]{40,64}$/, 'expected a git commit')
      .nullable(),
    faqs: z.array(ExportedFaq).min(1),
  })
  .superRefine((e, ctx) => {
    const ids = new Set(e.faqs.map((f) => f.id));
    e.faqs.forEach((f, i) => {
      for (const id of f.related)
        if (!ids.has(id))
          ctx.addIssue({
            code: 'custom',
            message: `${id} is not in the export`,
            path: ['faqs', i, 'related'],
          });
    });
  });
export type FaqExport = z.infer<typeof FaqExport>;

// ── helpwright diff ────────────────────────────────────────────────────────────────────────────────

/** A declaration that changed: `<file>#<name>`, and its lines now (or before, when removed). */
const CodeChange = z.strictObject({
  symbol: Text,
  change: z.enum(['added', 'removed', 'changed']),
  lines: z.tuple([z.int().min(1), z.int().min(1)]),
});

/** What `helpwright diff --json` prints: what a code change made stale, for the agent. */
export const DiffReport = z.strictObject({
  base: z.strictObject({
    /** The commit compared with; null when none can be trusted (then `fallback`). */
    commit: z.string().nullable(),
    from: z.enum(['option', 'lock']).nullable(),
    /** No trusted base: compared with what `content.lock` says was approved. */
    fallback: z.boolean(),
  }),
  /** What this comparison can't see, in words. */
  notes: z.array(Text),
  counts: z.strictObject({
    files: z.int().min(0),
    code: z.strictObject({ added: z.int(), removed: z.int(), changed: z.int() }),
    facts: z.strictObject({ added: z.int(), removed: z.int(), meaning: z.int(), text: z.int() }),
  }),
  /** A cited fact or code line changed: rewrite. */
  stale: z.array(
    z.strictObject({
      id: Text,
      kind: z.enum(['kb', 'faq']),
      file: Text,
      reasons: z.array(Text).min(1),
      /** Code behind it that changed too, as for `check` (a stale item kept them hidden). */
      code: z.array(CodeChange),
      read: z.array(Text),
    }),
  ),
  /** Only code behind it changed: read the change, edit only if what users see or do changed. */
  check: z.array(
    z.strictObject({
      id: Text,
      kind: z.enum(['kb', 'faq']),
      file: Text,
      /** Why, besides `code`: a FAQ's section is stale or rests on changed code. */
      reasons: z.array(Text),
      code: z.array(CodeChange),
      read: z.array(Text),
    }),
  ),
  /** Facts added since the base that no section cites. */
  new: z.array(z.strictObject({ id: Text, screen: Text.nullable() })),
  /** A declaration more than 10 actions reach changed. */
  shared: z.array(CodeChange.extend({ actions: z.int().min(1), screens: z.array(Text) })),
  /** Changed code no fact or screen leads to. */
  unlinked: z.array(CodeChange),
  /**
   * A cited code line that only moved, or whose code was only reformatted: `helpwright validate --fix`
   * renumbers a pure move; `to` is null when reformatting split the line (renumber it by hand).
   */
  moved: z.array(
    z.strictObject({ doc: Text, file: Text, line: z.int().min(1), to: z.int().min(1).nullable() }),
  ),
  /** Files that don't parse, in either version. */
  not_read: z.array(z.strictObject({ file: Text, why: Text })),
});
export type DiffReport = z.infer<typeof DiffReport>;

DiffReport.register(schemaRegistry, {
  id: 'diff-report',
  description: 'What `helpwright diff --json` prints: the docs a code change made stale',
});
ContentLock.register(schemaRegistry, {
  id: 'content-lock',
  description: '.helpwright/content.lock: what a person approved',
});
FaqExport.register(schemaRegistry, {
  id: 'faq-export',
  description: 'The FAQs for the app, written by `helpwright export`',
});
