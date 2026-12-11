/**
 * Articles: the frontmatter of `.helpwright/content/<type>/<id>.md` and the placeholder
 * grammar used in its text.
 *
 * Placeholders put UI text into articles by reference, so it is always the app's real text in
 * every locale: `{label:<id>}` (action, field, setting, nav section), `{title:<screen id>}`,
 * `{text:<message or validation id>}`. Any other `{word:…}` is an error; other braces are text.
 *
 * Portability: articles only reference artifact nodes, so they are stack-independent.
 */
import * as z from 'zod';
import { Hash, Platform, Reviewed, VersionRange, schemaRegistry } from './common.ts';
import { NodeId, type NodeKind, kindOfId } from './artifacts.ts';

export const ARTICLE_TYPES = [
  'feature',
  'task',
  'troubleshooting',
  'reference',
  'concept',
  'whats_new',
] as const;
export const ArticleType = z.enum(ARTICLE_TYPES);
export type ArticleType = z.infer<typeof ArticleType>;

const SLUG = String.raw`[\p{Ll}\p{Lo}\p{N}]+(?:-[\p{Ll}\p{Lo}\p{N}]+)*`;

/** `<type>.<kebab-slug>`: `task.reset-password`. */
export const ArticleId = z
  .string()
  .regex(
    new RegExp(`^(?:${ARTICLE_TYPES.join('|')})\\.${SLUG}$`, 'u'),
    'expected <type>.<lowercase-kebab-slug>',
  );

// ── Placeholders ─────────────────────────────────────────────────────────────────────────────

/** Which node kinds each placeholder kind may point at. */
export const PLACEHOLDER_TARGETS = {
  label: ['action', 'field', 'setting', 'nav_section'],
  title: ['screen'],
  text: ['message', 'validation'],
} as const satisfies Record<string, readonly NodeKind[]>;
export type PlaceholderKind = keyof typeof PLACEHOLDER_TARGETS;

export interface Placeholder {
  kind: PlaceholderKind;
  id: string;
  /** Offset of the opening `{` in the text. */
  index: number;
  /** The full placeholder text, e.g. `{label:action.login.submit}`. */
  raw: string;
}

/** Finds every placeholder in `text`, plus an error for each malformed one. */
export function parsePlaceholders(text: string): { placeholders: Placeholder[]; errors: string[] } {
  const placeholders: Placeholder[] = [];
  const errors: string[] = [];
  for (const m of text.matchAll(/\{([a-z_]+):([^{}]*)\}/g)) {
    const [raw, kind = '', id = ''] = m;
    if (!(kind in PLACEHOLDER_TARGETS)) {
      errors.push(`${raw}: unknown placeholder kind "${kind}" (expected label, title or text)`);
      continue;
    }
    const allowed: readonly NodeKind[] = PLACEHOLDER_TARGETS[kind as PlaceholderKind];
    const idKind = kindOfId(id);
    if (!NodeId.safeParse(id).success || idKind === undefined) {
      errors.push(`${raw}: "${id}" is not a node id`);
    } else if (!allowed.includes(idKind)) {
      errors.push(`${raw}: {${kind}:…} takes a ${allowed.join(' | ')} id, not a ${idKind} id`);
    } else {
      placeholders.push({ kind: kind as PlaceholderKind, id, index: m.index, raw });
    }
  }
  return { placeholders, errors };
}

/** Text that may contain placeholders; malformed placeholders are validation errors. */
const PlaceholderText = z
  .string()
  .min(1)
  .superRefine((text, ctx) => {
    for (const message of parsePlaceholders(text).errors) ctx.addIssue({ code: 'custom', message });
  });

// ── Frontmatter ──────────────────────────────────────────────────────────────────────────────

/** A artifact node an article relies on, with its hashes when the article was last written or approved. */
export const GroundedRef = z.strictObject({ ref: NodeId, meaning: Hash, text: Hash });

export const ArticleStep = z.strictObject({
  /** The instruction, in the customer's words, with placeholders for all UI text. */
  do: PlaceholderText,
  /** The artifact node this step is about, or null for an off-app step ("open the email"). */
  ref: NodeId.nullable(),
  /** What the user sees afterwards. */
  result: PlaceholderText.optional(),
});

export const ArticleFrontmatter = z
  .strictObject({
    id: ArticleId,
    type: ArticleType,
    title: z.string().min(1),
    summary: z.string().min(1),
    /** Content-layer grouping: a feature slug from `helpwright.yaml` or proposed by the writer. */
    feature: z
      .string()
      .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/)
      .optional(),
    /** How customers would ask for this, in their words. Drives chatbot retrieval. */
    questions: z.array(z.string().min(1)).min(1),
    keywords: z.array(z.string().min(1)).default([]),
    /** User traits the article is for, e.g. `{ auth: signed_out }`. Omitted = everyone. */
    audience: z.record(z.string().regex(/^[a-z0-9_]+$/), z.string().min(1)).optional(),
    /** Omitted = every platform the app runs on. */
    platforms: z.array(Platform).min(1).optional(),
    applies_to: VersionRange.optional(),
    deep_link: z.string().min(1).optional(),
    steps: z.array(ArticleStep).default([]),
    grounded_in: z.array(GroundedRef).default([]),
    status: z.enum(['draft', 'approved', 'stale', 'archived']),
    reviewed: Reviewed.optional(),
  })
  .superRefine((a, ctx) => {
    if (!a.id.startsWith(`${a.type}.`)) {
      ctx.addIssue({
        code: 'custom',
        message: `id must start with "${a.type}." to match type`,
        path: ['id'],
      });
    }
    if (a.type === 'task' && a.steps.length === 0) {
      ctx.addIssue({ code: 'custom', message: 'a task needs at least one step', path: ['steps'] });
    }
    if (a.status === 'approved' && a.reviewed === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'an approved article needs reviewed { by, at }',
        path: ['reviewed'],
      });
    }
    const seen = new Set<string>();
    a.grounded_in.forEach((g, i) => {
      if (seen.has(g.ref))
        ctx.addIssue({
          code: 'custom',
          message: `${g.ref} is listed twice`,
          path: ['grounded_in', i, 'ref'],
        });
      seen.add(g.ref);
    });
  });
export type ArticleFrontmatter = z.infer<typeof ArticleFrontmatter>;

ArticleFrontmatter.register(schemaRegistry, {
  id: 'article-frontmatter',
  description: 'Article frontmatter',
});
