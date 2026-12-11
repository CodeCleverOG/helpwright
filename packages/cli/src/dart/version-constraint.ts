/**
 * Checks a version against a pub version constraint (`any`, `3.41.7`, `^3.4.0`,
 * `'>=3.11.0 <4.0.0'`). Used to tell whether the installed SDK satisfies `environment:`.
 * Pre-release tags (`3.12.0-1.0.dev`) sort before the release, as in pub.
 */

type Version = [number, number, number, string];

function parseVersion(text: string): Version | null {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(text.trim());
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] ?? ''];
}

function compare(a: Version, b: Version): number {
  for (let i = 0; i < 3; i++) {
    const d = (a[i] as number) - (b[i] as number);
    if (d !== 0) return Math.sign(d);
  }
  if (a[3] === b[3]) return 0;
  if (a[3] === '') return 1;
  if (b[3] === '') return -1;
  return a[3] < b[3] ? -1 : 1;
}

/** `^1.2.3` allows `<2.0.0`; `^0.2.3` allows `<0.3.0` (pub's caret rule). */
function caretUpper([major, minor, patch]: Version): Version {
  if (major > 0) return [major + 1, 0, 0, ''];
  if (minor > 0) return [0, minor + 1, 0, ''];
  return [0, 0, patch + 1, ''];
}

/**
 * True when `version` satisfies `constraint`, false when it doesn't, and null when either can't
 * be parsed (the caller then skips the check rather than guess).
 */
export function satisfies(version: string, constraint: string): boolean | null {
  const v = parseVersion(version);
  if (!v) return null;
  const text = constraint.trim();
  if (text === 'any') return true;
  const parts = text.split(/\s+/).filter((p) => p !== '');
  if (parts.length === 0) return null;
  for (const part of parts) {
    const m = /^(\^|>=|<=|>|<)?(.+)$/.exec(part);
    const bound = m?.[2] === undefined ? null : parseVersion(m[2]);
    if (!m || !bound) return null;
    const c = compare(v, bound);
    const ok = {
      '^': c >= 0 && compare(v, caretUpper(bound)) < 0,
      '>=': c >= 0,
      '<=': c <= 0,
      '>': c > 0,
      '<': c < 0,
      '': c === 0,
    }[m[1] ?? ''];
    if (ok !== true) return false;
  }
  return true;
}

/** The version when `constraint` pins one exact version (`3.41.7`), else null. */
export function exactVersion(constraint: string): string | null {
  const text = constraint.trim();
  return parseVersion(text) ? text : null;
}

/**
 * The SDK constraint as Dart 3 reads it: an upper bound of `<3.0.0` (written, or from `^2.x`) with
 * a lower bound of 2.12.0 or more counts as `<4.0.0` (null safety made those packages Dart 3
 * compatible): `>=2.18.2 <3.0.0` resolves on Dart 3.11.
 */
export function dartSdkConstraint(constraint: string): string {
  const parts = constraint.trim().split(/\s+/);
  const caret = parts.length === 1 ? /^\^(2\.(\d+)\.\d+)$/.exec(parts[0] ?? '') : null;
  if (caret && Number(caret[2]) >= 12) return `>=${caret[1]} <4.0.0`;
  const lower = parts.map((p) => /^>=2\.(\d+)\.\d+$/.exec(p)).find((m) => m);
  if (lower && Number(lower[1]) >= 12 && parts.includes('<3.0.0'))
    return parts.map((p) => (p === '<3.0.0' ? '<4.0.0' : p)).join(' ');
  return constraint;
}
