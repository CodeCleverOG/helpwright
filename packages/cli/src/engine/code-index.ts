/**
 * The app code index: every declaration in the app's own code, and the
 * edges between them. The inventory keeps only what a profile recognizes as UI, so a service
 * with no text and no dialog would otherwise disappear. The index keeps it. It is not facts:
 * Helpwright states nothing about what a function means, and a log line is never an entry.
 *
 * Not the Flutter SDK, and not dependency packages (those stay on demand). One stage,
 * deterministic, sorted, not written into the artifacts. The linker walks the edges
 * backwards: each edge points from the site that uses a declaration to that declaration.
 * `functionsReached` is the forward walk for `reaches`: the app functions one handler
 * reaches. In memory, like the inventory.
 *
 * The string flow is not read again here. `calls`, `uiTree` and `constValue` are the
 * helper answers the walk already cached.
 */
import type { Cond, Declaration, Ncm } from '@helpwright/core';
import type { Call, CodeQuery } from './query.ts';
import { nameOf, ownerSymbol, shortSymbol } from './symbols.ts';

export interface CodeDecl {
  /** The helper's symbol without its package: `Store.save`. */
  symbol: string;
  kind: Declaration['kind'];
  file: string;
  /** The line of the declaration's name. The helper records that line, not a range. */
  line: number;
}

/**
 * `call` and `construct` are invocations. `tear_off` passes a function without calling it.
 * `read` reads a field or variable (`routerConfig: router`). `override` is the nearest app
 * method, getter or field this one overrides.
 */
export type CodeEdgeKind = 'call' | 'construct' | 'tear_off' | 'read' | 'override';

export interface CodeEdge {
  kind: CodeEdgeKind;
  /** The declaration the edge starts from, without the package. */
  from: string;
  /** The declaration it uses, without the package. */
  to: string;
  file: string;
  line: number;
}

export interface CodeIndex {
  declarations: CodeDecl[];
  edges: CodeEdge[];
}

export interface CodeIndexEnv {
  query: CodeQuery;
  /** The app's own declarations, by file. */
  files: ReadonlyMap<string, readonly Declaration[]>;
  /** The innermost declaration around a line, without its package. */
  symbolAt(file: string, line: number): string | undefined;
}

type Span = { file: string; line: number };

/** A class's `uiTree` is its `build` (or a constructor that only forwards to super). */
const TREE: ReadonlySet<Declaration['kind']> = new Set(['class', 'function', 'method', 'getter']);
const CALLS: ReadonlySet<Declaration['kind']> = new Set([
  'class',
  'function',
  'method',
  'getter',
  'constructor',
]);
/** What an `expr` or a folded `const` reads (`section.widget` arrives as an `expr`). */
const READ: ReadonlySet<Declaration['kind']> = new Set(['field', 'variable', 'getter']);
/** Field and variable initializers, where the helper still has them (`constValue`). */
const VALUE: ReadonlySet<Declaration['kind']> = new Set(['field', 'variable']);

export async function codeIndex(env: CodeIndexEnv): Promise<CodeIndex> {
  const decls: Declaration[] = [];
  const bySymbol = new Map<string, Declaration>();
  const byDecl = new Map<string, Declaration>();
  for (const file of [...env.files.keys()].sort()) {
    for (const d of env.files.get(file) ?? []) {
      decls.push(d);
      byDecl.set(d.decl, d);
      if (!bySymbol.has(d.symbol)) bySymbol.set(d.symbol, d);
    }
  }

  const edges = new Map<string, CodeEdge>();
  const add = (kind: CodeEdgeKind, at: Span, target: Declaration, owner: Declaration): void => {
    if (!env.files.has(at.file)) return;
    const from = env.symbolAt(at.file, at.line) ?? short(owner.symbol);
    if (!from) return;
    const edge: CodeEdge = { kind, from, to: short(target.symbol), file: at.file, line: at.line };
    edges.set(`${kind}\0${from}\0${edge.to}\0${at.file}\0${at.line}`, edge);
  };

  for (const d of decls) {
    for (const base of overridesOf(d, bySymbol)) add('override', d.span, base, d);
  }

  /**
   * A call whose `decl` is the class (a constructor's handle is the class) resolves by its symbol,
   * so `Store.named` stays the named constructor. A matching handle wins, which keeps two private
   * declarations that share a symbol apart.
   */
  const targetOf = (symbol: string, decl: string | null | undefined): Declaration | undefined => {
    const byHandle = decl ? byDecl.get(decl) : undefined;
    if (byHandle?.symbol === symbol) return byHandle;
    return bySymbol.get(symbol);
  };
  const useKind = (target: Declaration): 'call' | 'construct' =>
    target.kind === 'class' || target.kind === 'constructor' ? 'construct' : 'call';

  const seen = new WeakSet<object>();
  const pending: { handle: string; owner: Declaration; at: Span }[] = [];
  const queued = new Set<string>();
  const enqueue = (handle: string, owner: Declaration, at: Span): void => {
    // A tear-off's handle is the function itself. Its body is read as that function.
    if (byDecl.has(handle) || queued.has(handle)) return;
    queued.add(handle);
    pending.push({ handle, owner, at });
  };

  const walk = (node: Ncm, writing: boolean, at: Span, owner: Declaration, depth: number): void => {
    if (depth > 200 || seen.has(node)) return;
    seen.add(node);
    switch (node.t) {
      case 'invoke': {
        const target = writing ? undefined : targetOf(node.symbol, node.decl);
        if (target) add(useKind(target), node.span, target, owner);
        if (node.receiver) walk(node.receiver, false, node.span, owner, depth + 1);
        for (const arg of Object.values(node.args)) walk(arg, false, node.span, owner, depth + 1);
        for (const modifier of node.modifiers ?? [])
          walk(modifier, false, node.span, owner, depth + 1);
        return;
      }
      case 'closure': {
        const target = node.symbol ? targetOf(node.symbol, node.decl) : undefined;
        if (target) {
          add('tear_off', at, target, owner);
          return;
        }
        enqueue(node.handle, owner, at);
        for (const value of node.returns) walk(value, false, at, owner, depth + 1);
        return;
      }
      case 'ref': {
        const target = targetOf(node.symbol, node.decl);
        if (target) add(useKind(target), node.span, target, owner);
        return;
      }
      case 'conditional':
        walkCond(node.cond, node.span, owner, depth + 1);
        walk(node.then, false, node.span, owner, depth + 1);
        if (node.else) walk(node.else, false, node.span, owner, depth + 1);
        return;
      case 'repeat':
        walk(node.source, false, node.span, owner, depth + 1);
        walk(node.item, false, node.span, owner, depth + 1);
        return;
      case 'template':
        for (const part of node.parts) walk(part, false, node.span ?? at, owner, depth + 1);
        return;
      case 'expr': {
        const target = node.symbol ? targetOf(node.symbol, node.decl) : undefined;
        if (target && READ.has(target.kind)) add('read', at, target, owner);
        return;
      }
      case 'const': {
        // A field's own value comes back wrapped in its `const`: not a read.
        const target = targetOf(node.symbol, undefined);
        if (target && target !== owner && READ.has(target.kind))
          add('read', node.span ?? at, target, owner);
        walk(node.value, false, node.span ?? at, owner, depth + 1);
        return;
      }
      case 'list':
        for (const item of node.items) walk(item, false, at, owner, depth + 1);
        return;
      case 'map':
        for (const entry of node.entries) {
          walk(entry.key, false, entry.span, owner, depth + 1);
          walk(entry.value, false, entry.span, owner, depth + 1);
        }
        return;
      default:
        return;
    }
  };

  const walkCond = (cond: Cond, at: Span, owner: Declaration, depth: number): void => {
    if (depth > 200) return;
    const here = cond.span ?? at;
    switch (cond.op) {
      case 'not':
        walkCond(cond.arg, here, owner, depth);
        return;
      case 'and':
      case 'or':
        for (const arg of cond.args) walkCond(arg, here, owner, depth);
        return;
      case 'is':
      case 'is_not':
        walk(cond.value, false, here, owner, depth);
        return;
      case 'test':
        walk(cond.value, false, here, owner, depth);
        return;
      default:
        walk(cond.left, false, here, owner, depth);
        walk(cond.right, false, here, owner, depth);
    }
  };

  const readCall = (call: Call, owner: Declaration): void => {
    walk(call.call, call.set === true, call.call.span, owner, 0);
  };

  for (const d of decls) {
    if (TREE.has(d.kind)) {
      const tree = await env.query.uiTree(d.decl);
      if (tree) walk(tree, false, d.span, d, 0);
    }
    if (CALLS.has(d.kind)) {
      for (const call of await env.query.calls(d.decl)) readCall(call, d);
    }
    if (VALUE.has(d.kind)) walk(await env.query.constValue(d.decl), false, d.span, d, 0);
  }
  while (pending.length > 0) {
    const next = pending.shift();
    if (!next) break;
    for (const call of await env.query.calls(next.handle)) readCall(call, next.owner);
  }

  return {
    declarations: decls.map(toDecl).sort(compareDecls),
    edges: [...edges.values()].sort(compareEdges),
  };
}

/** The nearest app declarations this one overrides. A Flutter method (`build`) has none. */
function overridesOf(d: Declaration, bySymbol: ReadonlyMap<string, Declaration>): Declaration[] {
  if (d.kind !== 'method' && d.kind !== 'getter' && d.kind !== 'field') return [];
  const { owner, name } = splitSymbol(d.symbol);
  if (!owner || !name) return [];
  const type = bySymbol.get(owner);
  if (!type) return [];
  const bases: { type: Declaration; member: Declaration }[] = [];
  for (const superSymbol of type.supertypes) {
    const superType = bySymbol.get(superSymbol);
    const member = superType ? bySymbol.get(`${superType.symbol}.${name}`) : undefined;
    if (!superType || !member || !canOverride(d.kind, member.kind)) continue;
    bases.push({ type: superType, member });
  }
  return bases
    .filter(
      (base) =>
        !bases.some((other) => other !== base && other.type.supertypes.includes(base.type.symbol)),
    )
    .map((base) => base.member);
}

/** A method overrides a method. A field or getter overrides a field or getter. */
function canOverride(child: Declaration['kind'], parent: Declaration['kind']): boolean {
  if (child === 'method') return parent === 'method';
  return (child === 'getter' || child === 'field') && (parent === 'getter' || parent === 'field');
}

function splitSymbol(symbol: string): { owner?: string; name: string } {
  const hash = symbol.indexOf('#');
  const path = hash < 0 ? symbol : symbol.slice(hash + 1);
  const dot = path.indexOf('.');
  if (dot < 0) return { name: path };
  const prefix = hash < 0 ? '' : symbol.slice(0, hash + 1);
  return { owner: prefix + path.slice(0, dot), name: path.slice(dot + 1) };
}

const short = shortSymbol;

function toDecl(d: Declaration): CodeDecl {
  return { symbol: short(d.symbol), kind: d.kind, file: d.span.file, line: d.span.line };
}

function compareDecls(a: CodeDecl, b: CodeDecl): number {
  return compare([a.file, a.line, a.kind, a.symbol], [b.file, b.line, b.kind, b.symbol]);
}

function compareEdges(a: CodeEdge, b: CodeEdge): number {
  return compare([a.file, a.line, a.kind, a.from, a.to], [b.file, b.line, b.kind, b.from, b.to]);
}

function compare(a: readonly (string | number)[], b: readonly (string | number)[]): number {
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (x === undefined || y === undefined || x === y) continue;
    return x < y ? -1 : 1;
  }
  return 0;
}

/** A function, method, getter or constructor. A class is walked (its unnamed constructor) and not listed. */
const LOGIC: ReadonlySet<CodeDecl['kind']> = new Set([
  'function',
  'method',
  'getter',
  'constructor',
]);

/**
 * The app functions reached from `start`, sorted by file, line and symbol.
 * `skip` drops a declaration and does not follow its edges: widget classes, their
 * constructors, and `build`. Override and read edges are not calls. A class that is not skipped
 * is walked so an unnamed constructor's body counts, and the class itself is not listed.
 */
export function functionsReached(
  start: readonly string[],
  index: CodeIndex,
  skip: (decl: CodeDecl) => boolean,
): { symbol: string; file: string; line: number }[] {
  const decls = new Map<string, CodeDecl>();
  for (const decl of index.declarations) if (!decls.has(decl.symbol)) decls.set(decl.symbol, decl);
  const from = new Map<string, CodeEdge[]>();
  for (const edge of index.edges) {
    // Reads are not calls: a tap that reads a field reaches no function through it.
    if (edge.kind === 'override' || edge.kind === 'read') continue;
    const list = from.get(edge.from) ?? [];
    list.push(edge);
    from.set(edge.from, list);
  }
  const out: CodeDecl[] = [];
  const seen = new Set<string>();
  const queue = [...start];
  while (queue.length > 0) {
    const symbol = queue.shift();
    if (symbol === undefined || seen.has(symbol)) continue;
    seen.add(symbol);
    const decl = decls.get(symbol);
    if (!decl || skip(decl)) continue;
    if (LOGIC.has(decl.kind)) out.push(decl);
    else if (decl.kind !== 'class') continue;
    for (const edge of from.get(symbol) ?? []) queue.push(edge.to);
  }
  return out
    .map((decl) => ({ symbol: decl.symbol, file: decl.file, line: decl.line }))
    .sort((a, b) => compare([a.file, a.line, a.symbol], [b.file, b.line, b.symbol]));
}

/**
 * The declarations the app can run: what `main` reaches through calls, constructor
 * calls, tear-offs and reads, where creating a class runs all its members (`build`,
 * `createState`, the handlers a framework calls). It over-counts on purpose: a member nobody
 * calls is counted when its class is created, so "nothing that runs creates this screen" is
 * said only when it is proven. `supertypes` are the app's own classes and mixins a class extends,
 * implements or mixes in: their members run in it too.
 */
export function liveDeclarations(
  index: CodeIndex,
  supertypes: ReadonlyMap<string, readonly string[]> = new Map(),
): Set<string> {
  const kinds = new Map<string, Set<CodeDecl['kind']>>();
  const members = new Map<string, string[]>();
  for (const decl of index.declarations) {
    const set = kinds.get(decl.symbol) ?? new Set();
    set.add(decl.kind);
    kinds.set(decl.symbol, set);
    const dot = decl.symbol.indexOf('.');
    if (dot > 0) {
      const owner = decl.symbol.slice(0, dot);
      members.set(owner, [...(members.get(owner) ?? []), decl.symbol]);
    }
  }
  const from = new Map<string, string[]>();
  for (const edge of index.edges) {
    if (edge.kind === 'override') continue;
    from.set(edge.from, [...(from.get(edge.from) ?? []), edge.to]);
  }
  const live = new Set<string>();
  // `main`, or every file's `main` when several declare one and none is `lib/main.dart`'s.
  const mains = index.declarations.filter(
    (d) =>
      d.kind === 'function' && nameOf(d.symbol) === 'main' && ownerSymbol(d.symbol) === d.symbol,
  );
  const entry = mains.filter((d) => d.file === 'lib/main.dart');
  const queue = [...new Set((entry.length ? entry : mains).map((d) => d.symbol))];
  while (queue.length > 0) {
    const symbol = queue.pop();
    if (symbol === undefined || live.has(symbol)) continue;
    live.add(symbol);
    const own = kinds.get(symbol);
    const dot = symbol.indexOf('.');
    // A named constructor creates its class.
    if (own?.has('constructor') && dot > 0) queue.push(symbol.slice(0, dot));
    if (own?.has('class')) {
      queue.push(...(members.get(symbol) ?? []));
      for (const sup of supertypes.get(symbol) ?? []) {
        queue.push(sup, ...(members.get(sup) ?? []));
      }
    }
    queue.push(...(from.get(symbol) ?? []));
  }
  return live;
}
