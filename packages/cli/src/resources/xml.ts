/**
 * A small XML reader for platform files (`Info.plist`, `*.entitlements`, `AndroidManifest.xml`).
 * It keeps the line of every element, which a fact's source needs. It handles what these files hold:
 * the prolog, a DOCTYPE, comments, processing instructions, CDATA, attributes and the five named
 * entities plus character references. It does not validate against a DTD or resolve namespaces
 * (`android:name` stays one attribute name).
 */
import { invalidResource, lineCounter } from './errors.ts';

export interface XmlElement {
  name: string;
  attrs: Record<string, string>;
  /** Child elements, in order. */
  children: XmlElement[];
  /** The element's own text (CDATA included), outside its children. */
  text: string;
  line: number;
}

const NAME_RE = /[\p{L}_:][\p{L}\p{N}_:.-]*/uy;
const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const MAX_DEPTH = 512;

/** Parses `text` (the content of `file`, used in errors) and returns the root element. */
export function parseXml(text: string, file: string): XmlElement {
  const lineOf = lineCounter(text);
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;

  const fail = (reason: string, at = i): never => {
    throw invalidResource(file, lineOf(Math.min(at, text.length)), `invalid XML: ${reason}`);
  };
  const ws = () => {
    while (i < text.length && ' \t\n\r'.includes(text[i] ?? '')) i++;
  };
  const skipPast = (end: string, what: string) => {
    const at = text.indexOf(end, i);
    if (at < 0) fail(`unclosed ${what}`);
    i = at + end.length;
  };
  const name = (): string => {
    NAME_RE.lastIndex = i;
    const m = NAME_RE.exec(text);
    if (m === null) return fail('expected a name');
    i += m[0].length;
    return m[0];
  };
  const decode = (raw: string, at: number): string =>
    raw.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);|&/g, (match, ref: string | undefined) => {
      if (ref === undefined) return fail('a bare "&" (write &amp;)', at);
      if (ref.startsWith('#')) {
        const code = ref[1] === 'x' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
        if (code > 0x10ffff) return fail(`invalid character reference ${match}`, at);
        return String.fromCodePoint(code);
      }
      return ENTITIES[ref] ?? fail(`unknown entity ${match}`, at);
    });

  /** Comments, processing instructions and the DOCTYPE, which carry nothing Helpwright reads. */
  const misc = (): boolean => {
    if (text.startsWith('<!--', i)) skipPast('-->', 'comment');
    else if (text.startsWith('<?', i)) skipPast('?>', 'processing instruction');
    else if (text.startsWith('<!DOCTYPE', i)) {
      // The DOCTYPE may hold an internal subset in [ … ].
      let depth = 0;
      for (; i < text.length; i++) {
        if (text[i] === '[') depth++;
        else if (text[i] === ']') depth--;
        else if (text[i] === '>' && depth === 0) break;
      }
      if (i >= text.length) fail('unclosed DOCTYPE');
      i++;
    } else return false;
    return true;
  };

  const element = (depth: number): XmlElement => {
    if (depth > MAX_DEPTH) fail('nested too deeply');
    const line = lineOf(i);
    i++; // <
    const tag = name();
    const attrs: Record<string, string> = {};
    for (;;) {
      ws();
      if (text.startsWith('/>', i)) {
        i += 2;
        return { name: tag, attrs, children: [], text: '', line };
      }
      if (text[i] === '>') {
        i++;
        break;
      }
      const attr = name();
      ws();
      if (text[i] !== '=') fail(`expected "=" after ${attr}`);
      i++;
      ws();
      const quote = text[i];
      if (quote !== '"' && quote !== "'") return fail(`expected a quoted value for ${attr}`);
      const end = text.indexOf(quote, i + 1);
      if (end < 0) fail(`unclosed value of ${attr}`);
      const raw = text.slice(i + 1, end);
      if (raw.includes('<')) fail(`"<" in the value of ${attr}`);
      if (attr in attrs) fail(`${attr} is written twice`);
      // Attribute values turn literal tabs and newlines into spaces (XML 1.0 §3.3.3).
      attrs[attr] = decode(raw.replace(/[\t\n\r]/g, ' '), i);
      i = end + 1;
    }
    const children: XmlElement[] = [];
    let content = '';
    for (;;) {
      if (i >= text.length) fail(`<${tag}> (line ${line}) is not closed`);
      if (text.startsWith('</', i)) {
        i += 2;
        const close = name();
        if (close !== tag) fail(`</${close}> closes <${tag}> (line ${line})`);
        ws();
        if (text[i] !== '>') fail('expected ">"');
        i++;
        return { name: tag, attrs, children, text: content, line };
      }
      if (text.startsWith('<![CDATA[', i)) {
        const start = i + 9;
        skipPast(']]>', 'CDATA section');
        content += text.slice(start, i - 3);
      } else if (misc()) {
        // skipped
      } else if (text[i] === '<') {
        children.push(element(depth + 1));
      } else {
        const start = i;
        const next = text.indexOf('<', i);
        i = next < 0 ? text.length : next;
        content += decode(text.slice(start, i), start);
      }
    }
  };

  for (;;) {
    ws();
    if (i >= text.length) return fail('no root element');
    if (misc()) continue;
    if (text[i] !== '<') return fail('text before the root element');
    const root = element(0);
    for (;;) {
      ws();
      if (i >= text.length) return root;
      if (!misc()) fail('content after the root element');
    }
  }
}
