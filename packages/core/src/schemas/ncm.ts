/**
 * Normalized Code Model (NCM): the language-neutral tree an analyzer returns for
 * UI code and handler code. The engine reads only this, never source syntax.
 *
 * One rule: **never drop anything silently.** Every argument is kept (recognized or not), and
 * anything the analyzer can't normalize becomes `opaque` with its source.
 *
 * The analyzer knows the language, not the frameworks. It never decides that a call is a
 * button or an l10n key: profiles do that in the engine. So there is no "string key" node here;
 * `context.l10n.signIn` arrives as an `expr` with its resolved symbol, and the engine's string
 * rules turn it into a key.
 *
 * Portability: Flutter, React/JSX, SwiftUI and Compose UI are all nested calls, so
 * `invoke` + `args` fits them all. JSX children and SwiftUI/Compose trailing-closure content go
 * into `args` (`children`, `content`). SwiftUI modifiers (`.sheet`, `.alert`) and Compose
 * `Modifier.clickable` go into `modifiers`, and so do Dart cascade calls on a created object
 * (`Bloc()..add(Started())`). Imperative UI (UIKit,
 * Android Views) needs the analyzer to assemble a tree first (Phase 9).
 */
import * as z from 'zod';
import { FilePath, SymbolId, schemaRegistry } from './common.ts';

/** Where a node is in the source. */
export const Span = z.strictObject({ file: FilePath, line: z.int().min(1) });
export type Span = z.infer<typeof Span>;

/**
 * Opaque handle to a declaration, valid only inside one analyzer session (the Dart helper uses
 * `<library uri>#<name>`). Pass it back to `uiTree`, `resolve`, … It is never written to the artifacts.
 */
export const DeclHandle = z.string().min(1);

/** `span`: where the test is written; `calls` gives it for each condition around a call. */
export type Cond = (
  | { op: 'not'; arg: Cond }
  | { op: 'and' | 'or'; args: Cond[] }
  | { op: 'eq' | 'ne' | 'lt' | 'le' | 'gt' | 'ge'; left: Ncm; right: Ncm }
  | { op: 'is' | 'is_not'; value: Ncm; type: string }
  /** A value used as a boolean: `kIsWeb`, `user.isPremium`. */
  | { op: 'test'; value: Ncm }
) & { span?: Span | undefined };

export interface Invoke {
  t: 'invoke';
  /** Resolved callee: a constructor, function or method. */
  symbol: string;
  /** Handle to the callee's declaration, or null when it has no navigable declaration. */
  decl: string | null;
  /** Receiver of a method call (`'key'.tr()` → the literal `'key'`). */
  receiver?: Ncm | undefined;
  /** Every argument: named ones by name, positional ones by index (`"0"`, `"1"`). */
  args: Record<string, Ncm>;
  modifiers?: Invoke[] | undefined;
  /** Static type of a method or function call's result (`context.read<LoginBloc>()` → `my_app#LoginBloc`). */
  type?: string | undefined;
  /**
   * Type arguments, written or inferred (`on<LoginSubmitted>(…)`, `BlocBuilder<LoginBloc, …>`);
   * null where a type has no symbol (`void`, function types). Left out when there are none.
   */
  type_args?: (string | null)[] | undefined;
  span: Span;
}

export type Ncm =
  | Invoke
  /** Shown only sometimes: `if`, ternaries, `when`, early returns in `build`. */
  | { t: 'conditional'; cond: Cond; source: string; then: Ncm; else: Ncm | null; span: Span }
  /** Built from data: collection `for`, `.map(…)`, item builders. One template, not N copies. */
  | {
      t: 'repeat';
      source: Ncm;
      item: Ncm;
      span: Span;
      /** The loop variable's name (`for (final item in items)`, `.map((t) => …)`), read in `item` as `expr.each`. */
      each?: string | undefined;
    }
  /** UI the analyzer could not inline (a helper it can't follow). */
  | { t: 'ref'; symbol: string; decl: string | null; span: Span }
  /** Not understood. Kept with its source and counted in `helpwright status`. */
  | { t: 'opaque'; source: string; span: Span }
  /** `span`: where a string is written in the app (text facts point at it). Other literals have none. */
  | { t: 'literal'; value: string | number | boolean | null; span?: Span | undefined }
  /** String interpolation: `'Hi $name'` → parts `["Hi ", expr(name)]`. */
  | { t: 'template'; parts: Ncm[]; span?: Span | undefined }
  /**
   * A constant declaration and its folded value: `Routes.forgot` → `'/forgot-password'`.
   * `span`: where the constant is declared, when known.
   */
  | { t: 'const'; symbol: string; value: Ncm; span?: Span | undefined }
  /** A function value: a lambda, or a tear-off (`onPressed: _submit`, which has a symbol). */
  | {
      t: 'closure';
      handle: string;
      symbol?: string | undefined;
      decl?: string | undefined;
      params: string[];
      returns: Ncm[];
    }
  /** Any other expression, i.e. a runtime value. Carries its resolved symbol and type when known. */
  | {
      t: 'expr';
      source: string;
      symbol?: string | undefined;
      decl?: string | undefined;
      type?: string | undefined;
      /**
       * A parameter of the named function, method or constructor whose code this is (not of a
       * closure): the engine puts the call's argument in its place.
       */
      param?: string | undefined;
      /** The loop variable this reads: itself (`source` is its name) or a field of it (`item.label`, the field's `symbol`). */
      each?: string | undefined;
      /** A constant key read on the loop variable `each` (`item['title']`): that entry of each item. */
      key?: string | number | undefined;
      /** For a `.value` read (`open.value`): the app's field holding the notifier. */
      notifier?: string | undefined;
      /** For a read of a getter the app declares on its own enum (`tab.label`): the value it is read on. */
      receiver?: Ncm | undefined;
    }
  | { t: 'list'; items: Ncm[] }
  | { t: 'map'; entries: { key: Ncm; value: Ncm; span: Span }[] };

// Recursive schemas are typed against the interfaces above, so the compiler checks they agree.
export const Cond: z.ZodType<Cond> = z.lazy(() =>
  z.discriminatedUnion('op', [
    z.strictObject({ op: z.literal('not'), arg: Cond, span: Span.optional() }),
    z.strictObject({
      op: z.enum(['and', 'or']),
      args: z.array(Cond).min(2),
      span: Span.optional(),
    }),
    z.strictObject({
      op: z.enum(['eq', 'ne', 'lt', 'le', 'gt', 'ge']),
      left: Ncm,
      right: Ncm,
      span: Span.optional(),
    }),
    z.strictObject({
      op: z.enum(['is', 'is_not']),
      value: Ncm,
      type: SymbolId,
      span: Span.optional(),
    }),
    z.strictObject({ op: z.literal('test'), value: Ncm, span: Span.optional() }),
  ]),
);

export const Invoke: z.ZodType<Invoke> = z.lazy(() =>
  z.strictObject({
    t: z.literal('invoke'),
    symbol: SymbolId,
    decl: DeclHandle.nullable(),
    receiver: Ncm.optional(),
    args: z.record(
      z.string().regex(/^(?:[A-Za-z_$][\w$]*|0|[1-9]\d*)$/, 'expected an argument name or index'),
      Ncm,
    ),
    modifiers: z.array(Invoke).min(1).optional(),
    type: SymbolId.optional(),
    type_args: z.array(SymbolId.nullable()).min(1).optional(),
    span: Span,
  }),
);

export const Ncm: z.ZodType<Ncm> = z.lazy(() =>
  z.union([
    Invoke,
    z.strictObject({
      t: z.literal('conditional'),
      cond: Cond,
      source: z.string().min(1),
      then: Ncm,
      else: Ncm.nullable(),
      span: Span,
    }),
    z.strictObject({
      t: z.literal('repeat'),
      source: Ncm,
      item: Ncm,
      span: Span,
      each: z.string().optional(),
    }),
    z.strictObject({
      t: z.literal('ref'),
      symbol: SymbolId,
      decl: DeclHandle.nullable(),
      span: Span,
    }),
    z.strictObject({ t: z.literal('opaque'), source: z.string().min(1), span: Span }),
    z.strictObject({
      t: z.literal('literal'),
      value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
      span: Span.optional(),
    }),
    z.strictObject({ t: z.literal('template'), parts: z.array(Ncm).min(1), span: Span.optional() }),
    z.strictObject({ t: z.literal('const'), symbol: SymbolId, value: Ncm, span: Span.optional() }),
    z.strictObject({
      t: z.literal('closure'),
      handle: z.string().min(1),
      symbol: SymbolId.optional(),
      decl: DeclHandle.optional(),
      params: z.array(z.string()),
      returns: z.array(Ncm),
    }),
    z.strictObject({
      t: z.literal('expr'),
      source: z.string().min(1),
      symbol: SymbolId.optional(),
      decl: DeclHandle.optional(),
      type: SymbolId.optional(),
      param: z.string().min(1).optional(),
      each: z.string().min(1).optional(),
      key: z.union([z.string(), z.number().int()]).optional(),
      notifier: SymbolId.optional(),
      receiver: Ncm.optional(),
    }),
    z.strictObject({ t: z.literal('list'), items: z.array(Ncm) }),
    z.strictObject({
      t: z.literal('map'),
      entries: z.array(z.strictObject({ key: Ncm, value: Ncm, span: Span })),
    }),
  ]),
);

Ncm.register(schemaRegistry, {
  id: 'ncm',
  description: 'Normalized Code Model node',
});
Cond.register(schemaRegistry, { id: 'ncm-cond', description: 'Structured condition inside NCM' });
Invoke.register(schemaRegistry, {
  id: 'ncm-invoke',
  description: 'A call or component instance in NCM',
});
