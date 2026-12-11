/**
 * Code Query API: how the engine talks to an analyzer subprocess.
 *
 * Transport: JSON-RPC 2.0 over stdio, one JSON message per line (UTF-8, `\n`-terminated).
 * The engine sends requests on the helper's stdin; the helper answers on stdout and logs only
 * to stderr. JSON-RPC batches (an array of requests) are allowed, for speed.
 *
 * Paths in params and results are relative to the app root given to `initialize`, or package
 * URIs for code outside it (see `FilePath`). Declarations are addressed by opaque handles
 * (`DeclHandle`) that the helper hands out; symbols (`SymbolId`) are only for matching rules.
 *
 * Conditions come back as structure: `conditional` nodes in `uiTree`, and the `conditions`
 * around each call in `calls`. Locations come back as spans on every node and declaration.
 *
 * Portability: nothing here is Dart-specific. A TypeScript analyzer answers the same
 * methods with the TS compiler API, Kotlin with the Analysis API, Swift with SourceKit.
 */
import * as z from 'zod';
import { RelativePath, SymbolId, schemaRegistry } from './common.ts';

/** The CLI and the helper ship together: their protocol has its own number. */
export const PROTOCOL_VERSION = 0;
import { Cond, DeclHandle, Invoke, Ncm, Span } from './ncm.ts';

/**
 * A declaration of a file: top-level ones, each followed by its members (fields, methods,
 * getters, constructors), so the innermost declaration around a line is the last one that
 * starts at or before it.
 */
export const Declaration = z.strictObject({
  decl: DeclHandle,
  symbol: SymbolId,
  kind: z.enum([
    'class',
    'mixin',
    'enum',
    'extension',
    'function',
    'method',
    'getter',
    'field',
    'variable',
    'constructor',
  ]),
  /** All supertypes, transitively, sorted (classes, interfaces, mixins). */
  supertypes: z.array(SymbolId),
  /** Annotations, in source order: `@RoutePage()` → `auto_route#RoutePage`. Left out when none. */
  annotations: z.array(SymbolId).min(1).optional(),
  /**
   * Parameters in declaration order (a class: its unnamed constructor's), so a call's arguments
   * can be put in their place: `index` for positional ones, `field` for one that sets a field
   * (`this.label` → `my_app#Button.label`). Left out when none.
   */
  params: z
    .array(
      z.strictObject({
        name: z.string().min(1),
        index: z.int().min(0).optional(),
        field: SymbolId.optional(),
        /**
         * Its default value, when it has a constant one (a call that leaves it out gets it); an
         * optional parameter with no default has `null`.
         */
        default: z
          .strictObject({
            t: z.literal('literal'),
            value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
          })
          .optional(),
      }),
    )
    .min(1)
    .optional(),
  /**
   * A method or getter declared without a body (an interface's member: fpdart's `Either.fold`).
   * Which body runs is known only at runtime. Left out when it has one.
   */
  abstract: z.literal(true).optional(),
  /**
   * A field's or variable's starting value, when its declaration writes a literal or nothing
   * (`bool _open = false` → `false`, `Item? _picked` → `null`): what it holds before any code
   * sets it. Left out otherwise.
   */
  initial: z
    .strictObject({
      t: z.literal('literal'),
      value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
    })
    .optional(),
  span: Span,
});
export type Declaration = z.infer<typeof Declaration>;

export const Diagnostic = z.strictObject({
  file: RelativePath,
  line: z.int().min(1),
  severity: z.enum(['error', 'warning', 'info']),
  code: z.string().min(1),
  message: z.string().min(1),
});

/**
 * Where one string goes. `arg.name` is the argument key the rest of the NCM uses
 * (`"0"`, `headers`, `receiver`). `decl` is set only when that callee is the app's own code.
 */
export const StringTo = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('arg'),
    symbol: SymbolId,
    decl: DeclHandle.nullable(),
    name: z.string().min(1),
  }),
  z.strictObject({ kind: z.literal('field'), symbol: SymbolId }),
  z.strictObject({ kind: z.literal('return') }),
  z.strictObject({ kind: z.literal('key') }),
  z.strictObject({ kind: z.literal('throw') }),
  z.strictObject({ kind: z.literal('assert') }),
  z.strictObject({ kind: z.literal('unknown') }),
]);
export type StringTo = z.infer<typeof StringTo>;

/** Every method with its params and result. Method names are the JSON-RPC `method` values. */
export const CODE_QUERY_METHODS = {
  initialize: {
    params: z.strictObject({
      protocol_version: z.literal(PROTOCOL_VERSION),
      /** Absolute path of the app root on this machine (runtime only, never persisted). */
      root: z.string().min(1),
      /** SDK to analyze with, or null to use the one the helper runs on. */
      sdk_path: z.string().min(1).nullable(),
      /** Globs relative to the root; matching files are not analyzed. */
      exclude: z.array(z.string().min(1)),
    }),
    result: z.strictObject({
      protocol_version: z.literal(PROTOCOL_VERSION),
      analyzer: z.strictObject({ name: z.string().min(1), version: z.string().min(1) }),
      toolchain: z.record(z.string().min(1), z.string().min(1)),
    }),
  },
  shutdown: { params: z.strictObject({}), result: z.null() },
  diagnostics: {
    /** No `files` = every analyzed file. */
    params: z.strictObject({ files: z.array(RelativePath).optional() }),
    result: z.strictObject({ diagnostics: z.array(Diagnostic) }),
  },
  files: {
    params: z.strictObject({}),
    result: z.strictObject({ files: z.array(RelativePath) }),
  },
  declarations: {
    params: z.strictObject({ file: RelativePath }),
    result: z.strictObject({ declarations: z.array(Declaration) }),
  },
  uiTree: {
    params: z.strictObject({ decl: DeclHandle }),
    /** Null when the declaration builds no UI. */
    result: z.strictObject({ tree: Ncm.nullable() }),
  },
  resolve: {
    params: z.union([z.strictObject({ decl: DeclHandle }), z.strictObject({ symbol: SymbolId })]),
    result: z.strictObject({ declaration: Declaration.nullable() }),
  },
  typeOf: {
    params: z.strictObject({ decl: DeclHandle }),
    result: z.strictObject({ type: SymbolId.nullable() }),
  },
  isSubtype: {
    params: z.strictObject({ type: SymbolId, of: SymbolId }),
    result: z.strictObject({ subtype: z.boolean() }),
  },
  constValue: {
    params: z.strictObject({ decl: DeclHandle }),
    /** A runtime-only value comes back as `expr`. */
    result: z.strictObject({ value: Ncm }),
  },
  calls: {
    /** A closure handle from an NCM `closure` node; tear-offs resolve to the method body. */
    params: z.strictObject({ closure: z.string().min(1) }),
    /**
     * Calls in evaluation order, each with the conditions it runs under (innermost last).
     * `in_catch`: the call is in a `catch` block (an error path, not a condition).
     * `set`: not a call but a write to a field of the app (`_missing = true`, `open.value = …`):
     * `call.symbol` is the field and `call.args.value` the value written.
     */
    result: z.strictObject({
      calls: z.array(
        z.strictObject({
          call: Invoke,
          conditions: z.array(Cond),
          in_catch: z.literal(true).optional(),
          set: z.literal(true).optional(),
        }),
      ),
    }),
  },
  strings: {
    /** A declaration handle, or a closure handle (the same handles as `calls`). */
    params: z.strictObject({ decl: DeclHandle }),
    /**
     * Every string literal and template written in that declaration, each with the places it
     * goes. A local, parameter or field is followed to its reads. `name` is the argument key
     * (`"0"`, `headers`, `receiver`). `decl` is set when the callee is the app's own code.
     */
    result: z.strictObject({
      strings: z.array(
        z.strictObject({
          value: Ncm,
          to: z.array(StringTo).min(1),
        }),
      ),
    }),
  },
  fingerprints: {
    /**
     * Files by their path and any content (an old version read from git included). Parsed only,
     * never resolved; symbols are named as `declarations` names them.
     */
    params: z.strictObject({
      files: z.array(z.strictObject({ file: RelativePath, content: z.string() })),
    }),
    /**
     * Per file, in the order asked: every declaration with its first and last line and a
     * fingerprint, SHA-256 of its tokens (comments and layout left out, a comma before a closing
     * bracket too), first 16 hex. One symbol declared twice (a class and its unnamed constructor,
     * a getter and its setter) has one fingerprint of both. A file that doesn't parse has an
     * `error` and no declarations.
     */
    result: z.strictObject({
      files: z.array(
        z.union([
          z.strictObject({
            file: RelativePath,
            declarations: z.array(
              z.strictObject({
                symbol: SymbolId,
                kind: Declaration.shape.kind,
                line: z.int().min(1),
                end: z.int().min(1),
                fingerprint: z.string().regex(/^[0-9a-f]{16}$/),
              }),
            ),
          }),
          z.strictObject({ file: RelativePath, error: z.string().min(1) }),
        ]),
      ),
    }),
  },
} as const;
export type CodeQueryMethod = keyof typeof CODE_QUERY_METHODS;
export type CodeQueryParams<M extends CodeQueryMethod> = z.input<
  (typeof CODE_QUERY_METHODS)[M]['params']
>;
export type CodeQueryResult<M extends CodeQueryMethod> = z.output<
  (typeof CODE_QUERY_METHODS)[M]['result']
>;

/** Error codes: the JSON-RPC 2.0 ones plus the helper's own (-32000 to -32099). */
export const RPC_ERRORS = {
  parse_error: -32700,
  invalid_request: -32600,
  method_not_found: -32601,
  invalid_params: -32602,
  internal_error: -32603,
  not_initialized: -32001,
  unknown_decl: -32002,
  unknown_file: -32003,
} as const;

const RequestId = z.union([z.int(), z.string().min(1)]);

function request<M extends CodeQueryMethod>(method: M) {
  return z.strictObject({
    jsonrpc: z.literal('2.0'),
    id: RequestId,
    method: z.literal(method),
    params: CODE_QUERY_METHODS[method].params,
  });
}

export const RpcRequest = z.discriminatedUnion('method', [
  request('initialize'),
  request('shutdown'),
  request('diagnostics'),
  request('files'),
  request('declarations'),
  request('uiTree'),
  request('resolve'),
  request('typeOf'),
  request('isSubtype'),
  request('constValue'),
  request('calls'),
  request('strings'),
  request('fingerprints'),
]);
export type RpcRequest = z.infer<typeof RpcRequest>;

export const RpcResponse = z.union([
  z.strictObject({ jsonrpc: z.literal('2.0'), id: RequestId, result: z.unknown() }),
  z.strictObject({
    jsonrpc: z.literal('2.0'),
    id: RequestId.nullable(),
    error: z.strictObject({
      code: z.int(),
      message: z.string().min(1),
      data: z.unknown().optional(),
    }),
  }),
]);

/** All results in one object, keyed by method: exported so other languages can check their output. */
export const CodeQueryResults = z.strictObject(
  Object.fromEntries(Object.entries(CODE_QUERY_METHODS).map(([m, s]) => [m, s.result])) as {
    [M in CodeQueryMethod]: (typeof CODE_QUERY_METHODS)[M]['result'];
  },
);

RpcRequest.register(schemaRegistry, {
  id: 'code-query-request',
  description: 'Code Query API request (JSON-RPC 2.0)',
});
RpcResponse.register(schemaRegistry, {
  id: 'code-query-response',
  description: 'Code Query API response envelope',
});
CodeQueryResults.register(schemaRegistry, {
  id: 'code-query-results',
  description: 'Code Query API result per method (property name = method)',
});
