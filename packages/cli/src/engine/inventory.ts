/**
 * The inventory (stage 1): every place in the app's own code that shows
 * something, found by applying the profiles' rules to **every** declaration's body, not only to
 * what the walk from the entry reaches. So an item is found whether or not anything reaches it:
 * UI in a plain class (`class Sheet { show() => showModalBottomSheet(…) }`) or in a function
 * nobody calls is listed like UI on a screen.
 *
 * An item is a text widget (profile `roles.text`), a field (`roles.field`: its label, hint and
 * helper), a presentation call (`effects.navigate`, `dialog`, `sheet`, `drawer`) or a message
 * (`effects.message`), with its `file:line`, the declaration around it and the texts known there.
 * A field whose label is a parameter of the app's own widget is also listed at each call, with
 * the text written there (`GlowTextField(label: 'Email')`). Every string literal, template and
 * l10n key use in the app's own code is an item of kind `string`: **shown** when it is already
 * the text of a fact or of another item, **not UI** when it only reaches a destination in the
 * profile's `not_ui` list (or a navigate rule's route or name, or a route table's path or name),
 * and **not explained** otherwise.
 * The coverage number and the linker read it; it is not an artifact.
 * Deterministic and sorted.
 */
import type { Declaration, Invoke, Ncm, StringTo } from '@helpwright/core';
import { matchRules, type Types } from '../profiles/match.ts';
import { readFirst } from '../profiles/path.ts';
import { pathsOf, type Rule, type Rulebook } from '../profiles/rulebook.ts';
import type { CodeQuery } from './query.ts';
import { keyOf, resolveText, shownText, type TextEnv } from './text.ts';
import { bind, bindArgs } from './values.ts';

export type InventoryKind =
  'text' | 'field' | 'navigate' | 'dialog' | 'sheet' | 'drawer' | 'message' | 'string';

export type StringUse = 'shown' | 'not_ui' | 'not_explained';

export interface InventoryItem {
  kind: InventoryKind;
  file: string;
  line: number;
  /** The declaration around it (`PinSheet.show`), without the package. */
  symbol: string;
  /**
   * The texts known there, in source order: a text widget's text, a field's label then hint then
   * helper, a message's text, the texts inside a dialog's or sheet's content. As the artifacts
   * show them: a template's runtime parts as `{name}`; an l10n key as `{key}`. Empty when the
   * text is only known at runtime. A `string` item has the one string.
   */
  texts: string[];
  /** Set for `string` items: shown, not UI, or not explained. */
  use?: StringUse;
  /** Why a not-UI string was left out (`log`, `url`, `key`, …), sorted. */
  reasons?: string[];
}

export interface InventoryEnv {
  query: CodeQuery;
  book: Rulebook;
  types: Types;
  text: TextEnv;
  /** The app's own declarations, by file. */
  files: ReadonlyMap<string, readonly Declaration[]>;
  symbolAt(file: string, line: number): string | undefined;
  /** `file:line` of string facts the walk already recorded. A string there is shown. */
  shownFacts: ReadonlySet<string>;
}

const PRESENTS: InventoryKind[] = ['navigate', 'dialog', 'sheet', 'drawer', 'message'];

/** Declarations with a body Helpwright can read: what they build (`uiTree`) and what they call. */
const READ: ReadonlySet<Declaration['kind']> = new Set([
  'class',
  'function',
  'method',
  'getter',
  'constructor',
]);

/** Declarations that can hold a string the class's own question would list twice. */
const STRINGS: ReadonlySet<Declaration['kind']> = new Set([
  'function',
  'method',
  'getter',
  'constructor',
  'field',
  'variable',
]);

export async function inventory(env: InventoryEnv): Promise<InventoryItem[]> {
  const items = new Map<string, InventoryItem>();
  const closures = new Set<string>();
  const seen = new WeakSet<object>();

  const shown = new Set(env.shownFacts);
  const markShown = (node: Ncm): void => {
    const walk = (n: Ncm): void => {
      if ((n.t === 'literal' || n.t === 'template') && n.span) {
        if (n.t === 'literal' && typeof n.value !== 'string') return;
        shown.add(`${n.span.file}:${n.span.line}`);
      }
      if (n.t === 'const') walk(n.value);
      else if (n.t === 'template') for (const p of n.parts) walk(p);
      else if (n.t === 'invoke') {
        shown.add(`${n.span.file}:${n.span.line}`);
        if (n.receiver) walk(n.receiver);
        for (const a of Object.values(n.args)) walk(a);
      } else if (n.t === 'list') for (const i of n.items) walk(i);
      else if (n.t === 'map')
        for (const e of n.entries) {
          walk(e.key);
          walk(e.value);
        }
      else if (n.t === 'conditional') {
        walk(n.then);
        if (n.else) walk(n.else);
      }
    };
    walk(node);
  };

  const textOf = (node: Ncm): string | undefined => {
    const value = resolveText(env.text, node);
    const key = keyOf(env.text, value);
    const text = key !== undefined ? `{${key}}` : shownText(env.text, value);
    if (text !== undefined) markShown(value);
    return text;
  };

  /** Known texts of every text widget under `node`, in source order. */
  const textsIn = (node: Ncm): string[] => {
    const out: string[] = [];
    visitAll(node, (n) => {
      if (n.t !== 'invoke') return;
      const rule = matchRules(env.book, n, env.types, 'roles.text')[0];
      if (!rule) return;
      for (const v of readFirst(n, pathsOf(rule, 'text'), env.text)) {
        const t = textOf(v.node);
        if (t !== undefined) out.push(t);
      }
    });
    return out;
  };

  /** A field's label, then its hint, then its helper. The same words once. */
  const fieldTexts = (node: Invoke, rule: Rule): string[] => {
    const out: string[] = [];
    for (const key of ['label', 'hint', 'helper']) {
      for (const v of readFirst(node, pathsOf(rule, key), env.text)) {
        const t = textOf(v.node);
        if (t) out.push(t);
      }
    }
    return [...new Set(out)];
  };

  const add = (kind: InventoryKind, span: { file: string; line: number }, texts: string[]) => {
    if (!env.files.has(span.file)) return; // the app's own code only
    const symbol = env.symbolAt(span.file, span.line) ?? '';
    const item = { kind, file: span.file, line: span.line, symbol, texts };
    items.set(JSON.stringify(item), item);
  };

  const bySymbol = new Map<string, Declaration>();
  for (const list of env.files.values()) for (const d of list) bySymbol.set(d.symbol, d);
  /** App widgets whose body contains a field. Their calls carry the label. */
  const fieldOwners = new Set<string>();
  const calls: Invoke[] = [];
  const trees = new Map<string, Ncm>();
  const accessors: { span: { file: string; line: number }; symbol: string; key: string }[] = [];

  /** Every item in one value, and the bodies of the closures it holds. */
  const pending: { handle: string; owner: string }[] = [];
  const read = (root: Ncm, owner: string): void => {
    visitAll(root, (n) => {
      if (n.t === 'closure') {
        if (!closures.has(n.handle)) {
          closures.add(n.handle);
          pending.push({ handle: n.handle, owner });
        }
        return;
      }
      if (n.t !== 'invoke' || seen.has(n)) return;
      seen.add(n);
      if (bySymbol.has(n.symbol)) calls.push(n);
      const key = env.text.accessorKey(n.symbol);
      if (key !== undefined) accessors.push({ span: n.span, symbol: owner, key });
      const text = matchRules(env.book, n, env.types, 'roles.text')[0];
      if (text) {
        const texts = readFirst(n, pathsOf(text, 'text'), env.text)
          .map((v) => textOf(v.node))
          .filter((t): t is string => t !== undefined);
        add('text', n.span, texts);
      }
      const field = matchRules(env.book, n, env.types, 'roles.field')[0];
      if (field) {
        fieldOwners.add(owner);
        add('field', n.span, fieldTexts(n, field));
      }
      const effect = matchRules(env.book, n, env.types, 'effects.')[0];
      const kind = effect?.kind.slice('effects.'.length) as InventoryKind | undefined;
      if (effect && kind && PRESENTS.includes(kind)) {
        const texts =
          kind === 'message'
            ? readFirst(n, pathsOf(effect, 'text'), env.text)
                .map((v) => textOf(v.node))
                .filter((t): t is string => t !== undefined)
            : textsIn({ t: 'list', items: Object.values(n.args) });
        add(kind, n.span, texts);
      }
    });
  };

  const readCalls = async (handle: string, owner: string): Promise<void> => {
    for (const c of await env.query.calls(handle)) read(c.call, owner);
  };

  for (const file of [...env.files.keys()].sort()) {
    for (const d of env.files.get(file) ?? []) {
      if (!READ.has(d.kind)) continue;
      const tree = d.kind === 'constructor' ? null : await env.query.uiTree(d.decl);
      if (tree) {
        trees.set(d.symbol, tree);
        read(tree, d.symbol);
      }
      await readCalls(d.decl, d.symbol);
    }
  }
  // Handlers and builders: their bodies have their own handles (closures aren't entered).
  while (pending.length) {
    const next = pending.shift() as { handle: string; owner: string };
    await readCalls(next.handle, next.owner);
  }

  // A field widget the app wrote (`AppField(label: 'Name', hint: 'Your full name')`): the words
  // are at the call, not in the widget. Listed there only when binding the arguments reveals a
  // text the widget's own body doesn't already have. One step out; a wrapper around that widget
  // waits for the linker's argument binding.
  const fieldsIn = (root: Ncm): string[][] => {
    const found: string[][] = [];
    visitAll(root, (n) => {
      if (n.t !== 'invoke') return;
      const field = matchRules(env.book, n, env.types, 'roles.field')[0];
      if (field) found.push(fieldTexts(n, field));
    });
    return found;
  };
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((t, i) => t === b[i]);
  for (const call of calls) {
    if (!fieldOwners.has(call.symbol)) continue;
    const tree = trees.get(call.symbol);
    const owner = bySymbol.get(call.symbol);
    if (!tree || !owner) continue;
    const bound = bind(
      tree,
      bindArgs(call, owner, { file: call.span.file, line: call.span.line, inferred: true }),
    );
    const before = fieldsIn(tree);
    const after = fieldsIn(bound);
    for (let i = 0; i < after.length; i++) {
      const texts = after[i] ?? [];
      if (texts.length > 0 && !same(before[i] ?? [], texts)) add('field', call.span, texts);
    }
  }

  await addStrings();

  return [...items.values()].sort(compareItems);

  async function addStrings(): Promise<void> {
    const byDecl = new Map<string, Declaration>();
    for (const list of env.files.values()) for (const d of list) byDecl.set(d.decl, d);

    const place = (file: string, line: number) => `${file}:${line}`;
    const unique = (reasons: string[]) => [...new Set(reasons)].sort();
    const argOf = (d: StringTo): d is Extract<StringTo, { kind: 'arg' }> => d.kind === 'arg';

    const reasonFor = (d: StringTo): string | undefined => {
      if (d.kind === 'throw') return env.book.notUi.thrown ? 'throw' : undefined;
      if (d.kind === 'assert') return env.book.notUi.asserted ? 'assert' : undefined;
      if (d.kind === 'key') return env.book.notUi.mapKey ? 'key' : undefined;
      if (d.kind !== 'arg') return undefined;
      for (const rule of env.book.notUi.rules) {
        if (!rule.symbols.includes(d.symbol)) continue;
        if (rule.args && !rule.args.includes(d.name)) continue;
        return rule.reason;
      }
      const want = `arg.${d.name}`;
      // A navigate call's route or name, and a route table's path or name.
      const route = env.book.rules.some(
        (r) =>
          (r.kind === 'effects.navigate' || r.kind === 'screens.routes') &&
          r.symbols.includes(d.symbol) &&
          ['route', 'name', 'path', 'initial'].some((key) => pathsOf(r, key).includes(want)),
      );
      return route ? 'route' : undefined;
    };

    const shownArg = (symbol: string, name: string): boolean => {
      const want = `arg.${name}`;
      return env.book.rules.some(
        (r) =>
          (r.kind.startsWith('roles.') || r.kind === 'effects.message') &&
          r.symbols.includes(symbol) &&
          ['text', 'label', 'hint', 'helper', 'title'].some((key) =>
            pathsOf(r, key).some((p) => p === want || p.startsWith(`${want}.`)),
          ),
      );
    };

    const mentions = (node: Ncm | null | undefined, param: string): boolean => {
      if (!node) return false;
      let found = false;
      visitAll(node, (n) => {
        if (n.t === 'expr' && n.param === param) found = true;
      });
      return found;
    };
    const closureIn = (node: Ncm | null | undefined): boolean => {
      if (!node) return false;
      let found = false;
      visitAll(node, (n) => {
        if (n.t === 'closure') found = true;
      });
      return found;
    };

    /** One app function: where its parameter goes, when every use is a call argument. */
    const expand = async (dest: StringTo): Promise<StringTo[]> => {
      if (dest.kind !== 'arg' || dest.decl === null) return [dest];
      const decl = byDecl.get(dest.decl);
      const param = decl?.params
        ? /^\d+$/.test(dest.name)
          ? decl.params.find((p) => p.index === Number(dest.name))?.name
          : decl.params.find((p) => p.name === dest.name)?.name
        : undefined;
      if (!param) return [dest];
      const calls = await env.query.calls(dest.decl);
      const tree = await env.query.uiTree(dest.decl);
      // A subclass's constructor handing the parameter up as it is (`AppRoute(path) :
      // super(path: path)`): where the superclass puts it.
      if (tree?.t === 'invoke' && env.types.supertypes(dest.symbol).includes(tree.symbol)) {
        const up: StringTo[] = Object.entries(tree.args)
          .filter(([, a]) => a.t === 'expr' && a.param === param)
          .map(([name]) => ({ kind: 'arg', symbol: tree.symbol, decl: tree.decl, name }));
        if (up.length) return up;
      }
      if (
        calls.some((c) => closureIn(c.call)) ||
        closureIn(tree) ||
        calls.some((c) => c.set && mentions(c.call.args.value, param)) ||
        (tree !== null && mentions(tree, param))
      ) {
        return [dest];
      }
      const found: StringTo[] = [];
      for (const c of calls) {
        if (c.set) continue;
        if (c.call.receiver && mentions(c.call.receiver, param)) {
          found.push({ kind: 'arg', symbol: c.call.symbol, decl: c.call.decl, name: 'receiver' });
        }
        for (const [name, arg] of Object.entries(c.call.args)) {
          if (mentions(arg, param)) {
            found.push({ kind: 'arg', symbol: c.call.symbol, decl: c.call.decl, name });
          }
        }
      }
      return found.length > 0 ? found : [dest];
    };

    const classify = (
      file: string,
      line: number,
      dests: StringTo[],
    ): { use: StringUse; reasons?: string[] } => {
      if (
        shown.has(place(file, line)) ||
        dests.some((d) => argOf(d) && shownArg(d.symbol, d.name))
      ) {
        return { use: 'shown' };
      }
      if (dests.some((d) => d.kind === 'key') && env.book.notUi.mapKey) {
        const args = dests.filter(argOf);
        const reasons = args
          .map(reasonFor)
          .filter((reason): reason is string => reason !== undefined);
        if (args.length > 0 && reasons.length === args.length) {
          return { use: 'not_ui', reasons: unique(reasons) };
        }
        return { use: 'not_ui', reasons: ['key'] };
      }
      const reasons: string[] = [];
      for (const d of dests) {
        const reason = reasonFor(d);
        if (!reason) return { use: 'not_explained' };
        reasons.push(reason);
      }
      return reasons.length > 0
        ? { use: 'not_ui', reasons: unique(reasons) }
        : { use: 'not_explained' };
    };

    const l10nKey = (value: Ncm, dests: StringTo[]): string | undefined => {
      if (value.t !== 'literal' || typeof value.value !== 'string') return undefined;
      for (const d of dests) {
        if (d.kind !== 'arg') continue;
        const want = d.name === 'receiver' ? 'receiver' : `arg.${d.name}`;
        const hit = env.book.rules.some(
          (r) =>
            r.kind === 'strings' &&
            r.symbols.includes(d.symbol) &&
            pathsOf(r, 'key').includes(want),
        );
        if (hit) return value.value;
      }
      return undefined;
    };

    const textFor = (value: Ncm, dests: StringTo[]): string | undefined => {
      const key = l10nKey(value, dests);
      if (key !== undefined) return `{${key}}`;
      return (
        shownText(env.text, value) ??
        (value.t === 'literal' && typeof value.value === 'string' ? value.value : undefined)
      );
    };

    const addString = (
      span: { file: string; line: number },
      symbol: string,
      text: string | undefined,
      use: StringUse,
      reasons?: string[],
    ) => {
      if (!env.files.has(span.file)) return;
      const item: InventoryItem = {
        kind: 'string',
        file: span.file,
        line: span.line,
        symbol,
        texts: text !== undefined && text !== '' ? [text] : [],
        use,
        ...(reasons && reasons.length > 0 ? { reasons } : {}),
      };
      items.set(JSON.stringify(item), item);
    };

    for (const file of [...env.files.keys()].sort()) {
      for (const d of env.files.get(file) ?? []) {
        if (!STRINGS.has(d.kind)) continue;
        for (const use of await env.query.strings(d.decl)) {
          const span =
            use.value.t === 'literal' || use.value.t === 'template' ? use.value.span : undefined;
          if (!span) continue;
          const dests = (await Promise.all(use.to.map((dest) => expand(dest)))).flat();
          const text = textFor(use.value, use.to);
          const cls = classify(span.file, span.line, dests);
          addString(span, env.symbolAt(span.file, span.line) ?? '', text, cls.use, cls.reasons);
        }
      }
    }

    for (const a of accessors) {
      if (
        [...items.values()].some(
          (i) => i.kind === 'string' && i.file === a.span.file && i.line === a.span.line,
        )
      ) {
        continue;
      }
      const cls = classify(a.span.file, a.span.line, []);
      addString(
        a.span,
        env.symbolAt(a.span.file, a.span.line) ?? a.symbol,
        `{${a.key}}`,
        cls.use,
        cls.reasons,
      );
    }
  }
}

function compareItems(a: InventoryItem, b: InventoryItem): number {
  const x = [
    a.file,
    a.line,
    a.kind,
    a.symbol,
    a.use ?? '',
    (a.reasons ?? []).join('\u0000'),
    a.texts.join('\u0000'),
  ];
  const y = [
    b.file,
    b.line,
    b.kind,
    b.symbol,
    b.use ?? '',
    (b.reasons ?? []).join('\u0000'),
    b.texts.join('\u0000'),
  ];
  for (let i = 0; i < x.length; i++) {
    const [p, q] = [x[i] as string | number, y[i] as string | number];
    if (p !== q) return p < q ? -1 : 1;
  }
  return 0;
}

/** Calls `fn` on `node` and every NCM node inside it, closures' returned values included. */
export function visitAll(node: Ncm, fn: (n: Ncm) => void, depth = 0): void {
  if (depth > 200) return;
  fn(node);
  const next = (n: Ncm | null | undefined) => {
    if (n) visitAll(n, fn, depth + 1);
  };
  switch (node.t) {
    case 'invoke':
      next(node.receiver);
      for (const v of Object.values(node.args)) next(v);
      for (const m of node.modifiers ?? []) next(m);
      return;
    case 'conditional':
      next(node.then);
      next(node.else);
      return;
    case 'repeat':
      next(node.source);
      next(node.item);
      return;
    case 'template':
      for (const p of node.parts) next(p);
      return;
    case 'const':
      next(node.value);
      return;
    case 'closure':
      for (const r of node.returns) next(r);
      return;
    case 'list':
      for (const i of node.items) next(i);
      return;
    case 'map':
      for (const e of node.entries) {
        next(e.key);
        next(e.value);
      }
      return;
    default:
      return;
  }
}
