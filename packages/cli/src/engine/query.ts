/**
 * What the extraction engine asks the analyzer (Code Query API), with every answer
 * kept for the scan: the engine asks the same questions many times (a wrapper used on ten
 * screens), and the helper's answers never change within one analysis.
 */
import { RPC_ERRORS, type CodeQueryResult, type Declaration, type Ncm } from '@helpwright/core';
import { HelperError, type Helper } from '../dart/helper.ts';

export type Call = CodeQueryResult<'calls'>['calls'][number];

export interface CodeQuery {
  files(): Promise<string[]>;
  declarations(file: string): Promise<Declaration[]>;
  /** The declaration of a symbol, or null when the analyzer doesn't know it. */
  resolve(symbol: string): Promise<Declaration | null>;
  uiTree(decl: string): Promise<Ncm | null>;
  constValue(decl: string): Promise<Ncm>;
  /** The calls a closure, function, method or class (its constructors) makes. */
  calls(handle: string): Promise<Call[]>;
  /** Where the strings written in a declaration go. */
  strings(decl: string): Promise<CodeQueryResult<'strings'>['strings']>;
  /** Declarations the analyzer couldn't read by their handle (reported as gaps). */
  readonly unread: readonly string[];
}

function memo<T>(fn: (key: string) => Promise<T>): (key: string) => Promise<T> {
  const cache = new Map<string, Promise<T>>();
  return (key) => {
    let hit = cache.get(key);
    if (hit === undefined) {
      hit = fn(key);
      cache.set(key, hit);
    }
    return hit;
  };
}

/**
 * A declaration the helper can't find by its handle (a member of one of several unnamed
 * extensions) is a gap in what can be read, not a reason to stop the scan: it reads as nothing.
 */
async function orGap<T>(
  answer: Promise<T>,
  nothing: T,
  unread: string[],
  handle: string,
): Promise<T> {
  try {
    return await answer;
  } catch (err) {
    if (err instanceof HelperError && err.rpcCode === RPC_ERRORS.unknown_decl) {
      unread.push(handle);
      return nothing;
    }
    throw err;
  }
}

/** The live helper, with every answer cached. */
export function helperQuery(helper: Helper): CodeQuery {
  const unread: string[] = [];
  return {
    unread,
    files: async () => (await helper.request('files', {})).files,
    declarations: memo(
      async (file) => (await helper.request('declarations', { file })).declarations,
    ),
    resolve: memo(async (symbol) => (await helper.request('resolve', { symbol })).declaration),
    uiTree: memo((decl) =>
      orGap(
        helper.request('uiTree', { decl }).then((r) => r.tree),
        null,
        unread,
        decl,
      ),
    ),
    constValue: memo(async (decl) => (await helper.request('constValue', { decl })).value),
    calls: memo((closure) =>
      orGap(
        helper.request('calls', { closure }).then((r) => r.calls),
        [],
        unread,
        closure,
      ),
    ),
    strings: memo((decl) =>
      orGap(
        helper.request('strings', { decl }).then((r) => r.strings),
        [],
        unread,
        decl,
      ),
    ),
  };
}
