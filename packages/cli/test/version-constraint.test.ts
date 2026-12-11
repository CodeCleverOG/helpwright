import { describe, expect, it } from 'vitest';
import { exactVersion, satisfies } from '../src/dart/version-constraint.ts';

describe('satisfies', () => {
  it.each([
    ['3.41.8', 'any', true],
    ['3.41.8', '3.41.8', true],
    ['3.41.8', '3.41.7', false],
    ['3.41.8', '>=3.41.7', true],
    ['3.41.8', '>=3.11.0 <4.0.0', true],
    ['4.0.0', '>=3.11.0 <4.0.0', false],
    ['3.11.5', '^3.11.0', true],
    ['3.12.0', '^3.11.0', true],
    ['4.0.0', '^3.11.0', false],
    ['3.10.9', '^3.11.0', false],
    ['0.2.9', '^0.2.3', true],
    ['0.3.0', '^0.2.3', false],
    ['0.0.4', '^0.0.3', false],
    ['3.12.0-1.0.dev', '>=3.12.0', false],
    ['3.12.0-1.0.dev', '>=3.11.0 <4.0.0', true],
    ['3.12.0', '>3.11.0 <=3.12.0', true],
  ])('%s against "%s" → %s', (version, constraint, expected) => {
    expect(satisfies(version, constraint)).toBe(expected);
  });

  it.each([['3.41'], ['>=x'], [''], ['~3.0.0']])('returns null for unparseable "%s"', (c) => {
    expect(satisfies('3.41.8', c)).toBeNull();
  });

  it('returns null for an unparseable version', () => {
    expect(satisfies('main', '>=3.0.0')).toBeNull();
  });
});

describe('exactVersion', () => {
  it('recognizes exact pins only', () => {
    expect(exactVersion('3.41.7')).toBe('3.41.7');
    expect(exactVersion(' 3.41.7 ')).toBe('3.41.7');
    expect(exactVersion('>=3.41.7')).toBeNull();
    expect(exactVersion('^3.41.7')).toBeNull();
  });
});
