/**
 * Placeholders of a translated message. Messages are kept as written (ICU included), and the
 * artifacts list the names of their runtime values in `params`.
 */

/**
 * Names of the arguments in an ICU-style message, sorted: `Hi {name}` → `[name]`,
 * `{count, plural, =1{1 item} other{{count} items}}` → `[count]`. Branch text such as
 * `one{Item}` is text, not an argument. `{}` (easy_localization's positional argument) and
 * anything that isn't an argument are text.
 */
export function messageParams(message: string): string[] {
  const names = new Set<string>();
  let i = 0;

  const ident = (): string | null => {
    const m = /^\s*([\p{L}_][\p{L}\p{N}_]*)\s*/u.exec(message.slice(i));
    if (m === null) return null;
    i += m[0].length;
    return m[1] ?? null;
  };

  /** Message text until `}` (depth > 0) or the end. Stops on the closing `}` without eating it. */
  const text = (depth: number) => {
    while (i < message.length) {
      const c = message[i];
      if (c === '}' && depth > 0) return;
      if (c === '{') argument(depth);
      else i++;
    }
  };

  /** At `{`: `{name}`, `{name, type}`, `{name, type, style}` or `{name, plural|select, branches}`. */
  const argument = (depth: number) => {
    const open = i;
    i++;
    const name = ident();
    if (name !== null && message[i] === '}') {
      names.add(name);
      i++;
      return;
    }
    if (name !== null && message[i] === ',') {
      i++;
      const type = ident();
      if (type === 'plural' || type === 'select' || type === 'selectordinal') {
        if (message[i] === ',') i++;
        names.add(name);
        // Branches: `selector {message}`, until the closing `}`.
        while (i < message.length && message[i] !== '}') {
          const brace = message.indexOf('{', i);
          const close = message.indexOf('}', i);
          if (brace < 0 || (close >= 0 && close < brace)) {
            i = close < 0 ? message.length : close;
            break;
          }
          i = brace + 1;
          text(depth + 1);
          i++; // the branch's }
        }
        i++;
        return;
      }
      if (type !== null) {
        // `{amount, number, currency}`, `{date, date, yMd}`: skip to the closing brace.
        names.add(name);
        const close = message.indexOf('}', i);
        i = close < 0 ? message.length : close + 1;
        return;
      }
    }
    // Not an argument (`{}`, `{ 1 }`): plain text.
    i = open + 1;
  };

  text(0);
  return [...names].sort();
}
