/**
 * The linker (stage 3). An inventory item the walk didn't explain is linked
 * by walking the code index backwards to a declaration the walk did enter. A call or a
 * constructor call is a proven step. A tear-off counts when it is written in a declaration the
 * walk entered (`onPressed: _save`): that declaration calls the function. Several proven
 * triggers are each returned. A path that reaches none is not a fact.
 */
import type { CodeEdge, CodeEdgeKind } from './code-index.ts';

export interface LinkStep {
  /** The declaration the walk entered. */
  trigger: string;
  /** Screen keys the walk entered that declaration from. */
  screens: readonly string[];
  /**
   * What to trace. For a call or a constructor it is the trigger, and `at` is that call. For a
   * tear-off it is the function that was passed, and `at` is unset: trace that function's calls.
   */
  entry: string;
  at?: { file: string; line: number };
  kind: CodeEdgeKind;
}

const STEPS: ReadonlySet<CodeEdgeKind> = new Set(['call', 'construct', 'tear_off']);

/**
 * Proven ways from `symbol` back to a declaration the walk entered. Sorted. A declaration with
 * no screen (reached on the way in from `main`) is not a trigger.
 */
export function linkPaths(
  symbol: string,
  edges: readonly CodeEdge[],
  reached: ReadonlyMap<string, readonly string[]>,
): LinkStep[] {
  const incoming = new Map<string, CodeEdge[]>();
  for (const edge of edges) {
    if (!STEPS.has(edge.kind)) continue;
    const list = incoming.get(edge.to) ?? [];
    list.push(edge);
    incoming.set(edge.to, list);
  }

  const out: LinkStep[] = [];
  const seen = new Set<string>();
  const queue: { symbol: string; depth: number }[] = [{ symbol, depth: 0 }];
  seen.add(symbol);

  while (queue.length > 0) {
    const next = queue.shift();
    if (!next || next.depth > 8) continue;
    for (const edge of incoming.get(next.symbol) ?? []) {
      const screens = reached.get(edge.from) ?? [];
      if (edge.kind === 'tear_off') {
        // Only a tear-off written in code the walk entered. The function it passes is traced.
        if (screens.length === 0) continue;
        add(out, { trigger: edge.from, screens, entry: edge.to, kind: 'tear_off' });
        continue;
      }
      if (screens.length > 0) {
        add(out, {
          trigger: edge.from,
          screens,
          entry: edge.from,
          at: { file: edge.file, line: edge.line },
          kind: edge.kind,
        });
        continue;
      }
      if (seen.has(edge.from)) continue;
      seen.add(edge.from);
      queue.push({ symbol: edge.from, depth: next.depth + 1 });
    }
  }

  return out.sort((a, b) => {
    const file = (a.at?.file ?? '').localeCompare(b.at?.file ?? '');
    if (file !== 0) return file;
    const line = (a.at?.line ?? 0) - (b.at?.line ?? 0);
    if (line !== 0) return line;
    return a.trigger < b.trigger ? -1 : a.trigger > b.trigger ? 1 : a.entry < b.entry ? -1 : 1;
  });
}

function add(out: LinkStep[], step: LinkStep): void {
  const key = `${step.kind}\0${step.trigger}\0${step.entry}\0${step.at?.file ?? ''}\0${step.at?.line ?? ''}`;
  if (
    out.some(
      (s) =>
        `${s.kind}\0${s.trigger}\0${s.entry}\0${s.at?.file ?? ''}\0${s.at?.line ?? ''}` === key,
    )
  )
    return;
  out.push(step);
}
