/** Resource parsers: the readers, each parser, and the per-app collector. */
import { join } from 'node:path';
import type { Ncm } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import { loadApp } from '../src/dart/detect.ts';
import type { Helper } from '../src/dart/helper.ts';
import { literalStringId, slug, stringKeyId } from '../src/artifacts/ids.ts';
import { HelpwrightError } from '../src/output.ts';
import { isUserFacing, readAndroidManifest } from '../src/resources/android.ts';
import { readEntitlements, readInfoPlist } from '../src/resources/apple.ts';
import { readGetxTranslations } from '../src/resources/getx.ts';
import { readAppResources } from '../src/resources/index.ts';
import { parseJson } from '../src/resources/json.ts';
import { deepLinkFacts } from '../src/resources/links.ts';
import { messageParams } from '../src/resources/messages.ts';
import {
  literalString,
  mergeStrings,
  readArb,
  readEasyLocalization,
  tableStrings,
  templateLocale,
} from '../src/resources/strings.ts';
import { parseXml } from '../src/resources/xml.ts';
import { fakeApp, tempDir, write } from './fake-project.ts';

function defined<T>(value: T | null | undefined): T {
  if (value == null) throw new Error('expected a value');
  return value;
}

function error(fn: () => unknown): HelpwrightError {
  try {
    fn();
  } catch (e) {
    if (e instanceof HelpwrightError) return e;
    throw e;
  }
  throw new Error('expected a HelpwrightError');
}

describe('ids', () => {
  it('slugs any script, trims, and never returns empty', () => {
    expect(slug('Forgot password?')).toBe('forgot_password');
    expect(slug('Français')).toBe('français');
    expect(slug('请允许APP保存图片')).toBe('请允许app保存图片');
    expect(slug('you@example.com')).toBe('you_example_com');
    expect(slug('…')).toBe('_');
    // NFC: a decomposed é is the same id as a composed one.
    expect(slug('Cafe\u0301')).toBe(slug('Café'));
  });

  it('keeps l10n keys as written, dots included', () => {
    expect(stringKeyId('home.title')).toBe('string.home.title');
    expect(stringKeyId('appTitle')).toBe('string.appTitle');
    expect(stringKeyId('Hello World!')).toBe('string.Hello_World_');
    expect(stringKeyId('a..b')).toBe('string.a._.b');
    expect(literalStringId('Sign in')).toBe('string.lit.sign_in');
  });
});

describe('JSON reader', () => {
  it('keeps the line of every key and value', () => {
    const doc = parseJson('{\n  "a": "x",\n  "b": {\n    "c": [1, true, null]\n  }\n}', 'f.json');
    expect(doc).toEqual({
      type: 'object',
      line: 1,
      entries: [
        { key: 'a', line: 2, value: { type: 'value', line: 2, value: 'x' } },
        {
          key: 'b',
          line: 3,
          value: {
            type: 'object',
            line: 3,
            entries: [
              {
                key: 'c',
                line: 4,
                value: {
                  type: 'array',
                  line: 4,
                  items: [
                    { type: 'value', line: 4, value: 1 },
                    { type: 'value', line: 4, value: true },
                    { type: 'value', line: 4, value: null },
                  ],
                },
              },
            ],
          },
        },
      ],
    });
  });

  it('decodes escapes and non-English text, skips a BOM, keeps duplicate keys', () => {
    const doc = parseJson('\ufeff{"k": "\\u00e9\\n\\"ملاحظات\\"", "k": -1.5e2}', 'f.json');
    expect(doc.type === 'object' && doc.entries.map((e) => e.value)).toEqual([
      { type: 'value', line: 1, value: 'é\n"ملاحظات"' },
      { type: 'value', line: 1, value: -150 },
    ]);
  });

  it.each([
    ['{"a": 1,}', 1, 'expected a string'],
    ['{\n"a": \n', 3, 'unexpected end of file'],
    ['{"a" 1}', 1, 'expected ":"'],
    ['["a" "b"]', 1, 'expected "," or "]"'],
    ['{"a": "x\ny"}', 1, 'unclosed string, a line break in it, or a bad escape'],
    ['{"a": "\\q"}', 1, 'unclosed string, a line break in it, or a bad escape'],
    ['{} {}', 1, 'unexpected text after the end'],
    ['', 1, 'unexpected end of file'],
    ['{"a": tru}', 1, 'unexpected "t"'],
    ['[01]', 1, 'expected "," or "]"'],
  ])('rejects %j at line %i (%s)', (text, line, reason) => {
    const e = error(() => parseJson(text, 'lib/l10n/app_en.arb'));
    expect(e.code).toBe('invalid_resource');
    expect(e.exitCode).toBe(4);
    expect(e.message).toBe(`lib/l10n/app_en.arb:${line}: invalid JSON: ${reason}`);
    expect(e.fix).toBe(`Fix lib/l10n/app_en.arb at line ${line}.`);
  });

  it('rejects absurd nesting instead of overflowing the stack', () => {
    expect(error(() => parseJson('['.repeat(10_000), 'f.json')).message).toContain(
      'nested too deeply',
    );
  });
});

describe('XML reader', () => {
  it('reads elements, attributes, text and lines; skips prolog, DOCTYPE, comments, PIs', () => {
    const root = parseXml(
      [
        '\ufeff<?xml version="1.0"?>',
        '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "x.dtd" [ <!ENTITY e "v"> ]>',
        '<!-- a <comment> with > inside -->',
        '<root a=\'1\' b="x &amp; &lt;y&gt; &#233;&#x4E2D;">',
        '  <child  c = "line',
        'two"/>',
        '  <?pi data?>',
        '  <t>A &quot;q&quot; <![CDATA[<raw> & ]]>B</t>',
        '</root>',
        '<!-- trailing -->',
      ].join('\n'),
      'f.xml',
    );
    expect(root).toEqual({
      name: 'root',
      attrs: { a: '1', b: 'x & <y> é中' },
      line: 4,
      text: '\n  \n  \n  \n',
      children: [
        { name: 'child', attrs: { c: 'line two' }, children: [], text: '', line: 5 },
        { name: 't', attrs: {}, children: [], text: 'A "q" <raw> & B', line: 8 },
      ],
    });
  });

  it.each([
    ['<a><b></a>', 1, '</a> closes <b> (line 1)'],
    ['<a>', 1, '<a> (line 1) is not closed'],
    ['<a x="1" x="2"/>', 1, 'x is written twice'],
    ['<a x=1/>', 1, 'expected a quoted value for x'],
    ['<a>&nbsp;</a>', 1, 'unknown entity &nbsp;'],
    ['<a>fish & chips</a>', 1, 'a bare "&" (write &amp;)'],
    ['text<a/>', 1, 'text before the root element'],
    ['<a/><b/>', 1, 'content after the root element'],
    ['<!-- open', 1, 'unclosed comment'],
    ['\n\n', 3, 'no root element'],
    ['<a>\n<![CDATA[x</a>', 2, 'unclosed CDATA section'],
  ])('rejects %j at line %i (%s)', (text, line, reason) => {
    const e = error(() => parseXml(text, 'ios/Runner/Info.plist'));
    expect(e.code).toBe('invalid_resource');
    expect(e.message).toBe(`ios/Runner/Info.plist:${line}: invalid XML: ${reason}`);
  });
});

describe('message placeholders', () => {
  it.each([
    ['Hello', []],
    ['Hello {name}', ['name']],
    ['{b} and {a} and {a}', ['a', 'b']],
    ['{count, plural, =1{1 note deleted} other{{count} notes deleted}}', ['count']],
    ['{count, plural, one{Item} other{Items}}', ['count']],
    ['{sex, select, male{He} female{She} other{They}} liked {what}', ['sex', 'what']],
    ['{n, plural, other{{n} by {user}}}', ['n', 'user']],
    ['{amount, number, currency} on {date, date, yMd}', ['amount', 'date']],
    ['Saved {}', []],
    ['Braces { 1 } and {} stay text', []],
    ['{nombre} añadió {número}', ['nombre', 'número']],
    ['Unclosed {name', []],
    ['{count, plural, one{# item', ['count']],
    ['{name}{hidden, select, true { (hidden)} other {}}', ['hidden', 'name']],
  ])('%j → %j', (message, params) => {
    expect(messageParams(message)).toEqual(params);
  });
});

describe('gen-l10n (.arb)', () => {
  function arbApp(files: Record<string, string>, template = 'app_en.arb') {
    const dir = tempDir();
    for (const [name, text] of Object.entries(files)) write(join(dir, 'lib/l10n', name), text);
    return {
      dir,
      config: { arbDir: join(dir, 'lib/l10n'), templateFile: template, outputFile: '' },
    };
  }

  it("reads the template's keys in every locale, with placeholders, template first", () => {
    const { dir, config } = arbApp({
      'app_en.arb': `{
  "@@locale": "en",
  "title": "Notes",
  "@title": { "description": "App title" },
  "deleted": "{count, plural, =1{1 note} other{{count} notes}}",
  "hi": "Hi {name}",
  "@hi": { "placeholders": { "name": {} } }
}`,
      'app_ar.arb':
        '{"title": "ملاحظات", "deleted": "{count, plural, other{{count}}}", "extra": "x"}',
      'app_de.arb': '{"title": "Notizen"}',
    });
    const { table, warnings } = readArb(config, dir);
    expect(warnings).toEqual([]);
    expect(table.template).toBe('en');
    const nodes = tableStrings(table);
    expect(nodes).toEqual([
      {
        id: 'string.deleted',
        kind: 'string',
        source: {
          file: 'lib/l10n/app_en.arb',
          line: 5,
          extractor: 'resources:arb',
          confidence: 'exact',
        },
        key: 'deleted',
        values: {
          en: '{count, plural, =1{1 note} other{{count} notes}}',
          ar: '{count, plural, other{{count}}}',
        },
        params: ['count'],
      },
      {
        id: 'string.hi',
        kind: 'string',
        source: {
          file: 'lib/l10n/app_en.arb',
          line: 6,
          extractor: 'resources:arb',
          confidence: 'exact',
        },
        key: 'hi',
        values: { en: 'Hi {name}' },
        params: ['name'],
      },
      {
        id: 'string.title',
        kind: 'string',
        source: {
          file: 'lib/l10n/app_en.arb',
          line: 3,
          extractor: 'resources:arb',
          confidence: 'exact',
        },
        key: 'title',
        values: { en: 'Notes', ar: 'ملاحظات', de: 'Notizen' },
      },
    ]);
    // Template locale first, then the others sorted.
    expect(Object.keys(nodes[2]?.values ?? {})).toEqual(['en', 'ar', 'de']);
  });

  it('takes the locale from @@locale, else from the end of the file name', () => {
    const { dir, config } = arbApp(
      {
        'my_app_en_US.arb': '{"a": "A"}',
        'my_app_pt_BR.arb': '{"a": "Á"}',
        'zh.arb': '{"@@locale": "zh_Hant_TW", "a": "甲"}',
      },
      'my_app_en_US.arb',
    );
    const { table } = readArb(config, dir);
    expect(table.template).toBe('en_US');
    expect(tableStrings(table)[0]?.values).toEqual({ en_US: 'A', pt_BR: 'Á', zh_Hant_TW: '甲' });
  });

  it('warns about files without a locale and second files for a locale', () => {
    const { dir, config } = arbApp({
      'app_en.arb': '{"a": "A"}',
      'messages.arb': '{"a": "?"}',
      'other_en.arb': '{"a": "B"}',
    });
    const { table, warnings } = readArb(config, dir);
    expect(warnings.map((w) => w.code)).toEqual(['arb_without_locale', 'arb_duplicate_locale']);
    expect(warnings[1]?.message).toBe(
      'lib/l10n/other_en.arb and lib/l10n/app_en.arb are both for "en"; lib/l10n/other_en.arb was skipped.',
    );
    expect(tableStrings(table)[0]?.values).toEqual({ en: 'A' });
  });

  it('fails like preflight on a missing template, broken JSON or a non-text message', () => {
    const missing = arbApp({ 'app_fr.arb': '{}' });
    expect(error(() => readArb(missing.config, missing.dir)).message).toBe(
      'lib/l10n/app_en.arb:1: the template .arb file is missing',
    );
    const broken = arbApp({ 'app_en.arb': '{\n  "a": "A",\n}' });
    expect(error(() => readArb(broken.config, broken.dir)).message).toBe(
      'lib/l10n/app_en.arb:3: invalid JSON: expected a string',
    );
    const notText = arbApp({ 'app_en.arb': '{\n  "a": 1\n}' });
    expect(error(() => readArb(notText.config, notText.dir)).message).toBe(
      'lib/l10n/app_en.arb:2: the message "a" is not a string',
    );
    const array = arbApp({ 'app_en.arb': '[]' });
    expect(error(() => readArb(array.config, array.dir)).exitCode).toBe(4);
  });

  it('reads an empty template as no strings', () => {
    const { dir, config } = arbApp({ 'app_en.arb': '{}' });
    expect(tableStrings(readArb(config, dir).table)).toEqual([]);
  });
});

describe('easy_localization (JSON)', () => {
  it('flattens nested keys per locale and picks the default locale as the source', () => {
    const dir = tempDir();
    write(
      join(dir, 'assets/tr/en-US.json'),
      '{\n  "home": {\n    "title": "Home"\n  },\n  "items": {"one": "{} item", "other": "{} items"}\n}',
    );
    write(join(dir, 'assets/tr/fr.json'), '{"home": {"title": "Accueil", "extra": "Plus"}}');
    write(join(dir, 'assets/tr/notes.txt'), 'not a translation');
    write(join(dir, 'assets/tr/config.json'), '{"not": "a locale"}');
    const { table, warnings } = readEasyLocalization(join(dir, 'assets/tr'), dir, 'en');
    expect(warnings).toEqual([]);
    expect(table.template).toBe('en-US');
    expect(
      tableStrings(table).map((n) => [n.id, n.values, n.source.file, n.source.line, n.params]),
    ).toEqual([
      ['string.home.extra', { fr: 'Plus' }, 'assets/tr/fr.json', 1, undefined],
      [
        'string.home.title',
        { 'en-US': 'Home', fr: 'Accueil' },
        'assets/tr/en-US.json',
        3,
        undefined,
      ],
      ['string.items.one', { 'en-US': '{} item' }, 'assets/tr/en-US.json', 5, undefined],
      ['string.items.other', { 'en-US': '{} items' }, 'assets/tr/en-US.json', 5, undefined],
    ]);
  });

  it('leaves out values that are not text, with a warning', () => {
    const dir = tempDir();
    write(join(dir, 'en.json'), '{"a": "A", "n": 1, "l": ["x"], "z": null, "b": true}');
    const { table, warnings } = readEasyLocalization(dir, dir, 'en');
    expect(tableStrings(table).map((n) => n.id)).toEqual(['string.a']);
    expect(warnings).toEqual([
      {
        code: 'translation_not_text',
        message: 'en.json: 4 values are not text and were left out (n, l, z, …).',
      },
    ]);
  });

  it('reads a missing or empty folder as no strings', () => {
    const dir = tempDir();
    expect(tableStrings(readEasyLocalization(join(dir, 'nope'), dir, 'en').table)).toEqual([]);
  });
});

describe('templateLocale', () => {
  it('prefers the default locale, then its language, then the first locale', () => {
    expect(templateLocale(['fr', 'en', 'en_US'], 'en')).toBe('en');
    expect(templateLocale(['es_ES', 'en_US'], 'en')).toBe('en_US');
    expect(templateLocale(['fr', 'de'], 'en')).toBe('de');
    expect(templateLocale([], 'en')).toBe('en');
  });
});

describe('mergeStrings', () => {
  const at = (file: string, line: number) => ({ file, line, extractor: 'x' });

  it('merges one key from two tables and one text from two files, first source wins', () => {
    const { strings, warnings } = mergeStrings([
      literalString('Take photos', 'en', at('macos/Runner/Info.plist', 9)),
      literalString('Take photos', 'en', at('ios/Runner/Info.plist', 3)),
      {
        ...literalString('Hi {a}', 'en', at('b.json', 1)),
        id: 'string.hi',
        key: 'hi',
        values: { en: 'Hi {a}' },
      },
      {
        ...literalString('Salut {b}', 'fr', at('a.json', 1)),
        id: 'string.hi',
        key: 'hi',
        values: { fr: 'Salut {b}', en: 'ignored' },
      },
    ]);
    expect(warnings).toEqual([]);
    expect(strings.map((s) => [s.id, s.source.file, s.values, s.params])).toEqual([
      ['string.hi', 'a.json', { fr: 'Salut {b}', en: 'ignored' }, ['a', 'b']],
      ['string.lit.take_photos', 'ios/Runner/Info.plist', { en: 'Take photos' }, undefined],
    ]);
  });

  it('keeps the first of two keys that make the same id, with a warning', () => {
    const key = (k: string, line: number) => ({
      ...literalString(k, 'en', at('en.json', line)),
      id: stringKeyId(k),
      key: k,
    });
    const { strings, warnings } = mergeStrings([key('a b', 2), key('a_b', 1)]);
    expect(strings.map((s) => s.key)).toEqual(['a_b']);
    expect(warnings).toEqual([
      {
        code: 'string_id_clash',
        message:
          'The translation keys "a_b" (en.json:1) and "a b" (en.json:2) both become string.a_b, so the second is left out.',
        fix: 'Rename one of the keys.',
      },
    ]);
  });
});

describe('GetX translations', () => {
  const span = (line: number) => ({ file: 'lib/tr.dart', line });
  const lit = (value: string): Ncm => ({ t: 'literal', value });
  const entry = (key: Ncm, value: Ncm, line: number) => ({ key, value, span: span(line) });

  /** A helper that serves one file with the given declarations and `keys` values. */
  function fakeHelper(classes: { name: string; supertypes: string[]; keys: Ncm }[]) {
    const helper: Pick<Helper, 'request'> = {
      request: ((method: string, params: Record<string, string>) => {
        if (method === 'files') return Promise.resolve({ files: ['lib/tr.dart'] });
        if (method === 'declarations') {
          return Promise.resolve({
            declarations: classes.map((c, i) => ({
              decl: `package:app/tr.dart#${c.name}`,
              symbol: `app#${c.name}`,
              kind: 'class',
              supertypes: c.supertypes,
              span: span(i + 1),
            })),
          });
        }
        if (method === 'constValue') {
          const c = classes.find((k) => params.decl === `package:app/tr.dart#${k.name}.keys`);
          return Promise.resolve({ value: c?.keys });
        }
        return Promise.reject(new Error(`unexpected ${method}`));
      }) as Helper['request'],
    };
    return helper;
  }

  it('reads Translations subclasses, constants included, with each key line', async () => {
    const helper = fakeHelper([
      {
        name: 'AppTranslations',
        supertypes: ['dart:core#Object', 'get#Translations'],
        keys: {
          t: 'map',
          entries: [
            entry(
              lit('en_US'),
              {
                t: 'map',
                entries: [entry(lit('shop'), lit('Shop'), 7), entry(lit('cart'), lit('Cart'), 8)],
              },
              6,
            ),
            entry(
              { t: 'const', symbol: 'app#es', value: lit('es_ES') },
              {
                t: 'const',
                symbol: 'app#esES',
                value: {
                  t: 'map',
                  entries: [
                    entry(lit('shop'), { t: 'const', symbol: 'app#x', value: lit('Tienda') }, 20),
                  ],
                },
              },
              9,
            ),
          ],
        },
      },
      {
        name: 'NotTranslations',
        supertypes: ['dart:core#Object'],
        keys: { t: 'map', entries: [] },
      },
    ]);
    const { table, warnings } = await readGetxTranslations(helper, 'en');
    expect(warnings).toEqual([]);
    expect(table?.template).toBe('en_US');
    expect(tableStrings(defined(table)).map((n) => [n.id, n.values, n.source.line])).toEqual([
      ['string.cart', { en_US: 'Cart' }, 8],
      ['string.shop', { en_US: 'Shop', es_ES: 'Tienda' }, 7],
    ]);
  });

  it('warns about maps and entries built at runtime', async () => {
    const helper = fakeHelper([
      { name: 'Runtime', supertypes: ['get#Translations'], keys: { t: 'expr', source: 'load()' } },
      {
        name: 'Partial',
        supertypes: ['get#Translations'],
        keys: {
          t: 'map',
          entries: [
            entry(
              lit('en'),
              {
                t: 'map',
                entries: [
                  entry(lit('a'), lit('A'), 3),
                  entry(lit('b'), { t: 'expr', source: 'x' }, 4),
                ],
              },
              2,
            ),
            entry({ t: 'expr', source: 'locale' }, { t: 'map', entries: [] }, 5),
          ],
        },
      },
    ]);
    const { table, warnings } = await readGetxTranslations(helper, 'en');
    expect(tableStrings(defined(table)).map((n) => n.id)).toEqual(['string.a']);
    expect(warnings.map((w) => w.message)).toEqual([
      "The GetX translations of app#Runtime (lib/tr.dart:1) are built at runtime, so they couldn't be read.",
      '2 GetX translation entries of app#Partial (lib/tr.dart:2) are built at runtime, so they were left out.',
    ]);
  });

  it('returns no table for an app without Translations', async () => {
    expect((await readGetxTranslations(fakeHelper([]), 'en')).table).toBeNull();
  });
});

describe('Info.plist and entitlements', () => {
  const plist = (body: string) =>
    `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n${body}\n</dict>\n</plist>\n`;

  it('reads usage descriptions as permissions with their prompt text', () => {
    const dir = tempDir();
    const path = join(dir, 'Info.plist');
    write(
      path,
      plist(
        [
          '\t<key>NSFaceIDUsageDescription</key>',
          '\t<string>Unlock with Face ID</string>',
          '\t<key>NSPhotoLibraryAddUsageDescription</key>',
          '\t<string>请允许APP保存图片到相册</string>',
          '\t<key>NSBluetoothAlwaysUsageDescription</key>',
          '\t<string>  </string>',
          '\t<key>NSMicrophoneUsageDescription</key>',
          '\t<true/>',
          '\t<key>CFBundleName</key>',
          '\t<string>App</string>',
        ].join('\n'),
      ),
    );
    const facts = readInfoPlist(path, 'macos/Runner/Info.plist', 'macos', 'zh');
    expect(
      facts.permissions.map((p) => [p.id, p.name, p.source.line, p.usage_description]),
    ).toEqual([
      ['permission.macos.face_id', 'NSFaceIDUsageDescription', 5, 'string.lit.unlock_with_face_id'],
      [
        'permission.macos.photo_library_add',
        'NSPhotoLibraryAddUsageDescription',
        7,
        'string.lit.请允许app保存图片到相册',
      ],
      ['permission.macos.bluetooth_always', 'NSBluetoothAlwaysUsageDescription', 9, null],
      ['permission.macos.microphone', 'NSMicrophoneUsageDescription', 11, null],
    ]);
    expect(facts.strings.map((s) => [s.id, s.values, s.source.line])).toEqual([
      ['string.lit.unlock_with_face_id', { zh: 'Unlock with Face ID' }, 6],
      ['string.lit.请允许app保存图片到相册', { zh: '请允许APP保存图片到相册' }, 8],
    ]);
  });

  it('reads URL schemes as links, without system schemes or build variables', () => {
    const dir = tempDir();
    const path = join(dir, 'Info.plist');
    write(
      path,
      plist(
        [
          '<key>CFBundleURLTypes</key>',
          '<array>',
          '  <dict><key>CFBundleURLSchemes</key><array><string>shop</string><string>HTTPS</string><string>tel</string></array></dict>',
          '  <dict><key>CFBundleURLSchemes</key><array><string>${PRODUCT_NAME}</string><string>fb123</string></array></dict>',
          '  <dict><key>CFBundleURLName</key><string>no schemes</string></dict>',
          '  <string>not a dict</string>',
          '</array>',
        ].join('\n'),
      ),
    );
    expect(
      readInfoPlist(path, 'Info.plist', 'ios', 'en').links.map((l) => [l.pattern, l.line]),
    ).toEqual([
      ['shop://*', 7],
      ['fb123://*', 8],
    ]);
  });

  it('reads applinks domains as https links, other services and build variables not', () => {
    const dir = tempDir();
    const path = join(dir, 'Runner.entitlements');
    write(
      path,
      plist(
        [
          '<key>com.apple.developer.associated-domains</key>',
          '<array>',
          '  <string>applinks:shop.example.com</string>',
          '  <string>applinks:*.example.com?mode=developer</string>',
          '  <string>webcredentials:shop.example.com</string>',
          '  <string>applinks:$(DOMAIN)</string>',
          '</array>',
          '<key>aps-environment</key><string>production</string>',
        ].join('\n'),
      ),
    );
    expect(readEntitlements(path, 'ios/Runner/Runner.entitlements').map((l) => l.pattern)).toEqual([
      'https://shop.example.com/*',
      'https://*.example.com/*',
    ]);
  });

  it('fails like preflight on a broken plist', () => {
    const dir = tempDir();
    const path = join(dir, 'Info.plist');
    write(path, plist('<key>a</key>'));
    expect(error(() => readInfoPlist(path, 'ios/Runner/Info.plist', 'ios', 'en')).message).toBe(
      'ios/Runner/Info.plist:5: a plist <dict> holds <key> + value pairs',
    );
    write(path, '<plist><array/></plist>');
    expect(error(() => readInfoPlist(path, 'ios/Runner/Info.plist', 'ios', 'en')).message).toBe(
      'ios/Runner/Info.plist:1: expected <plist><dict>',
    );
  });
});

describe('AndroidManifest.xml', () => {
  function manifest(body: string) {
    const dir = tempDir();
    const path = join(dir, 'AndroidManifest.xml');
    write(
      path,
      `<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">\n${body}\n</manifest>\n`,
    );
    return readAndroidManifest(path, 'android/app/src/main/AndroidManifest.xml');
  }
  const activity = (filters: string) =>
    `<application><activity android:name=".MainActivity">${filters}</activity></application>`;
  const view = (data: string, extra = '') =>
    `<intent-filter>${extra}<action android:name="android.intent.action.VIEW"/><category android:name="android.intent.category.BROWSABLE"/>${data}</intent-filter>`;
  const links = (filters: string) => manifest(activity(filters)).links.map((l) => l.pattern);

  it('keeps only the permissions users see, once each, honoring tools:node="remove"', () => {
    const m = manifest(
      [
        '<uses-permission android:name="android.permission.INTERNET"/>',
        '<uses-permission android:name="android.permission.CAMERA"/>',
        '<uses-permission android:name="android.permission.CAMERA"/>',
        '<uses-permission-sdk-23 android:name="android.permission.ACCESS_FINE_LOCATION"/>',
        '<uses-permission android:name="android.permission.RECORD_AUDIO" tools:node="remove"/>',
        '<uses-permission android:name="android.permission.health.READ_STEPS"/>',
        '<uses-permission android:name="com.example.permission.CUSTOM"/>',
        '<uses-permission/>',
      ].join('\n'),
    );
    expect(m.permissions.map((p) => [p.id, p.name, p.source.line, p.usage_description])).toEqual([
      ['permission.android.camera', 'android.permission.CAMERA', 3, null],
      [
        'permission.android.access_fine_location',
        'android.permission.ACCESS_FINE_LOCATION',
        5,
        null,
      ],
      ['permission.android.health_read_steps', 'android.permission.health.READ_STEPS', 7, null],
    ]);
    expect(isUserFacing('android.permission.WAKE_LOCK')).toBe(false);
    expect(isUserFacing('android.permission.POST_NOTIFICATIONS')).toBe(true);
  });

  it('reads a scheme-only filter as scheme://*', () => {
    expect(
      links(
        view(
          '<data android:scheme="shop"/><data android:scheme="shop"/><data android:mimeType="text/plain"/>',
        ),
      ),
    ).toEqual(['shop://*', 'shop://*']);
  });

  it('lets host lines borrow the schemes and paths of lines without a host', () => {
    expect(
      links(
        view(
          '<data android:scheme="https"/><data android:scheme="http"/><data android:host="x.com" android:path="/"/><data android:host="x.com" android:pathPrefix="/albums/"/>',
        ),
      ),
    ).toEqual([
      'https://x.com/',
      'http://x.com/',
      'https://x.com/albums/*',
      'http://x.com/albums/*',
    ]);
    expect(
      links(
        view(
          '<data android:scheme="https" android:host="x.com"/><data android:pathPrefix="/orders"/>',
        ),
      ),
    ).toEqual(['https://x.com/orders*']);
  });

  it('reads one link per line with its own scheme, host, port and path', () => {
    expect(
      links(
        view(
          [
            '<data android:scheme="app" android:host="search"/>',
            '<data android:scheme="app" android:host="comment" android:pathPattern="/detail/.*/.*"/>',
            '<data android:scheme="app" android:host="bangumi" android:pathPattern="/season.*"/>',
            '<data android:scheme="app" android:host="files" android:pathSuffix=".pdf"/>',
            '<data android:scheme="app" android:host="adv" android:pathAdvancedPattern="/[a-z]+"/>',
            '<data android:scheme="http" android:host="localhost" android:port="8080" android:path="dev"/>',
          ].join(''),
        ),
      ),
    ).toEqual([
      'app://search/*',
      'app://comment/detail/*/*',
      'app://bangumi/season*',
      'app://files/*.pdf',
      'app://adv/[a-z]+',
      'http://localhost:8080/dev',
    ]);
  });

  it('ignores filters that are not browsable links, <queries>, and build variables', () => {
    const m = manifest(
      [
        '<queries><intent><action android:name="android.intent.action.VIEW"/><category android:name="android.intent.category.BROWSABLE"/><data android:scheme="https"/></intent></queries>',
        activity(
          [
            '<intent-filter><action android:name="android.intent.action.VIEW"/><data android:scheme="content" android:mimeType="application/gpx+xml"/></intent-filter>',
            '<intent-filter><action android:name="android.intent.action.SEND"/><category android:name="android.intent.category.BROWSABLE"/><data android:scheme="x"/></intent-filter>',
            view('<data android:scheme="${appAuthRedirectScheme}"/>'),
            view('<data android:host="no-scheme.com"/>'),
          ].join(''),
        ),
      ].join('\n'),
    );
    expect(m.links).toEqual([]);
  });

  it('reads activity aliases and gives each link its <data> line', () => {
    const m = manifest(
      `<application>\n<activity-alias android:name=".A">\n${view('\n<data android:scheme="a"/>')}\n</activity-alias>\n</application>`,
    );
    expect(m.links.map((l) => [l.pattern, l.line])).toEqual([['a://*', 5]]);
  });

  it('fails like preflight on broken XML or a root that is not <manifest>', () => {
    const dir = tempDir();
    const path = join(dir, 'AndroidManifest.xml');
    write(path, '<resources/>');
    expect(error(() => readAndroidManifest(path, 'm.xml')).message).toBe(
      'm.xml:1: expected <manifest>',
    );
    write(path, '<manifest>\n<application>\n</manifest>');
    expect(error(() => readAndroidManifest(path, 'm.xml')).message).toBe(
      'm.xml:3: invalid XML: </manifest> closes <application> (line 2)',
    );
  });
});

describe('deep link nodes', () => {
  it('dedupes patterns across files, first file wins, and numbers slug clashes', () => {
    const at = (pattern: string, file: string, line: number) => ({
      pattern,
      file,
      line,
      extractor: 'x',
    });
    const facts = deepLinkFacts([
      at('shop://*', 'ios/Runner/Info.plist', 3),
      at('shop://*', 'android/app/src/main/AndroidManifest.xml', 20),
      at('https://a-b.com/*', 'm.xml', 1),
      at('https://a.b.com/*', 'm.xml', 2),
    ]);
    expect(facts.map((f) => [f.id, f.pattern, f.source.file])).toEqual([
      ['deep_link.https_a_b_com_any', 'https://a-b.com/*', 'm.xml'],
      ['deep_link.https_a_b_com_any_2', 'https://a.b.com/*', 'm.xml'],
      ['deep_link.shop_any', 'shop://*', 'android/app/src/main/AndroidManifest.xml'],
    ]);
  });
});

describe('readAppResources', () => {
  it('reads nothing from an app without resources', () => {
    const app = loadApp(tempDir(), fakeApp(tempDir()));
    expect(readAppResources(defined(app), 'en')).toEqual({
      strings: [],
      locales: [],
      permissions: [],
      deepLinks: [],
      warnings: [],
    });
  });

  it('collects gen-l10n, both Apple targets, entitlements and Android, deterministically', () => {
    const dir = fakeApp(tempDir(), {
      pubspec: { flutter: { generate: true } },
      files: {
        'lib/l10n/app_en.arb': '{"title": "Notes"}',
        'lib/l10n/app_es.arb': '{"title": "Notas"}',
        'ios/Runner/Info.plist':
          '<plist><dict><key>NSCameraUsageDescription</key><string>Scan</string></dict></plist>',
        'ios/Runner/Runner.entitlements':
          '<plist><dict><key>com.apple.developer.associated-domains</key><array><string>applinks:x.com</string></array></dict></plist>',
        'ios/Runner/RunnerProfile.entitlements':
          '<plist><dict><key>com.apple.developer.associated-domains</key><array><string>applinks:x.com</string></array></dict></plist>',
        'macos/Runner/Info.plist':
          '<plist><dict><key>NSCameraUsageDescription</key><string>Scan</string></dict></plist>',
        'android/app/src/main/AndroidManifest.xml':
          '<manifest><uses-permission android:name="android.permission.CAMERA"/></manifest>',
        'android/app/src/debug/AndroidManifest.xml':
          '<manifest><uses-permission android:name="android.permission.RECORD_AUDIO"/></manifest>',
      },
    });
    const app = defined(loadApp(dir, dir));
    const r = readAppResources(app, 'en');
    expect(r.warnings).toEqual([]);
    expect(r.locales).toEqual(['en', 'es']);
    expect(r.strings.map((s) => [s.id, s.source.file])).toEqual([
      ['string.lit.scan', 'ios/Runner/Info.plist'],
      ['string.title', 'lib/l10n/app_en.arb'],
    ]);
    expect(r.permissions.map((p) => p.id)).toEqual([
      'permission.android.camera',
      'permission.ios.camera',
      'permission.macos.camera',
    ]);
    expect(r.deepLinks.map((l) => [l.pattern, l.source.file])).toEqual([
      ['https://x.com/*', 'ios/Runner/Runner.entitlements'],
    ]);
    expect(JSON.stringify(readAppResources(app, 'en'))).toBe(JSON.stringify(r));
  });
});
