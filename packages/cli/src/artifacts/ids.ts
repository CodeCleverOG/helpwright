/**
 * Artifact id building blocks (`fixtures/README.md` § Ids). Shared by the resource parsers
 * now and the engine later, so every part of Helpwright builds the same id from the same anchor.
 */

/**
 * Lowercase slug: runs of anything but letters and digits (any script) become `_`, trimmed.
 * `Forgot password?` → `forgot_password`, `Français` → `français`. Empty input → `_`.
 */
export function slug(text: string): string {
  const s = text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '');
  return s === '' ? '_' : s;
}

/**
 * `string.<l10n key>`: the key is kept as written, dots included (`string.home.title`). Characters
 * an id can't hold become `_`, so `string.Hello World` is `string.Hello_World`.
 */
export function stringKeyId(key: string): string {
  const segments = key
    .normalize('NFC')
    .split('.')
    .map((s) => s.replace(/[^\p{L}\p{N}_-]+/gu, '_') || '_');
  return `string.${segments.join('.')}`;
}

/** `string.lit.<slug>` for text written in code or a platform file. */
export function literalStringId(text: string): string {
  return `string.lit.${slug(text)}`;
}
