/** slang's configuration and translation files: every way the three apps and slang's docs write them. */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadApp } from '../src/dart/detect.ts';
import { readAppResources } from '../src/resources/index.ts';
import {
  fileLocale,
  memberName,
  placeholders,
  readSlang,
  splitModifiers,
} from '../src/resources/slang.ts';
import { slangConfig, type SlangConfig } from '../src/dart/slang.ts';
import { tableStrings } from '../src/resources/strings.ts';
import { fakeApp, tempDir, write } from './fake-project.ts';

const config = (dir: string, over: Partial<SlangConfig> = {}): SlangConfig => ({
  inputDir: join(dir, 'lib/i18n'),
  pattern: '.i18n.json',
  baseLocale: 'en',
  keyCase: null,
  interpolation: 'braces',
  namespaces: false,
  outputFile: join(dir, 'lib/i18n/strings.g.dart'),
  outputName: 'strings.g.dart',
  ...over,
});

function app(dir: string) {
  const loaded = loadApp(dir, dir);
  if (!loaded) throw new Error('no app');
  return loaded;
}

const texts = (dir: string, c: SlangConfig): Record<string, Record<string, string>> =>
  Object.fromEntries(tableStrings(readSlang(c, dir).table).map((s) => [s.key ?? '', s.values]));

describe('slang configuration', () => {
  it('reads slang.yaml first, then build.yaml’s slang_build_runner options, then the defaults', () => {
    const own = slangConfig('/app', (name) =>
      name === 'slang.yaml'
        ? { input_directory: 'lib/i18n', input_file_pattern: '.i18n.yaml', key_case: 'snake' }
        : { targets: { $default: { builders: { slang_build_runner: { options: {} } } } } },
    );
    expect(own).toMatchObject({
      inputDir: '/app/lib/i18n',
      pattern: '.i18n.yaml',
      keyCase: 'snake',
    });

    const build = slangConfig('/app', (name) =>
      name === 'build.yaml'
        ? {
            targets: {
              $default: {
                builders: {
                  drift_dev: { options: { input_directory: 'wrong' } },
                  slang_build_runner: {
                    enabled: false, // the app runs `dart run slang` itself: still its options
                    options: {
                      base_locale: 'de',
                      input_directory: 'assets/i18n',
                      input_file_pattern: '.json',
                      string_interpolation: 'double_braces',
                      namespaces: true,
                    },
                  },
                },
              },
            },
          }
        : undefined,
    );
    expect(build).toEqual({
      inputDir: '/app/assets/i18n',
      pattern: '.json',
      baseLocale: 'de',
      keyCase: null,
      interpolation: 'double_braces',
      namespaces: true,
      outputFile: '/app/lib/gen/strings.g.dart', // input outside lib/: slang writes to lib/gen
      outputName: 'strings.g.dart',
    });

    expect(slangConfig('/app', () => undefined)).toEqual({
      inputDir: '/app/lib',
      pattern: '.i18n.json',
      baseLocale: 'en',
      keyCase: null,
      interpolation: 'dart',
      namespaces: false,
      outputFile: null, // next to whichever file slang reads first
      outputName: 'strings.g.dart',
    });
  });

  it('is only read for an app that depends on slang', () => {
    const plain = tempDir();
    fakeApp(plain);
    write(join(plain, 'lib/i18n/en.i18n.json'), '{"a": "A"}');
    expect(readAppResources(app(plain), 'en').strings).toEqual([]);

    const dir = tempDir();
    fakeApp(dir, { deps: { slang: '^4.0.0' } });
    write(join(dir, 'lib/i18n/en.i18n.json'), '{"a": "A"}');
    const r = readAppResources(app(dir), 'en');
    expect(r.strings.map((s) => [s.id, s.values, s.source.extractor])).toEqual([
      ['string.a', { en: 'A' }, 'resources:slang'],
    ]);
    expect(r.locales).toEqual(['en']);
  });
});

describe('slang file names', () => {
  const c = { baseLocale: 'en', namespaces: false, inputDir: '/i' };
  it('takes the locale from the name, a locale folder, or the base locale', () => {
    expect(fileLocale('de', '/i/de.json', c)).toEqual({ locale: 'de', namespace: null });
    expect(fileLocale('zh-Hant-TW', '/i/x', c)).toEqual({ locale: 'zh-Hant-TW', namespace: null });
    expect(fileLocale('strings_pt-BR', '/i/x', c)).toEqual({ locale: 'pt-BR', namespace: null });
    expect(fileLocale('strings', '/i/strings.i18n.json', c)).toEqual({
      locale: 'en',
      namespace: null,
    });
    expect(fileLocale('settings', '/i/fr/settings.i18n.json', c)).toEqual({
      locale: 'fr',
      namespace: null,
    });
    // A name with something after `_` that isn't a locale is not a translation file.
    expect(fileLocale('notes_draft', '/i/notes_draft.json', c)).toBeNull();
  });

  it('keeps the namespace when namespaces are on', () => {
    const ns = { ...c, namespaces: true };
    expect(fileLocale('settings_de', '/i/x', ns)).toEqual({ locale: 'de', namespace: 'settings' });
    expect(fileLocale('settings', '/i/de/settings.json', ns)).toEqual({
      locale: 'de',
      namespace: 'settings',
    });
  });
});

describe('slang keys and texts', () => {
  it('names members as key_case does, and prefixes Dart keywords', () => {
    expect(memberName('add_item', 'camel')).toBe('addItem');
    expect(memberName('addItem', 'snake')).toBe('add_item');
    expect(memberName('add-item', 'pascal')).toBe('AddItem');
    expect(memberName('add_item', null)).toBe('add_item');
    expect(memberName('continue', null)).toBe('kContinue');
  });

  it('drops modifiers from keys', () => {
    expect(splitModifiers('greeting(param=name, rich)')).toEqual({
      name: 'greeting',
      modifiers: new Map([
        ['param', 'name'],
        ['rich', ''],
      ]),
    });
    expect(splitModifiers('title').name).toBe('title');
  });

  it('writes every interpolation style as {name}', () => {
    expect(placeholders('Hi $name, ${count} new', 'dart')).toBe('Hi {name}, {count} new');
    expect(placeholders('Hi {{ name }}', 'double_braces')).toBe('Hi {name}');
    expect(placeholders('Hi {name}', 'braces')).toBe('Hi {name}');
  });

  it('reads nested JSON, plurals, contexts, links and fallbacks; skips reports, comments and lists', () => {
    const dir = tempDir();
    write(
      join(dir, 'lib/i18n/en.i18n.json'),
      JSON.stringify({
        home: {
          title: 'Shopping list',
          add_item: 'Add item',
          'items(param=count)': { one: '{count} item', other: '{count} items' },
          'pronoun(context=Gender)': { male: 'his', female: 'her' },
          'sizes(map)': { one: 'Single', other: 'Other' },
          empty: '@:home.title is empty',
          braced: '@:{home.title}!',
          tags: ['a', 'b'],
        },
        '@comment': 'not shown',
      }),
    );
    write(
      join(dir, 'lib/i18n/de.i18n.json'),
      JSON.stringify({ home: { title: 'Einkaufsliste', empty: '@:home.title ist leer' } }),
    );
    write(join(dir, 'lib/i18n/_missing_translations.json'), '{"de": {"home": {"add_item": "x"}}}');
    const c = config(dir, { keyCase: 'camel' });
    const r = readSlang(c, dir);
    expect(r.warnings.map((w) => w.code)).toEqual(['translation_not_text']);
    expect(texts(dir, c)).toEqual({
      'home.addItem': { en: 'Add item' },
      'home.braced': { en: 'Shopping list!' },
      'home.empty': { en: 'Shopping list is empty', de: 'Einkaufsliste ist leer' },
      'home.items': { en: '{count, plural, one{{count} item} other{{count} items}}' },
      'home.pronoun': { en: '{context, select, male{his} female{her}}' },
      'home.sizes.one': { en: 'Single' },
      'home.sizes.other': { en: 'Other' },
      'home.title': { en: 'Shopping list', de: 'Einkaufsliste' },
    });
    // The key's line in the base locale's file is its source.
    const title = tableStrings(r.table).find((s) => s.key === 'home.title');
    expect(title?.source).toMatchObject({ file: 'lib/i18n/en.i18n.json', line: 1 });
    expect(title?.values).toEqual({ en: 'Shopping list', de: 'Einkaufsliste' }); // base first
  });

  it('reads YAML with each key’s line, in namespaces', () => {
    const dir = tempDir();
    write(join(dir, 'lib/i18n/home.i18n.yaml'), 'title: Notes\nnew_note: New note $name\n');
    write(join(dir, 'lib/i18n/home_fr.i18n.yaml'), 'title: Notes FR\n');
    const c = config(dir, { pattern: '.i18n.yaml', namespaces: true, interpolation: 'dart' });
    const strings = tableStrings(readSlang(c, dir).table);
    expect(strings.map((s) => [s.key, s.values, s.source.line, s.params])).toEqual([
      ['home.new_note', { en: 'New note {name}' }, 2, ['name']],
      ['home.title', { en: 'Notes', fr: 'Notes FR' }, 1, undefined],
    ]);
  });

  it('stops on a broken file, naming its line', () => {
    const dir = tempDir();
    write(join(dir, 'lib/i18n/en.i18n.yaml'), 'title: [unclosed\n');
    expect(() => readSlang(config(dir, { pattern: '.i18n.yaml' }), dir)).toThrow(
      /en\.i18n\.yaml:\d+/,
    );
  });

  it('names CSV and ARB inputs it does not read', () => {
    const dir = tempDir();
    write(join(dir, 'lib/i18n/strings.i18n.csv'), 'key,en\ntitle,Notes\n');
    const r = readSlang(config(dir, { pattern: '.i18n.csv' }), dir);
    expect(r.table.entries.size).toBe(0);
    expect(r.warnings.map((w) => w.code)).toEqual(['translation_format_not_read']);
  });

  it('reads nothing from a missing folder', () => {
    const dir = tempDir();
    expect(readSlang(config(dir), dir).table.entries.size).toBe(0);
  });
});
