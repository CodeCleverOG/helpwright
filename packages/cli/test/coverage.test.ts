/**
 * Coverage counts and the gaps they come from, without a Flutter app: the walk's
 * places are handed in.
 */
import { describe, expect, it } from 'vitest';
import { cover, type CoveragePlace } from '../src/engine/coverage.ts';
import type { InventoryItem } from '../src/engine/inventory.ts';

const place = (
  file: string,
  line: number,
  symbol: string,
  screens: string[],
  texts: string[] = [],
): CoveragePlace => ({ file, line, symbol, texts, screens });

const item = (over: Partial<InventoryItem> & Pick<InventoryItem, 'kind'>): InventoryItem => ({
  file: 'lib/a.dart',
  line: 1,
  symbol: 'A.build',
  texts: [],
  ...over,
});

describe('coverage', () => {
  it('explains a text the walk entered, and links it when the screen has a path', () => {
    const result = cover({
      items: [
        item({ kind: 'text', line: 4, texts: ['Home'] }),
        item({ kind: 'text', file: 'lib/orphan.dart', line: 3, symbol: 'Old.build', texts: [] }),
        item({
          kind: 'dialog',
          file: 'lib/u.dart',
          line: 5,
          symbol: 'showGoodbye',
          texts: ['Goodbye'],
        }),
        item({
          kind: 'string',
          file: 'lib/q.dart',
          line: 2,
          symbol: 'Quiz.questions',
          texts: ['What is 2 + 2?'],
          use: 'not_explained',
        }),
        item({
          kind: 'string',
          file: 'lib/q.dart',
          line: 2,
          symbol: 'Quiz.questions',
          texts: ['What is 3 + 3?'],
          use: 'not_explained',
        }),
        item({ kind: 'string', line: 4, texts: ['Home'], use: 'shown' }),
        item({
          kind: 'string',
          file: 'lib/s.dart',
          line: 8,
          symbol: 'prepare',
          texts: ['loading'],
          use: 'not_ui',
          reasons: ['log'],
        }),
      ],
      places: [place('lib/a.dart', 4, 'A.build', ['screen.home'], ['Home'])],
      reached: [
        { symbol: 'A.build', screens: ['screen.home'] },
        { symbol: 'Old.build', screens: ['screen.old'] },
      ],
      excluded: ['SettingsScreen', 'SettingsScreen.build'],
      declarations: [
        { symbol: 'A.build', kind: 'method', file: 'lib/a.dart', line: 2 },
        { symbol: 'A', kind: 'class', file: 'lib/a.dart', line: 1 },
        { symbol: 'Old.build', kind: 'method', file: 'lib/orphan.dart', line: 2 },
        { symbol: 'showGoodbye', kind: 'function', file: 'lib/u.dart', line: 3 },
        { symbol: 'Quiz', kind: 'class', file: 'lib/q.dart', line: 1 },
        { symbol: 'Quiz.questions', kind: 'field', file: 'lib/q.dart', line: 2 },
        { symbol: 'SettingsScreen.build', kind: 'method', file: 'lib/s.dart', line: 4 },
        { symbol: 'neverCalled', kind: 'function', file: 'lib/logic.dart', line: 9 },
      ],
      orphans: ['screen.old'],
    });

    expect(result.stats).toEqual({
      ui: { total: 3, explained: 2, linked: 1 },
      strings: { shown: 1, not_ui: 1, not_explained: 2, reasons: { log: 1 } },
    });
    expect(result.gaps).toEqual([
      {
        kind: 'unreached_ui',
        detail: 'dialog',
        symbol: 'showGoodbye',
        texts: ['Goodbye'],
        file: 'lib/u.dart',
        line: 5,
      },
      {
        kind: 'unexplained_string',
        detail: 'string',
        symbol: 'Quiz.questions',
        texts: ['What is 2 + 2?'],
        file: 'lib/q.dart',
        line: 2,
      },
      {
        kind: 'unexplained_string',
        detail: 'string',
        symbol: 'Quiz.questions',
        texts: ['What is 3 + 3?'],
        file: 'lib/q.dart',
        line: 2,
      },
      {
        kind: 'unreached_declaration',
        detail: 'function',
        symbol: 'showGoodbye',
        file: 'lib/u.dart',
        line: 3,
      },
      {
        kind: 'unreached_declaration',
        detail: 'class',
        symbol: 'Quiz',
        file: 'lib/q.dart',
        line: 1,
      },
      {
        kind: 'unreached_declaration',
        detail: 'field',
        symbol: 'Quiz.questions',
        file: 'lib/q.dart',
        line: 2,
      },
      {
        kind: 'unreached_declaration',
        detail: 'function',
        symbol: 'neverCalled',
        file: 'lib/logic.dart',
        line: 9,
      },
    ]);
  });

  it('explains a sheet whose call is a fact, and keeps a not-UI string off the gap list', () => {
    const result = cover({
      items: [
        item({
          kind: 'sheet',
          file: 'lib/pin.dart',
          line: 10,
          symbol: 'PinSheet.show',
          texts: ['Pinned'],
        }),
        item({
          kind: 'string',
          file: 'lib/s.dart',
          line: 1,
          symbol: 'prepare',
          texts: ['https://example.com'],
          use: 'not_ui',
          reasons: ['url'],
        }),
      ],
      places: [place('lib/pin.dart', 10, 'PinSheet.show', ['screen.home'])],
      reached: [{ symbol: 'PinSheet.show', screens: ['screen.home'] }],
      excluded: [],
      declarations: [
        { symbol: 'PinSheet', kind: 'class', file: 'lib/pin.dart', line: 1 },
        { symbol: 'PinSheet.show', kind: 'method', file: 'lib/pin.dart', line: 4 },
      ],
      orphans: [],
    });
    expect(result.stats.ui).toEqual({ total: 1, explained: 1, linked: 1 });
    expect(result.stats.strings).toEqual({
      shown: 0,
      not_ui: 1,
      not_explained: 0,
      reasons: { url: 1 },
    });
    expect(result.gaps).toEqual([]);
  });

  it('never makes a gap of a declaration in a generated file', () => {
    const result = cover({
      items: [],
      places: [],
      reached: [],
      excluded: [],
      declarations: [
        {
          symbol: 'AppLocalizationsEn',
          kind: 'class',
          file: 'lib/l10n/app_localizations_en.dart',
          line: 3,
        },
        { symbol: 'Old', kind: 'class', file: 'lib/old.dart', line: 1 },
      ],
      orphans: [],
      generated: ['lib/l10n/app_localizations_en.dart'],
    });
    expect(result.gaps.map((g) => g.symbol)).toEqual(['Old']);
  });
});
