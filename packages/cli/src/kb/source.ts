/** The app's files as the KB and the FAQs cite them, and whether cited lines are still the same. */
import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import type { LockedCode } from '@helpwright/core';
import { hash8 } from '../artifacts/hash.ts';
import { codeTexts, type Literal } from './texts.ts';

export interface SourceFile {
  lines: string[];
  texts: Literal[];
}

/** Files under the app's root, each read once. Null: no such file. */
export class SourceFiles {
  private readonly files = new Map<string, SourceFile | null>();
  private readonly root: string;

  constructor(root: string) {
    this.root = root;
  }

  get(file: string): SourceFile | null {
    let known = this.files.get(file);
    if (known === undefined) {
      known = this.read(file);
      this.files.set(file, known);
    }
    return known;
  }

  private read(file: string): SourceFile | null {
    if (posix.isAbsolute(file)) return null;
    try {
      const lines = readFileSync(join(this.root, file), 'utf8').split(/\r\n|\r|\n/);
      if (lines.at(-1) === '') lines.pop();
      return { lines, texts: codeTexts(file, lines) };
    } catch {
      return null; // not there, or a folder
    }
  }
}

/** What lines say: their place and indentation don't matter. */
export const linesHash = (lines: readonly string[], line: number, end: number) =>
  hash8(lines.slice(line - 1, end).map((l) => l.trim()));

/** Whether a file still has the lines: where they were, or in exactly one other place. */
export function sameCode(lines: readonly string[], cited: LockedCode): boolean {
  if (cited.end <= lines.length && linesHash(lines, cited.line, cited.end) === cited.hash)
    return true;
  const size = cited.end - cited.line;
  let places = 0;
  for (let line = 1; line + size <= lines.length; line++)
    if (linesHash(lines, line, line + size) === cited.hash) places++;
  return places === 1;
}
