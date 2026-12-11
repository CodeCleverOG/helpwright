/**
 * The extraction engine's pure parts: conditions, argument bindings, text values and
 * screen ids. The whole engine runs on the fixtures in `engine-fixtures.test.ts`.
 */
import {
  ArtifactNode,
  RPC_ERRORS,
  type Cond,
  type Declaration,
  type Invoke,
  type Ncm,
} from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import {
  chainConditions,
  conditionsOf,
  sourceOf,
  stateConditionsOf,
  stateValues,
  type CondFact,
} from '../src/engine/conditions.ts';
import { HelperError, type Helper } from '../src/dart/helper.ts';
import {
  codeIndex,
  functionsReached,
  liveDeclarations,
  type CodeDecl,
  type CodeEdge,
  type CodeIndex,
} from '../src/engine/code-index.ts';
import { loopList, mergeShown, screenSlug } from '../src/engine/extract.ts';
import { helperQuery, type Call, type CodeQuery } from '../src/engine/query.ts';
import {
  constText,
  finalStringIds,
  knownText,
  pluralText,
  shownText,
  textId,
  type TextEnv,
} from '../src/engine/text.ts';
import type { StringFact } from '../src/resources/strings.ts';
import {
  NO_BINDINGS,
  bind,
  bindArgs,
  bindCond,
  bindingsOf,
  eachBinding,
  originOf,
} from '../src/engine/values.ts';
import type { Rulebook } from '../src/profiles/rulebook.ts';

const span = { file: 'lib/a.dart', line: 3 };
const expr = (source: string, extra: Partial<Extract<Ncm, { t: 'expr' }>> = {}): Ncm => ({
  t: 'expr',
  source,
  ...extra,
});
const lit = (value: string | number | null): Ncm => ({ t: 'literal', value });
const inv = (
  symbol: string,
  args: Record<string, Ncm> = {},
  extra: Partial<Invoke> = {},
): Invoke => ({
  t: 'invoke',
  symbol,
  decl: null,
  args,
  span,
  ...extra,
});

function book(over: Partial<Rulebook> = {}): Rulebook {
  return {
    framework: 'flutter',
    modules: [],
    rules: [],
    containers: [],
    titles: [],
    conditions: new Map([
      ['flutter#kIsWeb', { type: 'platform', value: ['web'], module: 'flutter/core' }],
      ['app#User.isPremium', { type: 'plan', value: 'premium', module: 'helpwright.yaml' }],
    ]),
    inputTypes: new Map(),
    textChanges: new Map(),
    mapEvents: new Map(),
    sdk: new Set(['flutter']),
    covered: new Set(),
    native: new Set(),
    permissionNames: new Map(),
    guards: new Set(['flutter#State.mounted']),
    guardMethods: new Set(),
    validation: { required: new Set(), length: new Set(), submit: new Set() },
    notUi: { rules: [], mapKey: false, thrown: false, asserted: false },
    ...over,
  };
}

describe('conditions', () => {
  const web: Cond = { op: 'test', value: expr('kIsWeb', { symbol: 'flutter#kIsWeb' }) };
  const premium: Cond = {
    op: 'test',
    value: expr('user.isPremium', { symbol: 'app#User.isPremium' }),
  };

  it('maps known tests, negations and platforms out of all six', () => {
    expect(conditionsOf(book(), { op: 'not', arg: web }, true, '!kIsWeb')).toEqual([
      {
        type: 'platform',
        value: 'not_web',
        expression: 'platform != web',
        platforms: ['android', 'ios', 'linux', 'macos', 'windows'],
      },
    ]);
    expect(conditionsOf(book(), premium, false, 'user.isPremium')).toEqual([
      { type: 'plan', value: 'not_premium', expression: 'plan != premium' },
    ]);
  });

  it('a && b gates by each part; an unknown test stays opaque, as written', () => {
    const flag: Cond = { op: 'test', value: expr('user.betaEnabled') };
    const facts = conditionsOf(
      book(),
      { op: 'and', args: [web, flag] },
      true,
      'kIsWeb && user.betaEnabled',
    );
    expect(facts.map((f) => [f.type, f.expression])).toEqual([
      ['platform', 'platform == web'],
      ['opaque', 'user.betaEnabled'],
    ]);
    // Not both: which one failed is unknown, so it is one opaque test.
    expect(conditionsOf(book(), { op: 'and', args: [web, flag] }, false, 'a && b')).toEqual([
      { type: 'opaque', value: '', expression: '!(a && b)' },
    ]);
  });

  it('guards are never conditions, alone or inside && ', () => {
    const mounted: Cond = {
      op: 'test',
      value: expr('mounted', { symbol: 'flutter#State.mounted' }),
    };
    expect(conditionsOf(book(), mounted, false, 'mounted')).toEqual([]);
    expect(conditionsOf(book(), { op: 'and', args: [mounted, premium] }, true, 'x')).toEqual([
      { type: 'plan', value: 'premium', expression: 'plan == premium' },
    ]);
  });

  it('a listener check is a state condition, written as in the code', () => {
    const is: Cond = { op: 'is', value: expr('state'), type: 'app#LoginSuccess' };
    expect(stateConditionsOf(book(), is, true)).toEqual([
      { type: 'state', value: 'login_success', expression: 'state is LoginSuccess' },
    ]);
    const signedIn: Cond = {
      op: 'test',
      value: expr('_session.signedIn', { symbol: 'app#Session.signedIn' }),
    };
    expect(stateConditionsOf(book(), { op: 'not', arg: signedIn }, true)).toEqual([
      { type: 'state', value: 'not_signed_in', expression: '!_session.signedIn' },
    ]);
    const eq: Cond = {
      op: 'eq',
      left: expr('next'),
      right: { t: 'const', symbol: 'app#AuthState.signedIn', value: expr('AuthState.signedIn') },
    };
    expect(stateConditionsOf(book(), eq, true)[0]?.value).toBe('signed_in');
  });

  it("an else-if chain keeps each branch's own type test", () => {
    const success: Cond = { op: 'is_not', value: expr('state'), type: 'app#Success' };
    const failure: Cond = { op: 'is', value: expr('state'), type: 'app#Failure' };
    const other: Cond = { op: 'test', value: expr('flag') };
    expect(chainConditions([success, failure, other])).toEqual([failure, other]);
    // Without a positive test on the same value, the negation is the condition.
    expect(chainConditions([success])).toEqual([success]);
  });

  it('rebuilds a call as written, with single-quoted strings', () => {
    const call = inv(
      'dart:core#String.startsWith',
      { '0': lit('camp-') },
      { receiver: expr('id') },
    );
    expect(sourceOf({ op: 'test', value: call })).toBe("id.startsWith('camp-')");
    expect(
      conditionsOf(
        book(),
        { op: 'test', value: call },
        false,
        sourceOf({ op: 'test', value: call }),
      ),
    ).toEqual([{ type: 'opaque', value: '', expression: "!id.startsWith('camp-')" }]);
  });

  it('names a top-level function without its package', () => {
    const call = inv('my_app#pickFund', { context: expr('context') });
    expect(sourceOf({ op: 'ne', left: call, right: lit(null) })).toBe(
      'pickFund(context: context) != null',
    );
  });

  it('gives different state checks with one name different ids', () => {
    const ids = (checks: [string, string][]) =>
      [...stateValues(checks)].map(([k, v]) => [(JSON.parse(k) as string[])[1], v]);
    // One expression keeps its short name, wherever it is used.
    expect(ids([['failed', '_payment.failed']])).toEqual([['_payment.failed', 'failed']]);
    // Two: each is qualified by what its path doesn't share with the other.
    expect(
      ids([
        ['error', 'widget.viewModel.login.error'],
        ['error', 'widget.viewModel.updateItineraryConfig.error'],
        ['not_error', '!widget.viewModel.login.error'],
      ]),
    ).toEqual([
      ['widget.viewModel.login.error', 'login_error'],
      ['widget.viewModel.updateItineraryConfig.error', 'update_itinerary_config_error'],
      ['!widget.viewModel.login.error', 'not_error'],
    ]);
    // Paths that can't tell them apart (one has no path): numbered in expression order.
    expect(
      ids([
        ['done', 'done'],
        ['done', 'a.done'],
      ]),
    ).toEqual([
      ['a.done', 'done_1'],
      ['done', 'done_2'],
    ]);
    expect(stateValues([]).size).toBe(0);
  });
});

describe('bindings', () => {
  const button: Declaration = {
    decl: 'package:app/b.dart#Button',
    symbol: 'app#Button',
    kind: 'class',
    supertypes: [],
    params: [
      { name: 'label', field: 'app#Button.label' },
      { name: 'onTap', index: 0, field: 'app#Button.onTap' },
    ],
    span,
  };

  it('puts named and positional arguments in place of fields and parameters', () => {
    const tap: Ncm = { t: 'closure', handle: 'closure:lib/a.dart:9:1', params: [], returns: [] };
    const call = inv('app#Button', { label: lit('Save'), '0': tap });
    const b = bindArgs(call, button, { file: 'lib/a.dart', line: 9, inferred: true });
    const tree = inv('flutter#ElevatedButton', {
      onPressed: expr('onTap', { symbol: 'app#Button.onTap' }),
      child: inv('flutter#Text', { '0': expr('label', { param: 'label' }) }),
    });
    const bound = bind(tree, b) as Invoke;
    expect(bound.args.onPressed).toBe(tap);
    expect((bound.args.child as Invoke).args['0']).toEqual(lit('Save'));
    // The value remembers the call site it was passed in at.
    expect(originOf(tap)).toEqual({ file: 'lib/a.dart', line: 9, inferred: true });
  });

  it('a closure keeps its bindings; nothing bound changes nothing', () => {
    const inner: Ncm = {
      t: 'closure',
      handle: 'h',
      params: [],
      returns: [expr('x', { param: 'x' })],
    };
    expect(bind(inner, NO_BINDINGS)).toBe(inner);
    const b = { fields: new Map(), params: new Map([['x', lit('1')]]) };
    const copy = bind(inner, b);
    expect(copy).not.toBe(inner);
    expect(bindingsOf(copy).params.get('x')).toEqual(lit('1'));
    expect(bindingsOf(inner)).toBe(NO_BINDINGS);
  });

  it('`this` is the item a getter is read on', () => {
    const self: Ncm = { t: 'const', symbol: 'app#Speed.fast', value: inv('app#Speed') };
    const test = expr('this', { type: 'app#Speed' });
    const b = { fields: new Map(), params: new Map(), self };
    expect(bind(test, b)).toBe(self);
    // Only a plain `this`: a field read through it is bound by its symbol, as always.
    const field = expr('this.label', { symbol: 'app#Speed.label' });
    expect(bind(field, b)).toBe(field);
    expect(bind(test, NO_BINDINGS)).toBe(test);
  });

  it('a test keeps the place it is written at when values are put in it', () => {
    const value = expr('busy', { param: 'busy' });
    const b = { fields: new Map(), params: new Map([['busy', expr('widget.busy')]]) };
    const test: Cond = { op: 'test', value };
    const tests: Cond[] = [
      { ...test, span },
      { op: 'not', arg: test, span },
      { op: 'and', args: [test, test], span },
      { op: 'or', args: [test, test], span },
      { op: 'is', value, type: 'app#Busy', span },
      { op: 'is_not', value, type: 'app#Busy', span },
      { op: 'eq', left: value, right: lit('x'), span },
    ];
    for (const t of tests) {
      const bound = bindCond(t, b);
      expect(bound.span).toEqual(span);
      expect(JSON.stringify(bound)).toContain('widget.busy');
      expect(JSON.stringify(bound)).not.toContain('param');
    }
    // One with no place of its own still has none.
    expect(bindCond(test, b)).not.toHaveProperty('span');
  });

  it('an argument that is not passed stays unbound (never guessed)', () => {
    const b = bindArgs(inv('app#Button'), button, { file: 'f', line: 1, inferred: true });
    const field = expr('label', { symbol: 'app#Button.label' });
    expect(bind(field, b)).toBe(field);
  });
});

describe('screen texts', () => {
  const fact = (value: string): CondFact => ({ type: 'opaque', value: '', expression: value });
  const gate = (line: number, expression: string) => ({
    facts: [fact(expression)],
    file: 'lib/a.dart',
    line,
  });
  const wide = gate(3, 'wide');
  const narrow = gate(3, '!wide');
  const empty = gate(5, 'items.isEmpty');

  it('a text on both sides of a test does not depend on it', () => {
    expect(
      mergeShown([
        { id: 'a', gates: [wide, empty] },
        { id: 'b', gates: [wide] },
        { id: 'a', gates: [narrow, empty] },
        { id: 'b', gates: [narrow] },
      ]),
    ).toEqual([
      { id: 'a', gates: [empty] },
      { id: 'b', gates: [] },
    ]);
  });

  it('needs only the fewest tests it is shown under; other places stay apart', () => {
    expect(
      mergeShown([
        { id: 'a', gates: [wide, empty] },
        { id: 'a', gates: [empty] },
        { id: 'c', gates: [wide] },
        { id: 'c', gates: [empty] }, // two different tests: both kept
        { id: 'd', gates: [wide, empty] },
        { id: 'd', gates: [narrow] }, // not the same tests otherwise: both kept
      ]),
    ).toEqual([
      { id: 'a', gates: [empty] },
      { id: 'c', gates: [wide] },
      { id: 'c', gates: [empty] },
      { id: 'd', gates: [wide, empty] },
      { id: 'd', gates: [narrow] },
    ]);
  });

  it('an else-if chain shown in every branch has no test left', () => {
    const second = gate(4, 'b');
    const notSecond = gate(4, '!b');
    expect(
      mergeShown([
        { id: 'a', gates: [wide] },
        { id: 'a', gates: [narrow, second] },
        { id: 'a', gates: [narrow, notSecond] },
      ]),
    ).toEqual([{ id: 'a', gates: [] }]);
    expect(mergeShown([])).toEqual([]);
  });
});

describe('loops over known lists', () => {
  const span = { file: 'lib/a.dart', line: 3 };
  const lit = (value: string): Ncm => ({ t: 'literal', value });
  const repeat = (source: Ncm, each: string | null = 'item') =>
    ({ t: 'repeat', source, item: lit('x'), span, ...(each ? { each } : {}) }) as const;
  const list = (n: number): Ncm => ({
    t: 'list',
    items: Array.from({ length: n }, (_, i) => lit(`v${i}`)),
  });

  it('walks a written or constant list item by item, up to 30 items', () => {
    expect(loopList(repeat(list(2)))).toHaveLength(2);
    expect(loopList(repeat({ t: 'const', symbol: 'app#xs', value: list(30) }))).toHaveLength(30);
    expect(loopList(repeat(list(31)))).toBeUndefined(); // over the cap: one template
    expect(loopList(repeat(list(0)))).toBeUndefined();
    expect(loopList(repeat({ t: 'expr', source: 'items' }))).toBeUndefined(); // runtime
    expect(loopList(repeat(list(2), null))).toBeUndefined(); // no variable to fill in
  });

  it('puts the item in place of its variable, and its fields for `item.field`', () => {
    const item: Ncm = { t: 'invoke', symbol: 'app#Item', decl: null, args: {}, span };
    const b = eachBinding('item', { item, fields: new Map([['app#Item.label', lit('Feed')]]) });
    const whole: Ncm = { t: 'expr', source: 'item', each: 'item' };
    const field: Ncm = { t: 'expr', source: 'item.label', symbol: 'app#Item.label', each: 'item' };
    const unknown: Ncm = { t: 'expr', source: 'item.id', symbol: 'app#Item.id', each: 'item' };
    const other: Ncm = { t: 'expr', source: 'x.label', symbol: 'app#Item.label' };
    const inner: Ncm = { t: 'expr', source: 'o.label', symbol: 'app#Item.label', each: 'o' };
    expect(bind(whole, b)).toBe(item);
    expect(bind(field, b)).toEqual(lit('Feed'));
    expect(bind(unknown, b)).toBe(unknown); // a field the constructor doesn't set: runtime
    expect(bind(other, b)).toBe(other); // not the loop variable: never guessed
    expect(bind(inner, b)).toBe(inner); // another loop's variable
    // A handler built in the loop keeps the item for when it is traced.
    const closure: Ncm = { t: 'closure', handle: 'c', params: [], returns: [field] };
    const bound = bind(closure, b);
    expect(bound.t === 'closure' && bound.returns[0]).toEqual(lit('Feed'));
    expect(bindingsOf(bound).each?.get('item')?.item).toBe(item);
  });

  it('binds arguments without a site for a lookahead: no origin is recorded', () => {
    const arg: Ncm = lit('Feed');
    const call: Ncm = { t: 'invoke', symbol: 'app#Bar', decl: null, args: { label: arg }, span };
    const callee: Declaration = {
      decl: 'd',
      symbol: 'app#Bar',
      kind: 'class',
      supertypes: [],
      params: [{ name: 'label', field: 'app#Bar.label' }],
      span,
    };
    expect(bindArgs(call, callee).fields.get('app#Bar.label')).toBe(arg);
    expect(originOf(arg)).toBeUndefined();
  });
});

describe('final string ids', () => {
  const fact = (
    id: string,
    values: Record<string, string>,
    line: number,
    key: string | null = null,
  ) =>
    ({
      id,
      kind: 'string',
      source: { file: 'lib/a.dart', line, extractor: 'test', confidence: 'exact' },
      key,
      values,
    }) as StringFact;
  const lit = (text: string, line: number) =>
    fact(
      `string.lit.${text.toLowerCase().replace(/[^a-z]+/g, '_')}\u0000${text}`,
      { en: text },
      line,
    );

  it('keeps the plain slug when one text has it', () => {
    const out = finalStringIds([lit('Save', 3), lit('Save', 1)], 'en');
    expect(out.strings).toEqual([fact('string.lit.save', { en: 'Save' }, 1)]);
    expect(out.ids.get('string.lit.save\u0000Save')).toBe('string.lit.save');
    expect(out.collisions).toEqual([]);
  });

  it('gives texts that slug alike an id by content each, losing neither', () => {
    const out = finalStringIds([lit('Destination', 1), lit('DESTINATION', 2)], 'en');
    const ids = out.strings.map((s) => s.id).sort();
    expect(ids).toHaveLength(2);
    expect(ids.every((id) => /^string\.lit\.destination-[0-9a-f]{8}$/.test(id))).toBe(true);
    expect(out.strings.map((s) => s.values.en).sort()).toEqual(['DESTINATION', 'Destination']);
    // The id depends on the text only: the same text gets it in any order.
    const again = finalStringIds([lit('DESTINATION', 9), lit('Destination', 8)], 'en');
    expect(again.ids.get('string.lit.destination\u0000Destination')).toBe(
      out.ids.get('string.lit.destination\u0000Destination'),
    );
  });

  it('merges a text written in code with the same text from a platform file', () => {
    const plist = fact('string.lit.take_photos', { en: 'Take photos', de: 'Fotos machen' }, 4);
    const out = finalStringIds([plist, lit('Take photos', 7)], 'en');
    expect(out.strings).toHaveLength(1);
    expect(out.strings[0]?.values).toEqual({ en: 'Take photos', de: 'Fotos machen' });
    expect(out.ids.get('string.lit.take_photos')).toBe('string.lit.take_photos');
  });

  it('leaves l10n keys alone, even when a literal slugs like one', () => {
    const key = fact('string.save', { en: 'Save', de: 'Speichern' }, 1, 'save');
    const out = finalStringIds([key, lit('Save', 2), lit('SAVE', 3)], 'en');
    expect(out.strings.map((s) => s.id)).toContain('string.save');
    expect(out.strings).toHaveLength(3);
    expect(out.collisions).toEqual([]);
  });

  it('handles no strings and texts made only of punctuation', () => {
    expect(finalStringIds([], 'en')).toEqual({ strings: [], ids: new Map(), collisions: [] });
    const out = finalStringIds(
      [fact('string.lit._\u0000—', { en: '—' }, 1), fact('string.lit._\u0000•', { en: '•' }, 2)],
      'en',
    );
    expect(new Set(out.strings.map((s) => s.id)).size).toBe(2);
  });
});

describe('text and ids', () => {
  it('constant text reads through constants; runtime values have none', () => {
    expect(constText({ t: 'const', symbol: 'app#L.save', value: lit('Save') })).toBe('Save');
    expect(constText(expr('user.name'))).toBeUndefined();
    expect(constText(lit(3))).toBeUndefined();
  });

  it('a known text changed before it is shown is that text, changed', () => {
    const used: StringFact[] = [];
    const env: TextEnv = {
      book: book({ textChanges: new Map([['dart:core#String.toUpperCase', 'upper']]) }),
      types: { supertypes: () => [] },
      defaultLocale: 'en',
      table: new Map(),
      symbolAt: () => undefined,
      use: (f) => used.push(f),
      accessorKey: () => undefined,
    };
    const upper = (receiver: Ncm) =>
      textId(
        env,
        inv('dart:core#String.toUpperCase', {}, { receiver, type: 'dart:core#String' }),
        span,
      );
    expect(upper({ t: 'literal', value: 'Gifting', span })).toBe('string.lit.gifting\u0000GIFTING');
    expect(used.at(-1)?.values).toEqual({ en: 'GIFTING' });
    expect(upper(expr('user.name'))).toBeNull(); // a runtime value stays unknown
    expect(upper(lit(''))).toBeNull();
    // A method no profile names is still a runtime value.
    expect(
      textId(env, inv('dart:core#String.padLeft', {}, { receiver: lit('x') }), span),
    ).toBeNull();
  });

  it('a known number made whole is shown as text, also inside a template', () => {
    const env: TextEnv = {
      book: book({ textChanges: new Map([['dart:core#num.toInt', 'int']]) }),
      types: { supertypes: () => [] },
      defaultLocale: 'en',
      table: new Map(),
      symbolAt: () => undefined,
      use: () => undefined,
      accessorKey: () => undefined,
    };
    const toInt = (receiver: Ncm) =>
      inv('dart:core#num.toInt', {}, { receiver, type: 'dart:core#int' });
    const percent = (receiver: Ncm): Ncm => ({
      t: 'template',
      parts: [toInt(receiver), lit('%')],
      span,
    });
    expect(knownText(env, percent(lit(25.5)))).toBe('25%');
    expect(knownText(env, percent(lit(-0.5)))).toBe('0%');
    expect(knownText(env, percent(expr('share')))).toBeUndefined(); // a runtime value
    expect(knownText(env, toInt(lit('25')))).toBeUndefined(); // not a number
    expect(textId(env, percent(lit(10)), span)).toBe('string.lit.10\u000010%');
    expect(textId(env, percent(expr('share')), span)).toBe('string.lit.value\u0000{value}%');
  });

  it('screen ids drop the suffix and become snake_case', () => {
    expect(screenSlug('ForgotPasswordScreen')).toBe('forgot_password');
    expect(screenSlug('_SettingsPage')).toBe('settings');
    expect(screenSlug('HTMLView')).toBe('html');
    expect(screenSlug('Screen')).toBe('screen');
  });
});

describe('missing parts on actions (schema)', () => {
  const action = (unresolved: unknown) => ({
    id: 'action.inbox.archive',
    kind: 'action',
    source: { file: 'lib/a.dart', line: 3, extractor: 'x', confidence: 'inferred' },
    hash: { meaning: '00000000', text: '00000000' },
    element: 'button',
    label: null,
    unresolved,
  });

  it('marks a missing label with candidates and a missing effect, sorted by part', () => {
    const ok = ArtifactNode.safeParse(
      action([
        { part: 'effect', reason: 'runtime_value', symbol: 'app#Inbox.onArchive' },
        { part: 'label', reason: 'native_code', candidates: ['string.lit.archive'] },
      ]),
    );
    expect(ok.success).toBe(true);
  });

  it('rejects unsorted or repeated parts, empty lists and candidates that are not strings', () => {
    const bad = [
      [
        { part: 'label', reason: 'budget' },
        { part: 'effect', reason: 'budget' },
      ],
      [
        { part: 'effect', reason: 'budget' },
        { part: 'effect', reason: 'runtime_value' },
      ],
      [],
      [{ part: 'label', reason: 'budget', candidates: ['action.x.y'] }],
      [{ part: 'label', reason: 'guess' }],
    ];
    for (const u of bad) expect(ArtifactNode.safeParse(action(u)).success).toBe(false);
  });
});

describe('reading through the helper', () => {
  it('a declaration the helper cannot find reads as nothing and is listed, other errors stop', async () => {
    const answers: Record<string, () => unknown> = {
      'calls:gone': () => {
        throw new HelperError('calls', RPC_ERRORS.unknown_decl, 'No declaration for gone');
      },
      'uiTree:gone': () => {
        throw new HelperError('uiTree', RPC_ERRORS.unknown_decl, 'No declaration for gone');
      },
      'calls:broken': () => {
        throw new HelperError('calls', RPC_ERRORS.internal_error, 'boom');
      },
    };
    const helper = {
      request: (method: string, params: Record<string, string>) =>
        Promise.resolve().then(() => {
          const answer = answers[`${method}:${Object.values(params)[0] ?? ''}`];
          if (!answer) throw new Error(`unexpected ${method}`);
          return answer();
        }),
      close: () => Promise.resolve(),
    } as unknown as Helper;
    const q = helperQuery(helper);
    expect(await q.calls('gone')).toEqual([]);
    expect(await q.uiTree('gone')).toBeNull();
    expect(q.unread).toEqual(['gone', 'gone']);
    await expect(q.calls('broken')).rejects.toThrow('boom');
  });
});

describe('app code index', () => {
  const file = 'lib/a.dart';

  function decl(
    symbol: string,
    kind: Declaration['kind'],
    line: number,
    supertypes: string[] = [],
  ): Declaration {
    const name = symbol.slice(symbol.indexOf('#') + 1);
    return {
      decl: `package:app/a.dart#${name}`,
      symbol,
      kind,
      supertypes,
      span: { file, line },
    };
  }

  function call(symbol: string, line: number, extra: Partial<Invoke> = {}): Invoke {
    return { t: 'invoke', symbol, decl: null, args: {}, span: { file, line }, ...extra };
  }

  function callsOf(callNode: Invoke, extra: { set?: true } = {}): Call {
    return { call: callNode, conditions: [], ...extra };
  }

  function filesOf(list: readonly Declaration[]): Map<string, Declaration[]> {
    const files = new Map<string, Declaration[]>();
    for (const d of list) {
      const got = files.get(d.span.file) ?? [];
      got.push(d);
      files.set(d.span.file, got);
    }
    return files;
  }

  function symbolAtOf(files: ReadonlyMap<string, readonly Declaration[]>) {
    return (at: string, line: number): string | undefined => {
      let found: Declaration | undefined;
      for (const d of files.get(at) ?? []) {
        if (d.span.line <= line && (found === undefined || d.span.line >= found.span.line)) {
          found = d;
        }
      }
      return found?.symbol.slice(found.symbol.indexOf('#') + 1);
    };
  }

  function fakeQuery(parts: {
    trees?: Readonly<Record<string, Ncm | null>>;
    calls?: Readonly<Record<string, readonly Call[]>>;
    values?: Readonly<Record<string, Ncm>>;
  }): CodeQuery {
    return {
      unread: [],
      files: () => Promise.resolve([]),
      declarations: () => Promise.resolve([]),
      resolve: () => Promise.resolve(null),
      uiTree: (handle) => Promise.resolve(parts.trees?.[handle] ?? null),
      constValue: (handle) => Promise.resolve(parts.values?.[handle] ?? { t: 'expr', source: 'x' }),
      calls: (handle) => Promise.resolve([...(parts.calls?.[handle] ?? [])]),
      strings: () => Promise.reject(new Error('strings is read once, in the inventory')),
    };
  }

  function row(edge: CodeEdge): string {
    return `${edge.kind} ${edge.from} -> ${edge.to} ${edge.file}:${edge.line}`;
  }

  function expectSorted(index: CodeIndex): void {
    const cmp = (a: readonly (string | number)[], b: readonly (string | number)[]): number => {
      for (let i = 0; i < a.length; i++) {
        const x = a[i];
        const y = b[i];
        if (x === undefined || y === undefined || x === y) continue;
        return x < y ? -1 : 1;
      }
      return 0;
    };
    const decls = (d: CodeDecl) => [d.file, d.line, d.kind, d.symbol];
    const edges = (e: CodeEdge) => [e.file, e.line, e.kind, e.from, e.to];
    expect([...index.declarations].sort((a, b) => cmp(decls(a), decls(b)))).toEqual(
      index.declarations,
    );
    expect([...index.edges].sort((a, b) => cmp(edges(a), edges(b)))).toEqual(index.edges);
  }

  it('keeps app calls, constructors, tear-offs and lambdas, and drops the SDK', async () => {
    const store = decl('app#Store', 'class', 1);
    const named = decl('app#Store.named', 'constructor', 2);
    const save = decl('app#Store.save', 'method', 3);
    const saved = decl('app#Store.saved', 'field', 4);
    const record = decl('app#record', 'function', 5);
    const logLine = decl('app#logLine', 'function', 6);
    const later = decl('app#later', 'function', 7);
    const neverCalled = decl('app#neverCalled', 'function', 8);
    const home = decl('app#Home', 'class', 9, ['flutter#StatelessWidget']);
    const build = decl('app#Home.build', 'method', 10);
    const make = decl('app#make', 'function', 11);
    const shown = decl('app#shown', 'function', 12);
    const list = [
      store,
      named,
      save,
      saved,
      record,
      logLine,
      later,
      neverCalled,
      home,
      build,
      make,
      shown,
    ];
    const files = filesOf(list);
    const torn: Ncm = {
      t: 'closure',
      handle: record.decl,
      symbol: record.symbol,
      decl: record.decl,
      params: [],
      // The torn-off body, inlined. It belongs to record, not to the function that passes it.
      returns: [call(logLine.symbol, 5)],
    };
    const lambda: Ncm = {
      t: 'closure',
      handle: 'closure:lib/a.dart:10:5',
      params: [],
      returns: [],
    };
    const env = {
      query: fakeQuery({
        trees: {
          [make.decl]: {
            t: 'ref',
            symbol: shown.symbol,
            decl: shown.decl,
            span: { file, line: 11 },
          },
        },
        calls: {
          [store.decl]: [callsOf(call(record.symbol, 2))],
          [save.decl]: [
            callsOf(call(saved.symbol, 3, { args: { value: call(record.symbol, 3) } }), {
              set: true,
            }),
          ],
          [later.decl]: [callsOf(call('flutter#scheduleMicrotask', 7, { args: { '0': torn } }))],
          [build.decl]: [
            callsOf(
              call(store.symbol, 10, { decl: store.decl, modifiers: [call(shown.symbol, 10)] }),
            ),
            callsOf(call(named.symbol, 10, { decl: store.decl })),
            callsOf(call('flutter#ElevatedButton', 10, { args: { onPressed: lambda } })),
          ],
          'closure:lib/a.dart:10:5': [callsOf(call(save.symbol, 10))],
          [make.decl]: [
            callsOf(call('flutter#Text', 11)),
            callsOf(call('fancy#Box', 11)),
            callsOf(call(record.symbol, 11)),
            callsOf(call(record.symbol, 11)),
          ],
        },
      }),
      files,
      symbolAt: symbolAtOf(files),
    };
    const index = await codeIndex(env);
    expect(await codeIndex(env)).toEqual(index);
    expectSorted(index);
    expect(index.declarations.map((d) => `${d.kind} ${d.symbol}`)).toEqual([
      'class Store',
      'constructor Store.named',
      'method Store.save',
      'field Store.saved',
      'function record',
      'function logLine',
      'function later',
      'function neverCalled',
      'class Home',
      'method Home.build',
      'function make',
      'function shown',
    ]);
    expect(index.edges.map(row)).toEqual([
      'call Store.named -> record lib/a.dart:2',
      'call Store.save -> record lib/a.dart:3',
      'tear_off later -> record lib/a.dart:7',
      'call Home.build -> Store.save lib/a.dart:10',
      'call Home.build -> shown lib/a.dart:10',
      'construct Home.build -> Store lib/a.dart:10',
      'construct Home.build -> Store.named lib/a.dart:10',
      'call make -> record lib/a.dart:11',
      'call make -> shown lib/a.dart:11',
    ]);
    expect(index.edges.some((e) => e.to === 'logLine' || e.to === 'Store.saved')).toBe(false);
    expect(JSON.stringify(index)).not.toContain('loading');
  });

  it('records the nearest app method an override replaces, not the SDK', async () => {
    const grand = decl('app#Grand', 'class', 1);
    const grandTitle = decl('app#Grand.title', 'method', 2);
    const parent = decl('app#Parent', 'class', 4, ['app#Grand', 'dart:core#Object']);
    const parentTitle = decl('app#Parent.title', 'method', 5);
    const child = decl('app#Child', 'class', 7, [
      'app#Parent',
      'app#Grand',
      'flutter#StatelessWidget',
    ]);
    const childTitle = decl('app#Child.title', 'method', 8);
    const childBuild = decl('app#Child.build', 'method', 9);
    const a = decl('app#A', 'class', 11);
    const aGo = decl('app#A.go', 'method', 12);
    const b = decl('app#B', 'class', 14);
    const bGo = decl('app#B.go', 'method', 15);
    const c = decl('app#C', 'class', 17, ['app#A', 'app#B']);
    const cGo = decl('app#C.go', 'method', 18);
    const base = decl('app#Base', 'class', 20);
    const baseValue = decl('app#Base.value', 'getter', 21);
    const sub = decl('app#Sub', 'class', 23, ['app#Base']);
    const subValue = decl('app#Sub.value', 'field', 24);
    const list = [
      grand,
      grandTitle,
      parent,
      parentTitle,
      child,
      childTitle,
      childBuild,
      a,
      aGo,
      b,
      bGo,
      c,
      cGo,
      base,
      baseValue,
      sub,
      subValue,
    ];
    const files = filesOf(list);
    const index = await codeIndex({ query: fakeQuery({}), files, symbolAt: symbolAtOf(files) });
    expectSorted(index);
    expect(index.edges.map(row)).toEqual([
      'override Parent.title -> Grand.title lib/a.dart:5',
      'override Child.title -> Parent.title lib/a.dart:8',
      'override C.go -> A.go lib/a.dart:18',
      'override C.go -> B.go lib/a.dart:18',
      'override Sub.value -> Base.value lib/a.dart:24',
    ]);
  });

  it('reads a tear-off stored in a final field, and not the field write itself', async () => {
    const store = decl('app#Store', 'class', 1);
    const action = decl('app#Store.action', 'field', 3);
    const count = decl('app#Store.count', 'field', 4);
    const record = decl('app#record', 'function', 5);
    const logLine = decl('app#logLine', 'function', 9);
    const list = [store, action, count, record, logLine];
    const files = filesOf(list);
    const index = await codeIndex({
      query: fakeQuery({
        values: {
          [action.decl]: {
            t: 'const',
            symbol: action.symbol,
            span: { file, line: 3 },
            value: {
              t: 'closure',
              handle: record.decl,
              symbol: record.symbol,
              decl: record.decl,
              params: [],
              returns: [call(logLine.symbol, 5)],
            },
          },
        },
      }),
      files,
      symbolAt: symbolAtOf(files),
    });
    expect(index.edges.map(row)).toEqual(['tear_off Store.action -> record lib/a.dart:3']);
  });
});

describe('what the app can run', () => {
  const d = (symbol: string, kind: CodeDecl['kind']): CodeDecl => ({
    symbol,
    kind,
    file: 'lib/a.dart',
    line: 1,
  });
  const e = (kind: CodeEdge['kind'], from: string, to: string): CodeEdge => ({
    kind,
    from,
    to,
    file: 'lib/a.dart',
    line: 1,
  });
  const index: CodeIndex = {
    declarations: [
      d('main', 'function'),
      d('App', 'class'),
      d('App.build', 'method'),
      d('router', 'variable'),
      d('Page', 'class'),
      d('Page.fromId', 'constructor'),
      d('Page.build', 'method'),
      d('Base', 'class'),
      d('Base.open', 'method'),
      d('Tools', 'class'),
      d('Tools.helper', 'method'),
      d('Dead', 'class'),
      d('Dead.build', 'method'),
      d('unused', 'function'),
    ],
    edges: [
      e('construct', 'main', 'App'),
      e('read', 'App.build', 'router'),
      e('construct', 'router', 'Page.fromId'),
      e('construct', 'unused', 'Dead'),
      e('construct', 'Dead.build', 'App'),
      e('override', 'Page.build', 'Base.open'),
    ],
  };

  it('starts at main and runs every member of a class it creates', () => {
    const live = liveDeclarations(index, new Map([['Page', ['Base']]]));
    expect([...live].sort()).toEqual([
      'App',
      'App.build',
      'Base',
      'Base.open',
      'Page',
      'Page.build',
      'Page.fromId',
      'main',
      'router',
    ]);
  });

  it('leaves out what only dead code creates, and an app without main', () => {
    const live = liveDeclarations(index);
    expect(live.has('Dead')).toBe(false);
    expect(live.has('Tools.helper')).toBe(false);
    expect(live.has('Base.open')).toBe(false);
    expect(liveDeclarations({ declarations: [d('App', 'class')], edges: [] }).size).toBe(0);
  });
});

describe('where a tap reaches', () => {
  const index: CodeIndex = {
    declarations: [
      { symbol: 'Wallet.add', kind: 'method', file: 'lib/rules.dart', line: 3 },
      { symbol: 'Wallet', kind: 'class', file: 'lib/rules.dart', line: 2 },
      { symbol: 'Rewards.release', kind: 'method', file: 'lib/rules.dart', line: 7 },
      { symbol: 'HomeScreen.build', kind: 'method', file: 'lib/home.dart', line: 10 },
      { symbol: 'DetailsScreen', kind: 'class', file: 'lib/details.dart', line: 4 },
      { symbol: 'Note.title', kind: 'method', file: 'lib/logic.dart', line: 30 },
      { symbol: 'LongNote.title', kind: 'method', file: 'lib/logic.dart', line: 35 },
    ],
    edges: [
      { kind: 'call', from: 'Rewards.release', to: 'Wallet.add', file: 'lib/rules.dart', line: 7 },
      { kind: 'construct', from: 'Rewards.release', to: 'Wallet', file: 'lib/rules.dart', line: 7 },
      { kind: 'call', from: 'Wallet.add', to: 'Rewards.release', file: 'lib/rules.dart', line: 3 },
      {
        kind: 'call',
        from: 'HomeScreen.build',
        to: 'Rewards.release',
        file: 'lib/home.dart',
        line: 20,
      },
      {
        kind: 'construct',
        from: 'HomeScreen.build',
        to: 'DetailsScreen',
        file: 'lib/home.dart',
        line: 14,
      },
      {
        kind: 'override',
        from: 'LongNote.title',
        to: 'Note.title',
        file: 'lib/logic.dart',
        line: 35,
      },
    ],
  };
  const skip = (decl: CodeDecl) =>
    decl.symbol.endsWith('.build') || decl.symbol === 'DetailsScreen';

  it('lists the handler and the app function it calls, and stops at a widget', () => {
    expect(functionsReached(['Rewards.release'], index, skip)).toEqual([
      { symbol: 'Wallet.add', file: 'lib/rules.dart', line: 3 },
      { symbol: 'Rewards.release', file: 'lib/rules.dart', line: 7 },
    ]);
    expect(functionsReached(['DetailsScreen'], index, skip)).toEqual([]);
    expect(functionsReached(['HomeScreen.build'], index, skip)).toEqual([]);
    expect(functionsReached(['LongNote.title'], index, skip)).toEqual([
      { symbol: 'LongNote.title', file: 'lib/logic.dart', line: 35 },
    ]);
  });
});

describe('texts from the app’s methods and plurals (slang, any app)', () => {
  const env = (over: Partial<TextEnv> = {}): TextEnv => ({
    book: book(),
    types: { supertypes: () => [] },
    defaultLocale: 'en',
    table: new Map(),
    symbolAt: () => undefined,
    use: () => undefined,
    accessorKey: () => undefined,
    ...over,
  });
  const welcome = {
    body: { t: 'template', parts: [lit('Welcome back, '), expr('name', { param: 'name' })] } as Ncm,
    params: [{ name: 'name', index: 0 }],
  };

  it('a method returning a template on its parameters shows that text, known arguments in place', () => {
    const e = env({ methods: new Map([['h#welcome', welcome]]) });
    const call = (arg: Ncm) => inv('app#Labels.welcome', { '0': arg }, { decl: 'h#welcome' });
    expect(shownText(e, call(expr('user')))).toBe('Welcome back, {name}');
    expect(shownText(e, call(lit('Sam')))).toBe('Welcome back, Sam');
    // A method the engine didn't read (it returns a runtime value) shows nothing known.
    expect(
      shownText(e, inv('app#Labels.plain', { '0': lit('Sam') }, { decl: 'h#plain' })),
    ).toBeUndefined();
  });

  it('a call choosing among CLDR plural forms is one ICU text', () => {
    const e = env();
    const n = expr('n', { param: 'n' });
    const forms = {
      '0': n,
      one: { t: 'template', parts: [n, lit(' item')] } as Ncm,
      other: { t: 'template', parts: [n, lit(' items')] } as Ncm,
      name: lit('items'), // `Intl.plural`'s other named arguments aren't forms
    };
    expect(pluralText(e, inv('intl#Intl.plural', forms))).toBe(
      '{n, plural, one{{n} item} other{{n} items}}',
    );
    // `other` alone, or a form that isn't text, is no plural.
    expect(pluralText(e, inv('intl#Intl.plural', { '0': n, other: lit('x') }))).toBeUndefined();
    expect(
      pluralText(e, inv('intl#Intl.plural', { '0': n, one: expr('a'), other: expr('b') })),
    ).toBeUndefined();
  });

  it('a translation key wins over the method’s own text', () => {
    const fact = {
      id: 'string.home.greeting',
      kind: 'string' as const,
      source: {
        file: 'lib/i18n/en.json',
        line: 2,
        extractor: 'resources:slang',
        confidence: 'exact' as const,
      },
      key: 'home.greeting',
      values: { en: 'Hello, {name}' },
    };
    const e = env({
      table: new Map([[fact.id, fact]]),
      methods: new Map([['h#greeting', welcome]]),
      accessorKey: (s) => (s === 'app#T$home.greeting' ? 'home.greeting' : undefined),
    });
    const call = inv('app#T$home.greeting', { name: expr('user') }, { decl: 'h#greeting' });
    expect(textId(e, call, span)).toBe('string.home.greeting');
  });
});
