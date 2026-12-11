/**
 * The analyzer half of preflight: analyzer **errors** in the app's
 * files stop the scan with exit 4, because artifacts built from code that doesn't resolve would
 * depend on the machine, not only the code. Warnings and infos never stop it.
 *
 * Errors are grouped by folder, so a broken feature folder is one problem with one fix
 * ("fix them, or exclude the folder"). Missing generated code (`uri_has_not_been_generated`)
 * gets the same generator commands as the generated-files check instead.
 */
import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { TOOL_NAME, type CodeQueryResult } from '@helpwright/core';
import type { ErrorItem } from '../output.ts';
import { relPath, type FlutterApp } from './detect.ts';
import { directiveOn, missingCodeIssues, ownTarget, type MissingRef } from './preflight.ts';

type Diagnostic = CodeQueryResult<'diagnostics'>['diagnostics'][number];

const NOT_GENERATED = 'uri_has_not_been_generated';
/** How many errors one problem lists before "and N more". */
const SHOWN = 5;

/** The URI quoted at the end of `Target of URI hasn't been generated: 'x.g.dart'.` */
function quotedUri(message: string): string | null {
  return /'([^']+)'\.?\s*$/.exec(message)?.[1] ?? null;
}

function sourceLine(file: string, line: number): string {
  try {
    return readFileSync(file, 'utf8').split(/\r?\n/)[line - 1] ?? '';
  } catch {
    return '';
  }
}

export function analysisIssues(
  app: FlutterApp,
  projectDir: string,
  diagnostics: readonly Diagnostic[],
): ErrorItem[] {
  const errors = diagnostics.filter((d) => d.severity === 'error');
  const missing: MissingRef[] = [];
  const byFolder = new Map<string, Diagnostic[]>();
  for (const d of errors) {
    const abs = join(app.dir, ...d.file.split('/'));
    if (d.code === NOT_GENERATED) {
      const uri = quotedUri(d.message);
      const target = uri === null ? null : ownTarget(app, abs, uri);
      if (target !== null) {
        missing.push({ target, directive: directiveOn(sourceLine(abs, d.line)) ?? 'import' });
        continue;
      }
    }
    const folder = posix.dirname(d.file);
    byFolder.set(folder, [...(byFolder.get(folder) ?? []), d]);
  }

  const unique = [...new Map(missing.map((m) => [m.target, m])).values()].sort((a, b) =>
    a.target < b.target ? -1 : 1,
  );
  const issues = missingCodeIssues(app, { projectDir }, unique);
  const inProject = (p: string) => relPath(projectDir, join(app.dir, ...p.split('/')));
  for (const [folder, list] of [...byFolder].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const shown = list
      .slice(0, SHOWN)
      .map((d) => `${inProject(d.file)}:${d.line} ${d.message} (${d.code})`);
    const more = list.length > SHOWN ? `; and ${list.length - SHOWN} more` : '';
    const n = list.length;
    issues.push({
      code: 'analysis_errors',
      message: `${n} analysis error${n === 1 ? '' : 's'} in ${inProject(folder)}/: ${shown.join('; ')}${more}.`,
      fix: `Fix them, or add "${posix.join(folder, '**')}" to exclude.paths in .${TOOL_NAME}/helpwright.yaml (relative to the app root).`,
    });
  }
  return issues;
}
