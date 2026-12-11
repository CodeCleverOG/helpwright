/**
 * `.helpwright/helpwright.yaml`: the project's own configuration. Written by
 * `helpwright init`, edited by the app's developers, committed to git.
 *
 * `roles` and `conditions` extend the built-in profile with the app's own symbols:
 * - A bare name (`AppButton`) means a declaration in the app's own package; `pkg#Name` is explicit.
 * - In a list, items starting with `+` are added to the profile's list; a list without `+`
 *   replaces it. Mixing both in one list is an error.
 *
 * Portability: nothing is Flutter-specific; `extends` names the framework profile.
 */
import * as z from 'zod';
import { IDENT_RE, Locale, PACKAGE_RE, RelativePath, schemaRegistry } from './common.ts';
import { nodeId } from './artifacts.ts';
import { parsePath, ruleSchemas } from './profile.ts';

const ConfigSymbol = z
  .string()
  .regex(
    new RegExp(`^\\+?(?:${PACKAGE_RE}#)?${IDENT_RE}(?:\\.${IDENT_RE})?$`),
    'expected Name, +Name, pkg#Name or +pkg#Name',
  );

const ConfigPath = z.string().superRefine((value, ctx) => {
  const parsed = parsePath(value.replace(/^\+/, ''));
  if (typeof parsed === 'string') ctx.addIssue({ code: 'custom', message: parsed });
});

const configRules = ruleSchemas(ConfigSymbol, ConfigPath);

/** Rejects lists that mix `+` additions with plain (replacing) items, anywhere in the value. */
function noMixedAdditions(value: unknown, ctx: z.RefinementCtx, path: PropertyKey[] = []): void {
  if (Array.isArray(value)) {
    const plus = value.filter((v) => typeof v === 'string' && v.startsWith('+')).length;
    if (plus > 0 && plus < value.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'mixes "+" additions with replacing items; use one or the other',
        path,
      });
    }
  } else if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) noMixedAdditions(v, ctx, [...path, k]);
  }
}

export const HelpwrightConfig = z
  .strictObject({
    /** The framework profile to start from, e.g. `flutter`. Detected when omitted. */
    extends: z
      .string()
      .regex(/^[a-z0-9_-]+$/)
      .optional(),
    /** App roots in a monorepo. Detected from manifests when omitted. */
    apps: z
      .array(
        z.strictObject({
          root: z.union([z.literal('.'), RelativePath]),
          extends: z
            .string()
            .regex(/^[a-z0-9_-]+$/)
            .optional(),
        }),
      )
      .min(1)
      .optional(),
    roles: configRules.roles.optional(),
    conditions: configRules.conditions.optional(),
    exclude: z
      .strictObject({
        /** Globs (relative to the app root) that are never analyzed nor put in the artifacts. */
        paths: z.array(z.string().min(1)).optional(),
        /** Screens left out of the artifacts: globs of files, or class names (`DevMenuScreen`). */
        screens: z.array(z.string().min(1)).optional(),
      })
      .optional(),
    /** Language of literal UI text in apps without l10n. */
    default_locale: Locale.default('en'),
    /** Named product areas: feature slug → screens (content layer). */
    features: z
      .record(z.string().regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/), z.array(nodeId('screen')).min(1))
      .optional(),
    build: z
      .strictObject({ on_stale: z.enum(['block', 'exclude']).default('block') })
      .default({ on_stale: 'block' }),
    /** Whether stale articles fail `helpwright check` (in CI). */
    check: z.enum(['warn', 'block']).default('warn'),
  })
  .superRefine((config, ctx) => {
    noMixedAdditions(config.roles, ctx, ['roles']);
    for (const [type, map] of Object.entries(config.conditions ?? {})) {
      for (const key of Object.keys(map ?? {})) {
        if (key.startsWith('+')) {
          ctx.addIssue({
            code: 'custom',
            message: 'condition symbols take no "+"',
            path: ['conditions', type, key],
          });
        }
      }
    }
  });
export type HelpwrightConfig = z.infer<typeof HelpwrightConfig>;

HelpwrightConfig.register(schemaRegistry, {
  id: 'helpwright-yaml',
  description: 'The project configuration .helpwright/helpwright.yaml',
});
