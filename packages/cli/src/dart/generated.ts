/**
 * Generated Dart files in the app's own `lib/`. They are analyzed like any file (the walk
 * needs gen-l10n's class and auto_route's route classes), but they are not code a person wrote:
 * their strings and declarations are never coverage gaps. Three signals, after codegraph's
 * generated-file detection: a generator's file name (`*.g.dart`), a "generated" banner in a
 * comment at the top, and the files `flutter gen-l10n` writes (which carry no banner).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { skipDir, type FlutterApp } from './detect.ts';
import { readGenL10nConfig } from './l10n.ts';

/** File names code generators give their output (build_runner builders, protobuf, mocks). */
const GENERATED_NAMES = [
  /\.g\.dart$/,
  /\.freezed\.dart$/,
  /\.gr\.dart$/,
  /\.config\.dart$/,
  /\.mocks\.dart$/,
  /\.pb\.dart$/,
  /\.pbenum\.dart$/,
  /\.pbjson\.dart$/,
  /\.pbgrpc\.dart$/,
  /\.chopper\.dart$/,
  /\.gen\.dart$/,
];

/** How far into a file a banner is looked for, so a generator's own source isn't flagged. */
const HEADER_LINES = 30;
/** Every banner names generation; "do not edit" alone is also how people mark a hand-kept list. */
const BANNER =
  /generated code|@generated|auto-?generated|generated (?:by|file|with|from)|code generated/i;

/** A comment near the top of the file says a tool wrote it. */
export function hasGeneratedBanner(content: string): boolean {
  const lines = content.slice(0, 4096).split('\n').slice(0, HEADER_LINES);
  return lines.some((line) => /^\s*(?:\/\/|\/?\*)/.test(line) && BANNER.test(line));
}

export function isGeneratedName(file: string): boolean {
  return GENERATED_NAMES.some((p) => p.test(file));
}

/**
 * The app's generated Dart files under `lib/`, relative to the app with `/` separators
 * (`lib/l10n/app_localizations_en.dart`), sorted.
 */
export function generatedFiles(app: FlutterApp): string[] {
  const out = new Set<string>();
  // gen-l10n writes its output file and one `<stem>_<locale>.dart` per locale beside it.
  const l10n = readGenL10nConfig(app);
  const l10nDir = l10n && dirname(l10n.outputFile);
  const l10nStem = l10n && basename(l10n.outputFile, '.dart');
  const visit = (dir: string) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const path = join(dir, e.name);
      if (e.isDirectory()) {
        if (!skipDir(e.name)) visit(path);
        continue;
      }
      if (!e.isFile() || !e.name.endsWith('.dart')) continue;
      const rel = relative(app.dir, path).split(sep).join('/');
      const fromL10n =
        dir === l10nDir && (e.name === `${l10nStem}.dart` || e.name.startsWith(`${l10nStem}_`));
      if (fromL10n || isGeneratedName(e.name)) {
        out.add(rel);
        continue;
      }
      let content: string;
      try {
        content = readFileSync(path, 'utf8');
      } catch {
        continue;
      }
      if (hasGeneratedBanner(content)) out.add(rel);
    }
  };
  visit(join(app.dir, 'lib'));
  return [...out].sort();
}
