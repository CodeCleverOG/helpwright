/**
 * Coverage. The inventory lists everything the app's code can show. This says how much
 * of it the walk already turned into a fact, and writes a gap for the rest.
 *
 * A UI item (a text, a field, navigation, a dialog, a sheet, a drawer, a message) is explained
 * when a fact is sourced at its file and line, when it is a text or a field inside a declaration
 * the walk entered, or when a fact in the same declaration already carries its texts. It is
 * linked when one of those screens has a path from an entry. Strings are counted apart: shown,
 * not UI (with the reason), or not explained. A declaration the walk never entered is its own gap.
 * The inventory and the code index stay in memory; the counts and the gaps are what is written.
 */
import type { Artifacts } from '@helpwright/core';
import type { GapFact } from '../artifacts/derived.ts';
import type { InventoryItem } from './inventory.ts';
import { ownerSymbol } from './symbols.ts';

export interface CoveragePlace {
  file: string;
  line: number;
  symbol?: string | undefined;
  texts: readonly string[];
  screens: readonly string[];
}

export interface ReachedSymbol {
  symbol: string;
  screens: readonly string[];
}

export interface CoverageDecl {
  symbol: string;
  kind: string;
  file: string;
  line: number;
}

const UI = new Set(['text', 'field', 'navigate', 'dialog', 'sheet', 'drawer', 'message']);

type Bucket = { texts: Set<string>; screens: Set<string> };

function bucket(): Bucket {
  return { texts: new Set(), screens: new Set() };
}

function add(into: Bucket, texts: readonly string[], screens: readonly string[]): void {
  for (const t of texts) into.texts.add(t);
  for (const s of screens) into.screens.add(s);
}

/** A gap with its place. Empty words and a missing symbol are left off. */
function gap(
  kind: GapFact['kind'],
  detail: string,
  symbol: string,
  texts: readonly string[],
  file: string,
  line: number,
): GapFact {
  const words = texts.filter((t) => t.length > 0);
  return {
    kind,
    detail,
    ...(symbol ? { symbol } : {}),
    ...(words.length > 0 ? { texts: words } : {}),
    file,
    line,
  };
}

export function cover(input: {
  items: readonly InventoryItem[];
  places: readonly CoveragePlace[];
  reached: readonly ReachedSymbol[];
  excluded: readonly string[];
  declarations: readonly CoverageDecl[];
  orphans: readonly string[];
  /** Generated files: their declarations are not code a person wrote, so never a gap. */
  generated?: readonly string[];
}): { stats: Artifacts['manifest']['coverage']['inventory']; gaps: GapFact[] } {
  const byLine = new Map<string, Bucket>();
  const bySymbol = new Map<string, Bucket>();
  const reachedSymbols = new Set<string>(input.excluded);
  const screensOf = new Map<string, string[]>();
  for (const r of input.reached) {
    reachedSymbols.add(r.symbol);
    screensOf.set(r.symbol, [...r.screens]);
  }
  for (const place of input.places) {
    const line = byLine.get(`${place.file}:${place.line}`) ?? bucket();
    add(line, place.texts, place.screens);
    byLine.set(`${place.file}:${place.line}`, line);
    if (!place.symbol) continue;
    reachedSymbols.add(place.symbol);
    const sym = bySymbol.get(place.symbol) ?? bucket();
    add(sym, place.texts, place.screens);
    bySymbol.set(place.symbol, sym);
  }
  // A class is reached when one of its members is. An uncalled method stays unreached.
  for (const symbol of [...reachedSymbols]) {
    reachedSymbols.add(ownerSymbol(symbol));
  }

  const orphan = new Set(input.orphans);
  const linked = (screens: readonly string[]) => screens.some((s) => !orphan.has(s));
  // A member of a screen helpwright.yaml leaves out is left out with it.
  const leftOut = new Set(input.excluded);
  for (const symbol of input.excluded) {
    leftOut.add(ownerSymbol(symbol));
  }
  const skipped = (symbol: string) => leftOut.has(symbol) || leftOut.has(ownerSymbol(symbol));
  const explain = (item: InventoryItem): { ok: boolean; screens: string[] } => {
    const line = byLine.get(`${item.file}:${item.line}`);
    if (line) return { ok: true, screens: [...line.screens] };
    if (item.kind === 'text' || item.kind === 'field') {
      const screens = screensOf.get(item.symbol);
      if (screens) return { ok: true, screens };
    }
    if (UI.has(item.kind) && item.texts.length > 0) {
      const sym = bySymbol.get(item.symbol);
      if (sym && item.texts.every((t) => sym.texts.has(t)))
        return { ok: true, screens: [...sym.screens] };
    }
    return { ok: false, screens: [] };
  };

  let total = 0;
  let explained = 0;
  let linkedCount = 0;
  let shown = 0;
  let notUi = 0;
  let notExplained = 0;
  const reasonCounts = new Map<string, number>();
  const gaps: GapFact[] = [];

  for (const item of input.items) {
    if (skipped(item.symbol)) continue;
    if (item.kind === 'string') {
      const use = item.use ?? 'not_explained';
      if (use === 'shown') shown++;
      else if (use === 'not_ui') {
        notUi++;
        for (const reason of item.reasons ?? [])
          reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
      } else {
        notExplained++;
        gaps.push(
          gap('unexplained_string', 'string', item.symbol, item.texts, item.file, item.line),
        );
      }
      continue;
    }
    if (!UI.has(item.kind)) continue;
    total++;
    const found = explain(item);
    if (!found.ok) {
      gaps.push(gap('unreached_ui', item.kind, item.symbol, item.texts, item.file, item.line));
      continue;
    }
    explained++;
    if (linked(found.screens)) linkedCount++;
  }

  const generated = new Set(input.generated ?? []);
  for (const d of input.declarations) {
    if (reachedSymbols.has(d.symbol) || skipped(d.symbol) || generated.has(d.file)) continue;
    gaps.push(gap('unreached_declaration', d.kind, d.symbol, [], d.file, d.line));
  }

  const reasons: Record<string, number> = {};
  for (const reason of [...reasonCounts.keys()].sort())
    reasons[reason] = reasonCounts.get(reason) ?? 0;

  return {
    stats: {
      ui: { total, explained, linked: linkedCount },
      strings: { shown, not_ui: notUi, not_explained: notExplained, reasons },
    },
    gaps,
  };
}
