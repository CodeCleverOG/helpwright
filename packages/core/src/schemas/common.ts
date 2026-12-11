/**
 * Building blocks shared by every contract.
 *
 * The contracts are Zod schemas: TypeScript types are inferred from them, they validate data at
 * runtime with readable paths, and `pnpm schemas` exports them as JSON Schema into `schemas/v1/`
 * for other languages (the Dart helper) and for editor autocomplete.
 */
import * as z from 'zod';

/**
 * Version of every contract in this folder. Persisted documents carry it as `schema_version`.
 * 0 was the private beta; 1 is the first release, with the same shapes. A reader reads every
 * version up to its own (`ReadableVersion`) and writes its own; a newer file means a newer Helpwright.
 */
export const SCHEMA_VERSION = 1;

/** The `schema_version`s a reader of persisted documents accepts: its own and every older one. */
export const ReadableVersion = z.int().min(0).max(SCHEMA_VERSION);

/** Holds the schemas that are exported as JSON Schema files (one file per id). */
export const schemaRegistry = z.registry<{ id: string; description?: string }>();

/** Platforms an app can run on. Same list for every stack. */
export const Platform = z.enum(['android', 'ios', 'web', 'macos', 'windows', 'linux']);
export type Platform = z.infer<typeof Platform>;

/**
 * How a fact was found. A fixed label per method, never a probability:
 * `exact` matched a resolved symbol, `inferred` came from a generic rule (custom components),
 * `traced` was found through indirect links (state management).
 */
export const Confidence = z.enum(['exact', 'inferred', 'traced']);
export type Confidence = z.infer<typeof Confidence>;

/** Locale tag as used by resource files: `en`, `en_US`, `pt-BR`, `zh_Hant_TW`. */
export const Locale = z.string().regex(/^[a-z]{2,3}(?:[_-][A-Za-z0-9]{2,8})*$/, 'invalid locale');

/** A content hash: 8 lowercase hex characters. Location is never part of a hash. */
export const Hash = z.string().regex(/^[0-9a-f]{8}$/, 'expected 8 lowercase hex characters');

/** Calendar date `YYYY-MM-DD`. Kept as a string so YAML and JSON round-trip it unchanged. */
export const IsoDate = z.iso.date();

const isRelativePosix = (p: string) =>
  !p.startsWith('/') && !p.includes('\\') && !/(?:^|\/)\.\.?(?:\/|$)/.test(p) && !p.endsWith('/');

/** A POSIX path relative to a root: `lib/login_screen.dart`, `apps/mobile`. */
export const RelativePath = z
  .string()
  .min(1)
  .refine(
    isRelativePosix,
    'expected a relative POSIX path (no leading or trailing "/", no "\\", "." or "..")',
  );

/**
 * A file reference: a path relative to the app root (`lib/login_screen.dart`), or a URI for code
 * outside it (`package:flutter/src/material/app_bar.dart`). Never an absolute path, so the artifacts are
 * the same on every machine and clone path.
 */
export const FilePath = z
  .string()
  .min(1)
  .refine(
    (p) => /^[a-z][a-z0-9+.-]*:/.test(p) || isRelativePosix(p),
    'expected a relative POSIX path or a URI',
  );

/** Building blocks of symbol ids. The package part allows npm scopes (`@scope/pkg`) and `dart:io`. */
export const PACKAGE_RE = '[A-Za-z0-9_:.@/-]+';
export const IDENT_RE = String.raw`[A-Za-z_$][\w$]*`;

/**
 * A resolved symbol: `<package>#<Name>` or `<package>#<Container>.<member>`.
 * `package` is the package (or SDK library) that declares it, e.g. `flutter#ElevatedButton`,
 * `flutter#Navigator.push`, `dart:io#Platform.isIOS`, `go_router#GoRouterHelper.go`,
 * `my_app#PrimaryButton`. Named constructors are members: `flutter#ElevatedButton.icon`. A name that
 * two of the app's own files declare carries its file's path in the package, without `.dart` and
 * with any other `.` as `_`: `my_app/pages/history/view#AppBarWidget`.
 */
export const SymbolId = z
  .string()
  .regex(
    new RegExp(`^${PACKAGE_RE}#${IDENT_RE}(?:\\.${IDENT_RE})?$`),
    'expected <package>#<Name> or <package>#<Container>.<member>',
  );

/** Provenance of a artifact fact. */
export const Source = z.strictObject({
  file: FilePath,
  line: z.int().min(1),
  /** Human-readable declaration that contains the fact, e.g. `LoginScreen.build`. */
  symbol: z.string().min(1).optional(),
  /** Which analyzer and rule produced the fact, e.g. `dart/flutter/core:roles.button`. */
  extractor: z.string().min(1),
  confidence: Confidence,
});
export type Source = z.infer<typeof Source>;

/** Turns `a: X | X[]` into `X[]` at parse time, so consumers always see a list. */
export function oneOrMany<T extends z.ZodType>(item: T) {
  return z
    .union([item, z.array(item).min(1)])
    .transform((v) => (Array.isArray(v) ? v : [v]) as z.output<T>[]);
}

/** Semver range of app versions: `>=2.1.0`, `>=2.1.0 <3.0.0`, `^2.4.0`. */
export const VersionRange = z
  .string()
  .regex(
    /^(?:\^|~|>=|<=|>|<|=)?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?: (?:>=|<=|>|<|=)?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)*$/,
    'expected a version range like >=2.1.0 or >=2.1.0 <3.0.0',
  );

/** Who approved an article, and when. */
export const Reviewed = z.strictObject({ by: z.string().min(1), at: IsoDate });

/** One validation problem, with a readable path such as `steps[2].ref`. */
export interface Issue {
  path: string;
  message: string;
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; issues: Issue[] };

/** Validates `data` and returns either the parsed value or every issue with a readable path. */
export function validate<S extends z.ZodType>(
  schema: S,
  data: unknown,
): ValidationResult<z.output<S>> {
  const result = schema.safeParse(data);
  if (result.success) return { ok: true, value: result.data };
  return {
    ok: false,
    issues: result.error.issues.map((i) => ({ path: formatPath(i.path), message: i.message })),
  };
}

/** `['steps', 2, 'ref']` → `steps[2].ref`; the root is `(root)`. */
export function formatPath(path: readonly PropertyKey[]): string {
  let out = '';
  for (const key of path) {
    if (typeof key === 'number') out += `[${key}]`;
    else out += out === '' ? String(key) : `.${String(key)}`;
  }
  return out === '' ? '(root)' : out;
}
