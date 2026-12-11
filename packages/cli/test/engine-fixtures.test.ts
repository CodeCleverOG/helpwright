/**
 * The extraction engine on real fixtures, for what a plain scan doesn't show: `helpwright.yaml`
 * excludes and the dependency-code budget. Every fixture's full output is compared with its golden
 * artifacts, and rescanned for determinism, by the scans in `fixtures-flutter.test.ts`. Runs with
 * `pnpm test:fixtures` (needs Flutter and the built helper).
 */
import { HelpwrightConfig } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import { buildArtifacts } from '../src/artifacts/build.ts';
import type { Extraction } from '../src/engine/extract.ts';
import { runEngineOn } from './engine-fixture.ts';

function asArtifacts(e: Extraction, name: string) {
  return buildArtifacts(e, {
    toolVersion: '0.0.0',
    app: { name, version: null, root: '.' },
    platforms: ['android', 'ios'],
    defaultLocale: 'en',
    profiles: ['flutter/core'],
    toolchain: { dart: '0', flutter: '0' },
  });
}

const enabled = process.env.HELPWRIGHT_FLUTTER_TESTS === '1';

describe.runIf(enabled)('helpwright.yaml exclude', () => {
  it('excluded screens and folders never enter the artifacts, nor do edges to them', async () => {
    const config = HelpwrightConfig.parse({
      exclude: { screens: ['SettingsScreen'], paths: ['lib/screens/details_screen.dart'] },
    });
    const artifacts = asArtifacts(await runEngineOn('nav_navigator', config), 'nav_navigator');
    const ids = artifacts.nodes.map((n) => n.id);
    expect(ids).not.toContain('screen.settings');
    expect(ids).not.toContain('action.settings.about');
    expect(ids).not.toContain('screen.details');
    expect(ids).not.toContain('action.details.done');
    // The buttons that led there stay; their edges to the excluded screens are gone.
    expect(ids).toContain('action.home.settings');
    const targets = artifacts.edges.filter((e) => e.type === 'navigates_to').map((e) => e.to);
    expect(targets).not.toContain('screen.settings');
    expect(targets).not.toContain('screen.details');
    // What helpwright.yaml leaves out is not "not covered" either.
    const unreached = artifacts.derived.gaps
      .filter((g) => g.kind === 'unreached_declaration' || g.kind === 'unreached_ui')
      .map((g) => g.symbol);
    expect(unreached).not.toContain('SettingsScreen');
    expect(unreached).not.toContain('SettingsScreen.build');
    expect(unreached).not.toContain('DetailsScreen');
    expect(unreached).not.toContain('DetailsScreen.build');
    // Every edge points at nodes that exist.
    for (const e of artifacts.edges) {
      expect(ids).toContain(e.from);
      expect(ids).toContain(e.to);
    }
  }, 180_000);
});

describe.runIf(enabled)('dependency code', () => {
  it('running out of the safety budget is a reported gap, never a guess', async () => {
    const artifacts = asArtifacts(
      await runEngineOn('package_widgets', undefined, 0),
      'package_widgets',
    );
    const clear = artifacts.nodes.find((n) => n.id === 'action.inbox.clear');
    expect(clear && 'unresolved' in clear ? clear.unresolved : undefined).toEqual([
      { part: 'effect', reason: 'budget', symbol: 'fancy_ui#FancyDialog.confirm' },
    ]);
    expect(
      artifacts.edges.filter((e) => e.from === 'action.inbox.clear' && e.type !== 'contains'),
    ).toEqual([]);
    // App code is not limited by it.
    expect(
      artifacts.edges.some((e) => e.from === 'action.inbox.compose' && e.type === 'navigates_to'),
    ).toBe(true);
    expect(
      artifacts.derived.gaps.some((g) => g.detail === 'budget: fancy_ui#FancyDialog.confirm'),
    ).toBe(true);
  }, 180_000);
});

describe.runIf(enabled)('inventory', () => {
  it('lists everything the code can show, reached or not, with its place and texts', async () => {
    const { inventory } = await runEngineOn('inventory');
    const row = (i: (typeof inventory)[number]) =>
      `${i.kind} ${i.file}:${i.line} ${i.symbol}${
        i.use ? ` ${i.use}${i.reasons?.length ? `:${i.reasons.join('+')}` : ''}` : ''
      } ${JSON.stringify(i.texts)}`;
    expect(inventory.map(row)).toEqual([
      // A plain class's method that shows a sheet.
      'sheet lib/pin_sheet.dart:10 PinSheet.show ["Pinned to the top"]',
      'string lib/pin_sheet.dart:12 PinSheet.show shown ["Pinned to the top"]',
      'text lib/pin_sheet.dart:12 PinSheet.show ["Pinned to the top"]',
      'string lib/screens/details_screen.dart:11 DetailsScreen.build shown ["Details"]',
      'text lib/screens/details_screen.dart:11 DetailsScreen.build ["Details"]',
      // A runtime value: no text known.
      'text lib/screens/details_screen.dart:14 DetailsScreen.build []',
      // The field's words, and the same words as strings (already shown).
      'text lib/screens/details_screen.dart:15 DetailsScreen.build ["Closed for the night"]',
      'field lib/screens/details_screen.dart:16 DetailsScreen.build ["Email","Enter your email","We will not share it"]',
      'string lib/screens/details_screen.dart:18 DetailsScreen.build shown ["Email"]',
      'string lib/screens/details_screen.dart:19 DetailsScreen.build shown ["Enter your email"]',
      'string lib/screens/details_screen.dart:20 DetailsScreen.build shown ["We will not share it"]',
      'string lib/screens/home_screen.dart:14 HomeScreen.build shown ["Home"]',
      'text lib/screens/home_screen.dart:14 HomeScreen.build ["Home"]',
      'string lib/screens/home_screen.dart:15 HomeScreen.build shown ["Menu"]',
      'text lib/screens/home_screen.dart:15 HomeScreen.build ["Menu"]',
      'string lib/screens/home_screen.dart:19 HomeScreen.build shown ["Welcome"]',
      'text lib/screens/home_screen.dart:19 HomeScreen.build ["Welcome"]',
      'navigate lib/screens/home_screen.dart:23 HomeScreen.build []',
      'string lib/screens/home_screen.dart:24 HomeScreen.build shown ["Details"]',
      'text lib/screens/home_screen.dart:24 HomeScreen.build ["Details"]',
      'dialog lib/screens/home_screen.dart:27 HomeScreen.build ["Delete?"]',
      'string lib/screens/home_screen.dart:29 HomeScreen.build shown ["Delete?"]',
      'text lib/screens/home_screen.dart:29 HomeScreen.build ["Delete?"]',
      'string lib/screens/home_screen.dart:31 HomeScreen.build shown ["Delete"]',
      'text lib/screens/home_screen.dart:31 HomeScreen.build ["Delete"]',
      'string lib/screens/home_screen.dart:35 HomeScreen.build shown ["Pin"]',
      'text lib/screens/home_screen.dart:35 HomeScreen.build ["Pin"]',
      'drawer lib/screens/home_screen.dart:38 HomeScreen.build []',
      'message lib/screens/home_screen.dart:44 HomeScreen.build ["Saved"]',
      'string lib/screens/home_screen.dart:44 HomeScreen.build shown ["Saved"]',
      'text lib/screens/home_screen.dart:44 HomeScreen.build ["Saved"]',
      'string lib/screens/home_screen.dart:45 HomeScreen.build shown ["Save"]',
      'text lib/screens/home_screen.dart:45 HomeScreen.build ["Save"]',
      'string lib/screens/home_screen.dart:49 HomeScreen.build shown ["Release"]',
      'text lib/screens/home_screen.dart:49 HomeScreen.build ["Release"]',
      // Pages no path reaches.
      'string lib/screens/more_pages.dart:12 UnusedPage.build shown ["Unused"]',
      'text lib/screens/more_pages.dart:12 UnusedPage.build ["Unused"]',
      'string lib/screens/more_pages.dart:22 ArchivePage.build shown ["Archive"]',
      'text lib/screens/more_pages.dart:22 ArchivePage.build ["Archive"]',
      'string lib/screens/more_pages.dart:35 HistoryPage.build shown ["History"]',
      'text lib/screens/more_pages.dart:35 HistoryPage.build ["History"]',
      'navigate lib/screens/more_pages.dart:45 Reminder.start []',
      // Shown through the field, then the strings that are not on a screen.
      'string lib/service.dart:7 Hours.closed shown ["Closed for the night"]',
      'string lib/service.dart:12 Quiz.questions not_explained ["What is 2 + 2?"]',
      'string lib/service.dart:12 Quiz.questions not_explained ["What is 3 + 3?"]',
      'string lib/service.dart:23 Gate.fail not_explained ["Could not save"]',
      'string lib/service.dart:31 prepare not_ui:log ["loading"]',
      'string lib/service.dart:32 prepare not_ui:url ["https://example.com/help"]',
      'string lib/service.dart:33 prepare not_ui:pattern ["\\\\d{4}-\\\\d{2}-\\\\d{2}"]',
      'string lib/service.dart:34 prepare not_ui:key ["id"]',
      'string lib/service.dart:35 prepare not_ui:header ["Bearer token"]',
      'string lib/service.dart:35 prepare not_ui:header ["authorization"]',
      'navigate lib/service.dart:36 prepare []',
      'string lib/service.dart:36 prepare not_ui:route ["/details"]',
      // Functions nobody calls: a dialog with a template, a widget.
      'dialog lib/unused.dart:5 showGoodbye ["Goodbye","See you, {name}"]',
      'string lib/unused.dart:8 showGoodbye shown ["Goodbye"]',
      'text lib/unused.dart:8 showGoodbye ["Goodbye"]',
      'string lib/unused.dart:9 showGoodbye shown ["See you, {name}"]',
      'text lib/unused.dart:9 showGoodbye ["See you, {name}"]',
      'string lib/unused.dart:14 oldBanner shown ["Old banner"]',
      'text lib/unused.dart:14 oldBanner ["Old banner"]',
      // The widget's own field has no words; the call, which nothing reaches, does.
      'field lib/unused.dart:25 AppField.build []',
      'field lib/unused.dart:31 unusedForm ["Name","Your full name"]',
      'string lib/unused.dart:31 unusedForm shown ["Name"]',
      'string lib/unused.dart:31 unusedForm shown ["Your full name"]',
    ]);
    // Taking it changes no fact: the artifacts match the golden (fixtures-flutter.test.ts).
  }, 180_000);

  it('gaps every unexplained item and every declaration the walk did not enter', async () => {
    const extraction = await runEngineOn('inventory');
    const artifacts = asArtifacts(extraction, 'inventory');
    const { inventory } = artifacts.manifest.coverage;
    const ui = extraction.inventory.filter((i) => i.kind !== 'string');
    const strings = extraction.inventory.filter((i) => i.kind === 'string');
    const gaps = artifacts.derived.gaps;
    const of = (kind: string) => gaps.filter((g) => g.kind === kind);
    expect(inventory.ui.total).toBe(ui.length);
    expect(inventory.ui.explained).toBeLessThan(inventory.ui.total);
    expect(inventory.ui.linked).toBeLessThanOrEqual(inventory.ui.explained);
    expect(inventory.ui.total - inventory.ui.explained).toBe(of('unreached_ui').length);
    expect(inventory.strings).toEqual({
      shown: strings.filter((i) => i.use === 'shown').length,
      not_ui: strings.filter((i) => i.use === 'not_ui').length,
      not_explained: strings.filter((i) => i.use === 'not_explained').length,
      reasons: inventory.strings.reasons,
    });
    for (const reason of ['log', 'url', 'header', 'key', 'pattern', 'route']) {
      expect(inventory.strings.reasons[reason], reason).toBeGreaterThan(0);
    }
    expect(of('unreached_ui')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          detail: 'dialog',
          symbol: 'showGoodbye',
          texts: ['Goodbye', 'See you, {name}'],
        }),
        expect.objectContaining({ detail: 'text', symbol: 'oldBanner', texts: ['Old banner'] }),
        expect.objectContaining({
          detail: 'field',
          symbol: 'unusedForm',
          texts: ['Name', 'Your full name'],
        }),
        expect.objectContaining({ detail: 'navigate', symbol: 'prepare' }),
      ]),
    );
    expect(of('unreached_ui').some((g) => g.symbol === 'PinSheet.show')).toBe(false);
    expect(of('unreached_ui').some((g) => g.symbol === 'HomeScreen.build')).toBe(false);
    expect(of('unexplained_string').map((g) => g.texts?.[0])).toEqual([
      'What is 2 + 2?',
      'What is 3 + 3?',
      'Could not save',
    ]);
    expect(of('unexplained_string').some((g) => g.texts?.[0] === 'loading')).toBe(false);
    const decls = of('unreached_declaration').map((g) => g.symbol);
    expect(decls).toContain('neverCalled');
    expect(decls).toContain('showGoodbye');
    expect(decls).toContain('Quiz.questions');
    expect(decls).not.toContain('HomeScreen.build');
    expect(decls).not.toContain('PinSheet.show');
    expect(decls).not.toContain('Hours.closed');
    expect(decls).not.toContain('main');
  }, 180_000);

  it("points Release at Rewards.release and Wallet.add, and not at a screen's widget", async () => {
    const artifacts = asArtifacts(await runEngineOn('inventory'), 'inventory');
    const release = artifacts.nodes.find((n) => n.id === 'action.home.release');
    const details = artifacts.nodes.find((n) => n.id === 'action.home.details');
    expect(release).toMatchObject({
      kind: 'action',
      reaches: [
        { symbol: 'Wallet.add', file: 'lib/screens/home_screen.dart', line: 61 },
        { symbol: 'Rewards.release', file: 'lib/screens/home_screen.dart', line: 65 },
      ],
    });
    expect(details?.kind).toBe('action');
    if (details?.kind === 'action') expect(details.reaches).toBeUndefined();
  }, 180_000);
});

describe.runIf(enabled)('inventory code index', () => {
  it('indexes declarations and the calls between them', async () => {
    const { inventory, codeIndex } = await runEngineOn('inventory');
    const row = (e: (typeof codeIndex.edges)[number]) =>
      `${e.kind} ${e.from} -> ${e.to} ${e.file}:${e.line}`;
    const symbols = new Set(codeIndex.declarations.map((d) => d.symbol));
    for (const edge of codeIndex.edges) {
      expect(symbols.has(edge.from), edge.from).toBe(true);
      expect(symbols.has(edge.to), edge.to).toBe(true);
    }
    // A file with no text and no dialog is still in the index.
    expect(
      codeIndex.declarations
        .filter((d) => d.file === 'lib/logic.dart')
        .map((d) => `${d.kind} ${d.symbol} ${d.line}`),
    ).toEqual([
      'class Store 5',
      'method Store.save 6',
      'function record 9',
      'function schedule 12',
      'function later 17',
      'function wire 22',
      'function neverCalled 27',
      'class Note 29',
      'method Note.title 30',
      'class LongNote 33',
      'method LongNote.title 35',
    ]);
    expect(codeIndex.edges.filter((e) => e.file === 'lib/logic.dart').map(row)).toEqual([
      'call Store.save -> record lib/logic.dart:6',
      'call later -> schedule lib/logic.dart:18',
      'tear_off later -> record lib/logic.dart:18',
      'call wire -> schedule lib/logic.dart:23',
      'tear_off wire -> Store.save lib/logic.dart:23',
      'override LongNote.title -> Note.title lib/logic.dart:35',
    ]);
    // Nobody calls it, and it calls nothing. A candidate for an `unreached_declaration` gap, not a fact.
    expect(
      codeIndex.edges.filter((e) => e.from === 'neverCalled' || e.to === 'neverCalled'),
    ).toEqual([]);
    expect(
      inventory.some((item) => item.symbol === 'record' || item.symbol === 'neverCalled'),
    ).toBe(false);
    // A widget build overrides the SDK, which is not an app declaration.
    expect(codeIndex.edges.filter((e) => e.kind === 'override').map(row)).toEqual([
      'override LongNote.title -> Note.title lib/logic.dart:35',
    ]);
    // Constructor calls and method calls that the walk already sees are edges too.
    expect(codeIndex.edges.map(row)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('construct InventoryApp.build -> HomeScreen '),
        expect.stringContaining('construct HomeScreen.build -> PinSheet '),
        expect.stringContaining('call HomeScreen.build -> PinSheet.show '),
        expect.stringContaining('construct unusedForm -> AppField '),
      ]),
    );
    // The service calls only the SDK. Its log line is not an entry.
    expect(codeIndex.edges.filter((e) => e.from === 'prepare')).toEqual([]);
    expect(symbols.has('prepare')).toBe(true);
    expect(JSON.stringify(codeIndex)).not.toContain('loading');
    expect(JSON.stringify(codeIndex)).not.toContain('Bearer');
    const declKey = (d: (typeof codeIndex.declarations)[number]) =>
      [d.file, String(d.line).padStart(6, '0'), d.kind, d.symbol].join('\0');
    const edgeKey = (e: (typeof codeIndex.edges)[number]) =>
      [e.file, String(e.line).padStart(6, '0'), e.kind, e.from, e.to].join('\0');
    expect(codeIndex.declarations.map(declKey)).toEqual(
      [...codeIndex.declarations].map(declKey).sort(),
    );
    expect(codeIndex.edges.map(edgeKey)).toEqual([...codeIndex.edges].map(edgeKey).sort());
  }, 180_000);
});

describe.runIf(enabled)('linker', () => {
  it('attaches a sheet, a constructor dialog, one dialog per call and a passed-through message', async () => {
    const extraction = await runEngineOn('linker');
    const artifacts = asArtifacts(extraction, 'linker');
    const screen = (id: string) => artifacts.nodes.find((n) => n.id === id);
    const leave = screen('screen.leave');
    const remove = screen('screen.delete_account');
    expect(leave).toMatchObject({ kind: 'screen', type: 'dialog' });
    expect(remove).toMatchObject({ kind: 'screen', type: 'dialog' });
    expect(leave?.kind === 'screen' && leave.title).not.toBe(
      remove?.kind === 'screen' ? remove.title : undefined,
    );
    expect(screen('screen.login_to_your_account')).toMatchObject({
      kind: 'screen',
      type: 'dialog',
    });
    expect(screen('screen.show')).toMatchObject({ kind: 'screen', type: 'sheet' });
    const message = artifacts.nodes.find((n) => n.id === 'message.home.could_not_save');
    expect(message).toMatchObject({
      kind: 'message',
      type: 'error',
      text: 'string.lit.could_not_save',
      source: { confidence: 'inferred' },
    });
    const opens = (action: string) =>
      artifacts.edges
        .filter((e) => e.from === action && e.type === 'navigates_to')
        .map((e) => e.to)
        .sort();
    expect(opens('action.home.pin')).toEqual(['screen.show']);
    expect(opens('action.home.login')).toEqual(['screen.login_to_your_account']);
    expect(opens('action.home.leave')).toEqual(['screen.leave']);
    expect(opens('action.home.delete')).toEqual(['screen.delete_account']);
    const gaps = artifacts.derived.gaps.filter((g) => g.kind === 'unreached_ui');
    expect(gaps.map((g) => `${g.detail} ${g.symbol}`).sort()).toEqual([
      'dialog showNobody',
      'text showNobody',
    ]);
    expect(artifacts.derived.gaps.some((g) => g.symbol === 'showErrorToast')).toBe(false);
    expect(artifacts.derived.gaps.some((g) => g.symbol === 'AuthDialog._show')).toBe(false);
  }, 180_000);
});
