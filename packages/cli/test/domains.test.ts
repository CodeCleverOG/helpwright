import type { Cond, Ncm } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import { constIdentity, fieldEquality, testsHold } from '../src/engine/domains.ts';
import type { When } from '../src/profiles/path.ts';

const lit = (value: string | number): Ncm => ({ t: 'literal', value });
const field = (symbol: string): Ncm => ({ t: 'expr', source: symbol, symbol });
const eq = (left: Ncm, right: Ncm): Cond => ({ op: 'eq', left, right });
const when = (cond: Cond, holds: boolean): When => ({
  cond,
  source: 'test',
  holds,
  span: { file: 'lib/a.dart', line: 1 },
});

/** Enough of constantCond for literals. */
function known(cond: Cond): boolean | undefined {
  if (cond.op !== 'eq') return undefined;
  const value = (n: Ncm) =>
    n.t === 'literal'
      ? n.value
      : n.t === 'const' && n.value.t === 'literal'
        ? n.value.value
        : undefined;
  const [l, r] = [value(cond.left), value(cond.right)];
  if (l === undefined || r === undefined) return undefined;
  return l === r;
}

describe('value domains', () => {
  it('reads a field equality from either side', () => {
    const page = field('app#_State._page');
    expect(fieldEquality(eq(page, lit('About')), true)?.field).toBe('app#_State._page');
    expect(constIdentity(fieldEquality(eq(lit('About'), page), true)?.value ?? lit(0))).toBe(
      constIdentity(lit('About')),
    );
    expect(fieldEquality(eq(page, lit('About')), false)).toBeUndefined();
  });

  it('drops a view the written value rules out and keeps one it does not settle', () => {
    const kind = field('app#_State._drawer');
    const maps = when(eq(kind, lit('maps')), true);
    const waypoints = when(eq(kind, lit('waypoints')), true);
    const bound = new Map<string, Ncm>([['app#_State._drawer', lit('maps')]]);
    expect(testsHold([maps], bound, known)).toBe('yes');
    expect(testsHold([waypoints], bound, known)).toBe('no');
    expect(testsHold([maps], new Map(), known)).toBe('maybe');
  });
});
