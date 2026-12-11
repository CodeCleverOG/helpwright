/**
 * Starts the Dart analyzer helper and talks to it (Code Query API).
 *
 * The helper is an AOT-compiled executable: it runs on its own
 * runtime and analyzes the app with the app's SDK (`sdk_path`). It is found, in order, at
 * `HELPWRIGHT_DART_HELPER`, next to the `helpwright` binary, then in this repo's `analyzers/dart/build/`.
 *
 * Every response is checked against the protocol schemas, so a helper that drifts from the
 * contract fails loudly instead of feeding the engine bad data.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import {
  CODE_QUERY_METHODS,
  RpcResponse,
  TOOL_NAME,
  validate,
  type CodeQueryMethod,
  type CodeQueryParams,
  type CodeQueryResult,
  PROTOCOL_VERSION,
} from '@helpwright/core';
import pkg from '../../package.json' with { type: 'json' };
import type { Logger } from '../log.ts';
import { HelpwrightError } from '../output.ts';

/** The helper version this CLI speaks to (`helperVersion` in analyzers/dart): Helpwright's own version. */
export const HELPER_VERSION = pkg.version;
export const HELPER_NAME = 'helpwright_dart_helper';

/** The helper's file name on this platform (`.exe` on Windows). */
export const helperFile = (platform: NodeJS.Platform = process.platform) =>
  platform === 'win32' ? `${HELPER_NAME}.exe` : HELPER_NAME;

const FIX_BUILD = `Rebuild the helper: run "pnpm build:helper" in the ${TOOL_NAME} repo (or reinstall ${TOOL_NAME}).`;

/** Where the helper executable is, or a `helper_missing` error. */
export function findHelper(env: Record<string, string | undefined>, isSea: boolean): string {
  // Undefined in the bundled binary (CommonJS), where the sibling file is used instead.
  const here = import.meta.dirname as string | undefined;
  const candidates = [
    env.HELPWRIGHT_DART_HELPER,
    isSea ? join(dirname(process.execPath), helperFile()) : undefined,
    here && join(here, '..', '..', '..', '..', 'analyzers', 'dart', 'build', helperFile()),
  ].filter((c): c is string => c !== undefined && c !== '');
  const found = candidates.find((c) => existsSync(c));
  if (found === undefined) {
    throw new HelpwrightError(
      'helper_missing',
      `The Dart analyzer helper (${HELPER_NAME}) was not found. Looked in: ${candidates.join(', ')}.`,
      FIX_BUILD,
    );
  }
  return found;
}

export interface Helper {
  request<M extends CodeQueryMethod>(
    method: M,
    params: CodeQueryParams<M>,
  ): Promise<CodeQueryResult<M>>;
  /** Sends `shutdown` and waits for the process to exit. */
  close(): Promise<void>;
}

interface Pending {
  method: CodeQueryMethod;
  resolve(result: unknown): void;
  reject(error: Error): void;
}

function issues(list: readonly { path: string; message: string }[]): string {
  return list.map((i) => `${i.path}: ${i.message}`).join('; ');
}

/** An error the helper answered with: its JSON-RPC code says what went wrong. */
export class HelperError extends HelpwrightError {
  readonly method: CodeQueryMethod;
  readonly rpcCode: number;

  constructor(method: CodeQueryMethod, rpcCode: number, text: string) {
    super('helper_failed', `Helper error in ${method} (${rpcCode}): ${text}`, FIX_BUILD);
    this.method = method;
    this.rpcCode = rpcCode;
  }
}

function helperFailed(message: string): HelpwrightError {
  return new HelpwrightError('helper_failed', message, FIX_BUILD);
}

/** Spawns the helper. Its stderr goes to the debug log. */
export function startHelper(
  path: string,
  opts: { env: Record<string, string | undefined>; log: Logger },
): Helper {
  const child = spawn(path, ['--stdio'], { env: opts.env, stdio: ['pipe', 'pipe', 'pipe'] });
  const pending = new Map<number, Pending>();
  let nextId = 1;
  let exited: Error | null = null;

  const failAll = (error: Error) => {
    exited ??= error;
    for (const p of pending.values()) p.reject(error);
    pending.clear();
  };
  child.on('error', (err) => {
    failAll(helperFailed(`Could not start ${path}: ${err.message}`));
  });
  // Writing to a helper that already exited fails with EPIPE; 'exit' reports it.
  child.stdin.on('error', () => undefined);
  child.on('exit', (code, signal) => {
    failAll(helperFailed(`The Dart analyzer helper stopped (${signal ?? `exit ${code}`}).`));
  });
  createInterface({ input: child.stderr }).on('line', (line) => {
    opts.log.debug(`helper: ${line}`);
  });
  createInterface({ input: child.stdout }).on('line', (line) => {
    let message: unknown;
    try {
      message = JSON.parse(line);
    } catch {
      failAll(helperFailed(`The helper wrote something that isn't JSON: ${line.slice(0, 200)}`));
      return;
    }
    const checked = validate(RpcResponse, message);
    if (!checked.ok) {
      failAll(helperFailed(`Malformed helper response: ${issues(checked.issues)}`));
      return;
    }
    const response = checked.value;
    const p = typeof response.id === 'number' ? pending.get(response.id) : undefined;
    if (p === undefined) return;
    pending.delete(response.id as number);
    if ('error' in response) {
      const { code, message: text } = response.error;
      p.reject(new HelperError(p.method, code, text));
      return;
    }
    const result = validate(CODE_QUERY_METHODS[p.method].result, response.result);
    if (!result.ok) {
      p.reject(
        helperFailed(
          `The helper's ${p.method} result breaks the contract: ${issues(result.issues)}`,
        ),
      );
      return;
    }
    p.resolve(result.value);
  });

  const request = <M extends CodeQueryMethod>(
    method: M,
    params: CodeQueryParams<M>,
  ): Promise<CodeQueryResult<M>> =>
    new Promise((resolve, reject) => {
      if (exited) {
        reject(exited);
        return;
      }
      const id = nextId++;
      pending.set(id, { method, resolve: resolve, reject });
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });

  return {
    request,
    async close() {
      if (exited) return;
      const done = new Promise<void>((resolve) =>
        child.once('exit', () => {
          resolve();
        }),
      );
      try {
        await request('shutdown', {});
      } catch {
        // Already stopped: nothing to shut down.
      }
      child.stdin.end();
      await done;
    },
  };
}

/** Starts the helper on an app and checks it speaks this CLI's protocol and version. */
export async function openAnalysis(
  path: string,
  opts: {
    env: Record<string, string | undefined>;
    log: Logger;
    root: string;
    sdkPath: string;
    exclude: string[];
  },
): Promise<Helper> {
  const helper = startHelper(path, opts);
  try {
    const init = await helper.request('initialize', {
      protocol_version: PROTOCOL_VERSION,
      root: opts.root,
      sdk_path: opts.sdkPath,
      exclude: opts.exclude,
    });
    if (init.analyzer.version !== HELPER_VERSION) {
      throw helperFailed(
        `The Dart analyzer helper is version ${init.analyzer.version}, but this ${TOOL_NAME} needs ${HELPER_VERSION}.`,
      );
    }
    return helper;
  } catch (err) {
    await helper.close();
    throw err;
  }
}
