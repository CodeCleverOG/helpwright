/** Calls of filled function fields: replaced in widget trees, kept as calls in traces. */
import type { Invoke, Ncm } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import { bind, bindInvoke, type Bindings } from '../src/engine/values.ts';

const span = { file: 'lib/a.dart', line: 1 };
const shell: Ncm = { t: 'invoke', symbol: 'app#Shell', decl: 'd#Shell', args: {}, span };
const builder: Ncm = {
  t: 'closure',
  handle: 'closure:lib/b.dart:3:1',
  params: ['c'],
  returns: [shell],
};
const b: Bindings = { fields: new Map([['app#Gate.builder', builder]]), params: new Map() };
const call = (over: Partial<Invoke> = {}): Invoke => ({
  t: 'invoke',
  symbol: 'app#Gate.builder',
  decl: 'd#Gate.builder',
  receiver: { t: 'expr', source: 'widget', symbol: 'flutter#State.widget' },
  args: { 0: { t: 'expr', source: 'context', param: 'context' } },
  type: 'flutter#Widget',
  span,
  ...over,
});

describe('a call of a filled function field', () => {
  it('is what the function returns in a tree, with or without `widget.`', () => {
    expect(bind(call(), b)).toBe(shell);
    expect(bind(call({ receiver: undefined }), b)).toBe(shell);
  });

  it('stays a call when traced, and when the field is not bound or the receiver is another object', () => {
    expect(bindInvoke(call(), b).symbol).toBe('app#Gate.builder');
    expect(bind(call(), { fields: new Map(), params: new Map() })).toEqual(call());
    const other = call({ receiver: { t: 'expr', source: 'other', symbol: 'app#Other' } });
    expect((bind(other, b) as Invoke).symbol).toBe('app#Gate.builder');
  });

  it('is the function itself when it returns in several places', () => {
    const two: Ncm = { ...builder, returns: [shell, shell] };
    const b2: Bindings = { fields: new Map([['app#Gate.builder', two]]), params: new Map() };
    expect(bind(call(), b2)).toBe(two);
  });
});
