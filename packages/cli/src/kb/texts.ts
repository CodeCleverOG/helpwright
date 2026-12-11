/** Comparing the UI text a section or FAQ writes with the artifacts and with the app's code. */
import type { Artifacts, ArtifactNode } from '@helpwright/core';

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Every text a fact shows in the default locale: what may be written right before its ref. */
export class FactTexts {
  private readonly nodes: Map<string, ArtifactNode>;
  private readonly locale: string;

  constructor(artifacts: Artifacts) {
    this.nodes = new Map(artifacts.nodes.map((n) => [n.id, n]));
    this.locale = artifacts.manifest.default_locale;
    for (const e of artifacts.edges) {
      const [screen, by] =
        e.type === 'navigates_to' ? [e.to, e.from] : e.type === 'reached_via' ? [e.from, e.to] : [];
      if (screen !== undefined && by !== undefined)
        this.opens.set(screen, (this.opens.get(screen) ?? new Set()).add(by));
    }
  }

  of(id: string): string[] {
    const n = this.nodes.get(id);
    return n ? this.texts([...this.stringIds(n), ...this.candidateIds(n)]) : [];
  }

  /** Whether the only thing that says this fact shows `written` is a candidate. */
  onlyCandidate(id: string, written: string): boolean {
    const n = this.nodes.get(id);
    if (!n || this.texts(this.stringIds(n)).some((t) => matchesText(written, t))) return false;
    return this.texts(this.candidateIds(n)).some((t) => matchesText(written, t));
  }

  /**
   * The facts that show exactly this text: what opens the screen `near`, first, then elements
   * users see, then bare strings.
   */
  with(text: string, near?: string): string[] {
    if (!this.byText) {
      this.byText = new Map();
      for (const id of [...this.nodes.keys()].sort())
        for (const t of this.of(id)) this.byText.set(t, [...(this.byText.get(t) ?? []), id]);
    }
    const rank = (id: string) =>
      near !== undefined && this.opens.get(near)?.has(id) ? 0 : id.startsWith('string.') ? 2 : 1;
    return [...(this.byText.get(text) ?? [])].sort((a, b) => rank(a) - rank(b));
  }

  private byText: Map<string, string[]> | null = null;
  /** Screen → the actions and nav sections that open it. */
  private readonly opens = new Map<string, Set<string>>();

  private string(id: string | null | undefined): string | null {
    const s = id == null ? undefined : this.nodes.get(id);
    if (s?.kind !== 'string') return null;
    return s.values[this.locale] ?? Object.values(s.values)[0] ?? null;
  }

  private texts(ids: readonly (string | null | undefined)[]): string[] {
    const all = ids.map((s) => this.string(s)).filter((t): t is string => t !== null);
    return [...new Set(all)];
  }

  /** Texts that may be a missing label. */
  private candidateIds(n: ArtifactNode): string[] {
    return n.kind === 'action' ? (n.unresolved ?? []).flatMap((u) => u.candidates ?? []) : [];
  }

  private stringIds(n: ArtifactNode): (string | null | undefined)[] {
    switch (n.kind) {
      case 'string':
        return [n.id];
      case 'screen':
        return [n.title, ...(n.texts ?? []).map((t) => t.text)];
      case 'action':
        return [
          n.label,
          ...(n.label_variants ?? []).map((v) => v.label),
          ...(n.effects ?? []).flatMap((e) => e.texts ?? []),
        ];
      case 'field':
        return [n.label, n.hint];
      case 'message':
        return [n.text, n.title];
      case 'validation':
        return [n.message];
      case 'setting':
      case 'nav_section':
        return [n.label];
      case 'permission':
        return [n.usage_description];
      default:
        return [];
    }
  }
}

/** The texts an ICU message can be: each branch of its plurals and selects, put in place. */
function icuVariants(text: string): string[] {
  const start = /\{\s*\w+\s*,\s*(?:plural|select|selectordinal)\s*,/.exec(text);
  if (!start) return [text];
  const branches: string[] = [];
  let depth = 1;
  let branch = -1;
  let i = start.index + start[0].length;
  for (; i < text.length && depth > 0; i++) {
    if (text[i] === '{' && ++depth === 2) branch = i + 1;
    if (text[i] === '}' && --depth === 1) branches.push(text.slice(branch, i));
  }
  if (depth > 0 || !branches.length) return [text];
  const [head, tail] = [text.slice(0, start.index), text.slice(i)];
  return branches.flatMap((b) => icuVariants(`${head}${b.replace(/#/g, '{n}')}${tail}`));
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whether `written` is the app's text: the same words, anything in place of a `{value}`. */
export function matchesText(written: string, text: string): boolean {
  const said = squash(written);
  return icuVariants(text).some((variant) => {
    const flat = squash(variant);
    if (said === flat) return true;
    if (!/\{[^{}]*\}/.test(flat)) return false;
    return new RegExp(
      `^${flat
        .split(/\{[^{}]*\}/)
        .map(escape)
        .join('.*')}$`,
      'u',
    ).test(said);
  });
}

/** Whether a quote is a part of the app's text, long enough to be recognized as it (3 words). */
export function quotesPart(written: string, text: string): boolean {
  const said = squash(written).replace(/^(?:…|\.\.\.)\s*|\s*(?:…|\.\.\.)$/g, '');
  const enough = said.split(' ').length >= 3 || /\p{Script=Han}.{5}/u.test(said);
  return enough && icuVariants(text).some((v) => squash(v).includes(said));
}

// ── Code ─────────────────────────────────────────────────────────────────────────────────────

/** A string literal (adjacent ones are one), with `{}` for each value put into it. */
export interface Literal {
  text: string;
  /** Its first and last line (1-based). */
  line: number;
  end: number;
}

const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', b: ' ', f: ' ', v: ' ' };

/** The string literals of Dart code, in order; comments and other code are left out. */
export function dartLiterals(code: string): Literal[] {
  const out: Literal[] = [];
  let i = 0;
  let line = 1;
  const at = (s: string) => code.startsWith(s, i);
  const step = () => {
    if (code[i++] === '\n') line++;
  };
  const skipTo = (end: string) => {
    while (i < code.length && !at(end)) step();
  };

  /** Code up to the brace that closes an interpolation, or to the end of the file. */
  const scan = (nested: boolean) => {
    let depth = 0;
    /** The literal just read, until anything but space follows it. */
    let last: Literal | null = null;
    while (i < code.length) {
      const c = code[i] ?? '';
      if (at('//')) skipTo('\n');
      else if (at('/*')) skipTo('*/');
      else if (
        c === "'" ||
        c === '"' ||
        (c === 'r' && /^r['"]/.test(code.slice(i, i + 2)) && !/\w/.test(code[i - 1] ?? ''))
      ) {
        const raw = c === 'r';
        if (raw) i++;
        const read = literal(raw);
        if (last) {
          last.text += read.text;
          last.end = read.end;
        } else {
          out.push(read);
          last = read;
        }
      } else {
        if (nested && c === '}' && depth-- === 0) return;
        if (c === '{') depth++;
        if (!/\s/.test(c)) last = null;
        step();
      }
    }
  };

  const literal = (raw: boolean): Literal => {
    const one = code[i] ?? '';
    const quote = at(one.repeat(3)) ? one.repeat(3) : one;
    const start = line;
    let text = '';
    i += quote.length;
    while (i < code.length && !at(quote)) {
      const c = code[i] ?? '';
      if (c === '\n' && quote.length === 1) break; // not closed on its line: broken code
      if (!raw && c === '\\') {
        i++;
        const next = code[i] ?? '';
        text += ESCAPES[next] ?? next;
        step();
      } else if (!raw && at('${')) {
        i += 2;
        text += '{}';
        scan(true);
        i++;
      } else if (!raw && c === '$' && /[A-Za-z_]/.test(code[i + 1] ?? '')) {
        i++;
        while (/\w/.test(code[i] ?? '')) i++;
        text += '{}';
      } else {
        text += c;
        step();
      }
    }
    if (at(quote)) i += quote.length;
    return { text, line: start, end: line };
  };

  scan(false);
  return out;
}

/** The texts of a file the app's code can show: string literals, or every line of other files. */
export function codeTexts(file: string, lines: readonly string[]): Literal[] {
  return file.endsWith('.dart')
    ? dartLiterals(lines.join('\n'))
    : lines.map((text, i) => ({ text, line: i + 1, end: i + 1 }));
}

/** The parts of a written text that must be in the code: what's between its `{values}`. */
const literalParts = (written: string) =>
  squash(written)
    .split(/\{[^{}]*\}|\.\.\.|…/)
    .map((p) => p.trim())
    .filter((p) => /[\p{L}\p{N}]/u.test(p));

/** How far from the cited lines the quoted text may be. */
export const NEAR_LINES = 5;

/**
 * Where code has a quoted text: `near` the cited lines, at another line of the file (`line`), or
 * nowhere in it (a text built at runtime or kept in another file).
 */
export function findInCode(
  texts: readonly Literal[],
  written: string,
  from: number,
  to: number,
): { at: 'near' } | { at: 'line'; line: number } | { at: 'none' } {
  const parts = literalParts(written);
  if (!parts.length) return { at: 'near' };
  const near = squash(
    texts
      .filter((t) => t.end >= from - NEAR_LINES && t.line <= to + NEAR_LINES)
      .map((t) => t.text)
      .join(' '),
  ).toLowerCase();
  // Near: the app may change the case (`toUpperCase()`). Elsewhere: only the very same words.
  if (parts.every((p) => near.includes(p.toLowerCase()))) return { at: 'near' };
  const whole = parts.map(
    (p) => new RegExp(`(?<![\\p{L}\\p{N}_])${escape(p)}(?![\\p{L}\\p{N}_])`, 'u'),
  );
  const found = texts
    .filter((t) => whole.every((re) => re.test(squash(t.text))))
    .map((t) => t.line)
    .sort((a, b) => Math.abs(a - from) - Math.abs(b - from))[0];
  return found === undefined ? { at: 'none' } : { at: 'line', line: found };
}
