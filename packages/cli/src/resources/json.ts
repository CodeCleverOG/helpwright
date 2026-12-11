/**
 * A JSON reader that keeps the line of every value and object key, which `JSON.parse` drops.
 * Translation files (`.arb`, i18n JSON) need it: a string's source is the line of its key.
 */
import { invalidResource, lineCounter } from './errors.ts';

export type JsonNode =
  | { type: 'object'; line: number; entries: JsonEntry[] }
  | { type: 'array'; line: number; items: JsonNode[] }
  | { type: 'value'; line: number; value: string | number | boolean | null };

/** One object member. A key written twice keeps both entries; readers decide (last one wins). */
export interface JsonEntry {
  key: string;
  line: number;
  value: JsonNode;
}

const NUMBER_RE = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
// JSON strings can't hold raw control characters (U+0000–U+001F).
// eslint-disable-next-line no-control-regex
const STRING_RE = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
const MAX_DEPTH = 512;

/** Parses `text` (the content of `file`, used in errors). Throws `invalid_resource` with a line. */
export function parseJson(text: string, file: string): JsonNode {
  const lineOf = lineCounter(text);
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;

  const fail = (reason: string): never => {
    throw invalidResource(file, lineOf(Math.min(i, text.length)), `invalid JSON: ${reason}`);
  };
  const ws = () => {
    while (i < text.length && ' \t\n\r'.includes(text[i] ?? '')) i++;
  };
  const token = (re: RegExp): string | null => {
    re.lastIndex = i;
    const m = re.exec(text);
    if (m === null) return null;
    i += m[0].length;
    return m[0];
  };
  const string = (): string => {
    const raw = token(STRING_RE);
    if (raw === null) {
      fail(
        text[i] === '"'
          ? 'unclosed string, a line break in it, or a bad escape'
          : 'expected a string',
      );
    }
    return JSON.parse(raw as string) as string;
  };

  const value = (depth: number): JsonNode => {
    if (depth > MAX_DEPTH) fail('nested too deeply');
    ws();
    const line = lineOf(i);
    const c = text[i];
    if (c === '{') {
      i++;
      const entries: JsonEntry[] = [];
      ws();
      if (text[i] === '}') {
        i++;
        return { type: 'object', line, entries };
      }
      for (;;) {
        ws();
        const keyLine = lineOf(i);
        const key = string();
        ws();
        if (text[i] !== ':') fail('expected ":"');
        i++;
        entries.push({ key, line: keyLine, value: value(depth + 1) });
        ws();
        if (text[i] === ',') {
          i++;
          continue;
        }
        if (text[i] === '}') {
          i++;
          return { type: 'object', line, entries };
        }
        fail('expected "," or "}"');
      }
    }
    if (c === '[') {
      i++;
      const items: JsonNode[] = [];
      ws();
      if (text[i] === ']') {
        i++;
        return { type: 'array', line, items };
      }
      for (;;) {
        items.push(value(depth + 1));
        ws();
        if (text[i] === ',') {
          i++;
          continue;
        }
        if (text[i] === ']') {
          i++;
          return { type: 'array', line, items };
        }
        fail('expected "," or "]"');
      }
    }
    if (c === '"') return { type: 'value', line, value: string() };
    for (const [word, v] of [
      ['true', true],
      ['false', false],
      ['null', null],
    ] as const) {
      if (text.startsWith(word, i)) {
        i += word.length;
        return { type: 'value', line, value: v };
      }
    }
    const num = token(NUMBER_RE);
    if (num !== null) return { type: 'value', line, value: Number(num) };
    return fail(i >= text.length ? 'unexpected end of file' : `unexpected "${c ?? ''}"`);
  };

  const root = value(0);
  ws();
  if (i < text.length) fail('unexpected text after the end');
  return root;
}
