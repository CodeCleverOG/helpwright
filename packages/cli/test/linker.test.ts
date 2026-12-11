import type { Ncm } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import type { CodeEdge } from '../src/engine/code-index.ts';
import { linkPaths } from '../src/engine/linker.ts';
import { foldUnchanged, unchanged } from '../src/engine/values.ts';

const edge = (kind: CodeEdge['kind'], from: string, to: string, line: number): CodeEdge => ({
  kind,
  from,
  to,
  file: 'lib/app.dart',
  line,
});

describe('unchanged text', () => {
  const message: Ncm = { t: 'expr', source: 'message', param: 'message' };
  const trim: Ncm = {
    t: 'invoke',
    symbol: 'app#trim',
    decl: null,
    span: { file: 'lib/toast.dart', line: 4 },
    args: { m: message },
  };
  const test: Ncm = {
    t: 'conditional',
    source: 'isTrimmed',
    span: { file: 'lib/toast.dart', line: 3 },
    cond: { op: 'test', value: { t: 'expr', source: 'isTrimmed' } },
    then: trim,
    else: message,
  };

  it('keeps the branch that hands the value on', () => {
    expect(unchanged(test)).toBe(message);
    const saved: Ncm = { t: 'literal', value: 'Could not save' };
    const bound: Ncm = {
      ...test,
      then: { ...trim, args: { m: saved } },
      else: saved,
    };
    expect(foldUnchanged(bound)).toBe(saved);
  });

  it('leaves two real texts alone', () => {
    const both: Ncm = {
      t: 'conditional',
      source: 'flag',
      span: { file: 'lib/toast.dart', line: 1 },
      cond: { op: 'test', value: { t: 'expr', source: 'flag' } },
      then: { t: 'literal', value: 'Keep' },
      else: { t: 'literal', value: 'Drop' },
    };
    expect(unchanged(both)).toBeUndefined();
    expect(foldUnchanged(both)).toBe(both);
  });
});

describe('link paths', () => {
  const reached = new Map<string, string[]>([['HomeScreen.build', ['home']]]);

  it('stops at a call the walk entered', () => {
    const edges = [edge('call', 'HomeScreen.build', 'showErrorToast', 12)];
    expect(linkPaths('showErrorToast', edges, reached)).toEqual([
      {
        trigger: 'HomeScreen.build',
        screens: ['home'],
        entry: 'HomeScreen.build',
        at: { file: 'lib/app.dart', line: 12 },
        kind: 'call',
      },
    ]);
  });

  it('follows a tear-off written in a walked declaration, and not one that is not', () => {
    const edges = [
      edge('call', '_sync', 'showErrorToast', 8),
      edge('tear_off', 'HomeScreen.build', '_sync', 20),
      edge('tear_off', 'nobody', 'showErrorToast', 3),
    ];
    expect(linkPaths('showErrorToast', edges, reached)).toEqual([
      {
        trigger: 'HomeScreen.build',
        screens: ['home'],
        entry: '_sync',
        kind: 'tear_off',
      },
    ]);
  });

  it('returns each proven caller', () => {
    const edges = [
      edge('call', 'HomeScreen.build', 'showCustomDialog', 10),
      edge('call', 'HomeScreen.build', 'showCustomDialog', 18),
    ];
    expect(linkPaths('showCustomDialog', edges, reached).map((step) => step.at?.line)).toEqual([
      10, 18,
    ]);
  });

  it('does not treat an override as a call', () => {
    const edges = [edge('override', 'HomeScreen.build', 'show', 4)];
    expect(linkPaths('show', edges, reached)).toEqual([]);
  });
});
