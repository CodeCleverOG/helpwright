import { describe, expect, it } from 'vitest';
import {
  appSymbol,
  nameOf,
  ownerSymbol,
  shortSymbol,
  symbolPackage,
} from '../src/engine/symbols.ts';

describe('symbol ids', () => {
  const plain = 'my_app#Card.build';
  const repeated = 'my_app/pages/history/view#Card.build';

  it('reads the package of plain, repeated and SDK ids', () => {
    expect(symbolPackage(plain)).toBe('my_app');
    expect(symbolPackage(repeated)).toBe('my_app');
    expect(symbolPackage('dart:core#String')).toBe('dart:core');
    expect(symbolPackage('flutter#Navigator.push')).toBe('flutter');
  });

  it('drops and restores the package, keeping the file of a repeated name', () => {
    expect(shortSymbol(plain)).toBe('Card.build');
    expect(shortSymbol(repeated)).toBe('pages/history/view#Card.build');
    expect(shortSymbol('main')).toBe('main');
    expect(appSymbol('my_app', shortSymbol(plain))).toBe(plain);
    expect(appSymbol('my_app', shortSymbol(repeated))).toBe(repeated);
  });

  it('finds the container and the name, never splitting inside the file part', () => {
    expect(ownerSymbol(repeated)).toBe('my_app/pages/history/view#Card');
    expect(ownerSymbol(shortSymbol(repeated))).toBe('pages/history/view#Card');
    expect(ownerSymbol('my_app#Card')).toBe('my_app#Card');
    expect(ownerSymbol('Card.build')).toBe('Card');
    expect(nameOf(repeated)).toBe('build');
    expect(nameOf('my_app/pages/view#_Card')).toBe('_Card');
    expect(nameOf('Card')).toBe('Card');
  });
});
