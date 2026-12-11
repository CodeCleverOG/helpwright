/**
 * Deep links found in platform files → artifact `deep_link` nodes. The same pattern declared on iOS
 * and Android is one node. Which screen a link opens (`opens`) is the engine's job.
 */
import { slug } from '../artifacts/ids.ts';
import type { Fact } from './strings.ts';

/** One declared link: `myapp://*`, `https://example.com/albums/*`. */
export interface LinkAt {
  pattern: string;
  file: string;
  line: number;
  extractor: string;
}

/** A build variable (`$(PRODUCT_BUNDLE_IDENTIFIER)`, `${applicationId}`) only the build knows. */
export const hasBuildVariable = (s: string) => /\$\(|\$\{/.test(s);

/**
 * One node per pattern, from its first declaration (by file, then line). Ids are the pattern's
 * slug, with `*` as `any` (`deep_link.https_example_com_albums_any`); patterns with the same
 * slug get `_2`, `_3` in pattern order.
 */
export function deepLinkFacts(links: readonly LinkAt[]): Fact<'deep_link'>[] {
  const first = new Map<string, LinkAt>();
  for (const l of [...links].sort((a, b) =>
    a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line,
  )) {
    if (!first.has(l.pattern)) first.set(l.pattern, l);
  }
  const used = new Set<string>();
  const facts: Fact<'deep_link'>[] = [];
  for (const pattern of [...first.keys()].sort()) {
    const at = first.get(pattern);
    if (at === undefined) continue;
    const base = `deep_link.${slug(pattern.replaceAll('*', ' any '))}`;
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}_${n}`;
    used.add(id);
    facts.push({
      id,
      kind: 'deep_link',
      source: { file: at.file, line: at.line, extractor: at.extractor, confidence: 'exact' },
      pattern,
    });
  }
  return facts.sort((a, b) => (a.id < b.id ? -1 : 1));
}
