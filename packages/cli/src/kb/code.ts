/**
 * The app's declarations and their fingerprints, as change detection names them: a
 * **code symbol** is `<file>#<name>` (`lib/core/utils.dart#Utils.showErrorToast`), the file
 * relative to the app root and the name as the artifacts write it (`reaches`, `source.symbol`).
 * The file makes it unique without the package; the name is the helper's symbol after its `#`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isSea } from 'node:sea';
import type { CodeQueryResult } from '@helpwright/core';
import type { CommandContext } from '../commands.ts';
import { readConfig } from '../config.ts';
import { findHelper, openAnalysis, type Helper } from '../dart/helper.ts';
import { orphanParts } from '../dart/preflight.ts';
import { dartSdkPath, findFlutterSdk } from '../dart/toolchain.ts';
import { nestedExcludes } from '../project-commands.ts';
import { projectApps } from '../project.ts';

export interface CodeDecl {
  symbol: string;
  kind: string;
  line: number;
  end: number;
  fingerprint: string;
}

/** One version of a file: its declarations, or why it has none (it doesn't parse). */
export type FileCode = { file: string; decls: CodeDecl[] } | { file: string; error: string };

/** Fingerprints files by their content (any version). */
export interface Code {
  /** The app's analyzed files now (relative to the app root). */
  files(): Promise<string[]>;
  fingerprint(files: readonly { file: string; content: string }[]): Promise<FileCode[]>;
  close(): Promise<void>;
}

/** Opens what fingerprints an app's code; the app by its root, relative to the project. */
export type OpenCode = (ctx: CommandContext, appRoot: string) => Promise<Code>;

/** `my_app#Utils.show` or `my_app/pages/view#Card` in `lib/x.dart` → `lib/x.dart#Utils.show`. */
export const codeKey = (file: string, name: string) => `${file}#${name}`;
export const keyName = (key: string) => key.slice(key.lastIndexOf('#') + 1);
export const keyFile = (key: string) => key.slice(0, key.lastIndexOf('#'));

type Fingerprints = CodeQueryResult<'fingerprints'>['files'];

export function fromHelper(files: Fingerprints): FileCode[] {
  return files.map((f) =>
    'error' in f
      ? { file: f.file, error: f.error }
      : {
          file: f.file,
          decls: f.declarations.map((d) => ({
            symbol: codeKey(f.file, d.symbol.slice(d.symbol.lastIndexOf('#') + 1)),
            kind: d.kind,
            line: d.line,
            end: d.end,
            fingerprint: d.fingerprint,
          })),
        },
  );
}

/** The innermost declaration around a line: the shortest one that holds it. */
export function enclosing(decls: readonly CodeDecl[], line: number): CodeDecl | null {
  let best: CodeDecl | null = null;
  for (const d of decls)
    if (d.line <= line && line <= d.end && (!best || d.end - d.line < best.end - best.line))
      best = d;
  return best;
}

/** The real one: the Dart helper on the app, started on first use. */
export const helperCode: OpenCode = (ctx, appRoot) => {
  let open: Promise<Helper> | null = null;
  const helper = () =>
    (open ??= (async () => {
      const config = readConfig(ctx.cwd);
      const detected = projectApps(ctx.cwd, config);
      const app = detected.apps.find((a) => a.root === appRoot);
      if (!app) throw new Error(`no Flutter app at ${appRoot}`);
      const exclude = config?.exclude?.paths ?? [];
      return openAnalysis(findHelper(ctx.env, isSea()), {
        env: ctx.env,
        log: ctx.log,
        root: app.dir,
        sdkPath: dartSdkPath(findFlutterSdk(app.dir, ctx.env)),
        exclude: [
          ...exclude,
          ...nestedExcludes(ctx.cwd, app, detected.nested),
          ...orphanParts(app, exclude),
        ],
      });
    })());
  return Promise.resolve({
    async files() {
      return (await (await helper()).request('files', {})).files;
    },
    async fingerprint(files) {
      if (!files.length) return [];
      const r = await (await helper()).request('fingerprints', { files: [...files] });
      return fromHelper(r.files);
    },
    async close() {
      if (open) await (await open.catch(() => null))?.close();
    },
  });
};

/** The current content of the app's files, for fingerprinting; a file that's gone is left out. */
export function currentContents(appDir: string, files: Iterable<string>) {
  return [...new Set(files)].sort().flatMap((file) => {
    try {
      return [{ file, content: readFileSync(join(appDir, file), 'utf8') }];
    } catch {
      return [];
    }
  });
}
