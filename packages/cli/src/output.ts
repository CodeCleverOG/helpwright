import { SCHEMA_VERSION, TOOL_NAME } from '@helpwright/core';

/** Exit codes shared by every command. */
export const ExitCode = {
  ok: 0,
  error: 1,
  stale: 2,
  validationFailed: 3,
  preflightFailed: 4,
} as const;
export type ExitCode = (typeof ExitCode)[keyof typeof ExitCode];

/** Every error names the next step in `fix`, so an agent can relay it or act on it. */
export interface ErrorItem {
  code: string;
  message: string;
  fix: string;
}

export interface WarningItem {
  code: string;
  message: string;
  fix?: string;
}

/** The only thing written to stdout in `--json` mode. */
export interface Envelope {
  ok: boolean;
  command: string | null;
  data: unknown;
  errors: ErrorItem[];
  warnings: WarningItem[];
}

/** An expected failure. The CLI turns it into an error item and an exit code. */
export class HelpwrightError extends Error {
  readonly code: string;
  readonly fix: string;
  readonly exitCode: ExitCode;
  /** Further problems found together with this one (e.g. every preflight failure). */
  readonly more: readonly ErrorItem[];

  constructor(
    code: string,
    message: string,
    fix: string,
    exitCode: ExitCode = ExitCode.error,
    more: readonly ErrorItem[] = [],
  ) {
    super(message);
    this.name = 'HelpwrightError';
    this.code = code;
    this.fix = fix;
    this.exitCode = exitCode;
    this.more = more;
  }

  /** One error carrying several problems; the first one is the error itself. */
  static of(items: readonly [ErrorItem, ...ErrorItem[]], exitCode: ExitCode): HelpwrightError {
    const [first, ...rest] = items;
    return new HelpwrightError(first.code, first.message, first.fix, exitCode, rest);
  }

  items(): ErrorItem[] {
    return [{ code: this.code, message: this.message, fix: this.fix }, ...this.more];
  }
}

export function usageError(message: string, command?: string): HelpwrightError {
  const help = command ? `${TOOL_NAME} help ${command}` : `${TOOL_NAME} --help`;
  return new HelpwrightError('usage', message, `Run: ${help}`);
}

/** Stops at a file a newer Helpwright wrote (`schema_version` above this one's): this Helpwright can't read it. */
export function newerFormat(file: string, data: unknown): void {
  const version = (data as { schema_version?: unknown } | null)?.schema_version;
  if (typeof version === 'number' && version > SCHEMA_VERSION)
    throw new HelpwrightError(
      'newer_format',
      `${file} was written by a newer ${TOOL_NAME} (format ${version}; this one reads up to ${SCHEMA_VERSION}).`,
      `Update ${TOOL_NAME}, then run the command again.`,
    );
}
