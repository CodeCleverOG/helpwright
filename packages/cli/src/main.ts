import { parseArgs, type ParseArgsOptionsConfig } from 'node:util';
import { TOOL_NAME } from '@helpwright/core';
import { COMMANDS, findCommand, type Command, type CommandResult } from './commands.ts';
import { createLogger, type Logger, type TextSink } from './log.ts';
import { ExitCode, HelpwrightError, usageError, type Envelope, type ErrorItem } from './output.ts';

export interface Io {
  stdout: TextSink;
  stderr: TextSink;
  env: Record<string, string | undefined>;
  /** The folder the command works on; defaults to the process's working directory. */
  cwd?: string;
  /** Asks the person at the terminal; left out when there is none. */
  ask?: (question: string) => Promise<string>;
}

const GLOBAL_OPTIONS = {
  json: { type: 'boolean' },
  verbose: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean' },
} as const;

interface Invocation {
  name: string;
  args: string[];
  options: Record<string, string | boolean | string[] | undefined>;
  json: boolean;
}

/**
 * Parses in two passes: a loose one that knows every option, to find the command name, then a
 * strict one with the global options and that command's own, so `--screens` works for `show`
 * only. Options may come before or after the command name.
 */
function parse(argv: string[], commands: readonly Command[]): Invocation {
  const all: ParseArgsOptionsConfig = { ...GLOBAL_OPTIONS };
  for (const c of commands) Object.assign(all, c.options);
  const loose = parseArgs({ args: argv, options: all, allowPositionals: true, strict: false });
  const command = commands.find((c) => c.name === loose.positionals[0]);
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      options: { ...GLOBAL_OPTIONS, ...command?.options },
      allowPositionals: true,
    });
  } catch (err) {
    // Node's parse errors add a second sentence about `--`; the fix line replaces it.
    const message = err instanceof Error ? err.message : String(err);
    throw usageError(message.split('. ')[0]?.replace(/\.?$/, '.') ?? message, command?.name);
  }
  const { values, positionals } = parsed;
  const [first, ...rest] = positionals;
  const json = values.json === true;
  const options = Object.fromEntries(
    Object.entries(values).filter(([k]) => !(k in GLOBAL_OPTIONS)),
  );
  if (values.version) return { name: 'version', args: [], options: {}, json };
  if (values.help)
    return { name: 'help', args: first === undefined ? [] : [first], options: {}, json };
  return { name: first ?? 'help', args: rest, options, json };
}

/** Runs one CLI invocation and returns its exit code. Never throws. */
export async function run(
  argv: string[],
  io: Io,
  commands: readonly Command[] = COMMANDS,
): Promise<ExitCode> {
  // Read the flags from the raw args first, so a parse error still honours --json and --verbose.
  let json = argv.includes('--json');
  const log = createLogger(
    io.stderr,
    argv.includes('--verbose') || io.env[`${TOOL_NAME.toUpperCase()}_DEBUG`] === '1',
  );
  let commandName: string | null = null;
  try {
    const invocation = parse(argv, commands);
    json = invocation.json;
    commandName = invocation.name;
    const command = findCommand(commands, invocation.name);
    log.debug(`run ${command.name} ${JSON.stringify(invocation.args)}`);
    const result = await command.run({
      args: invocation.args,
      options: invocation.options,
      log,
      cwd: io.cwd ?? process.cwd(),
      env: io.env,
      stderr: io.stderr,
      ask: io.ask,
    });
    writeResult(io, json, commandName, result);
    return result.exitCode ?? ExitCode.ok;
  } catch (err) {
    writeFailure(io, json, commandName, toErrorItems(err, log));
    return err instanceof HelpwrightError ? err.exitCode : ExitCode.error;
  }
}

function toErrorItems(err: unknown, log: Logger): ErrorItem[] {
  if (err instanceof HelpwrightError) return err.items();
  log.debug(err instanceof Error ? (err.stack ?? err.message) : String(err));
  return [
    {
      code: 'internal',
      message: `Internal error: ${err instanceof Error ? err.message : String(err)}`,
      fix: `Re-run with --verbose to see details, and report it as a ${TOOL_NAME} bug.`,
    },
  ];
}

function writeEnvelope(io: Io, envelope: Envelope): void {
  io.stdout.write(`${JSON.stringify(envelope)}\n`);
}

function writeResult(io: Io, json: boolean, command: string, result: CommandResult): void {
  const { warnings = [], errors = [], exitCode = ExitCode.ok } = result;
  if (json) {
    const ok = exitCode === ExitCode.ok;
    writeEnvelope(io, { ok, command, data: result.data, errors, warnings });
    return;
  }
  if (result.text) io.stdout.write(`${result.text}\n`);
  for (const w of warnings) {
    io.stderr.write(`warning: ${w.message}\n${w.fix ? `  fix: ${w.fix}\n` : ''}`);
  }
  writeErrors(io, errors);
}

function writeErrors(io: Io, errors: readonly ErrorItem[]): void {
  for (const e of errors) io.stderr.write(`error: ${e.message}\n  fix: ${e.fix}\n`);
}

function writeFailure(io: Io, json: boolean, command: string | null, errors: ErrorItem[]): void {
  if (json) {
    writeEnvelope(io, { ok: false, command, data: null, errors, warnings: [] });
    return;
  }
  writeErrors(io, errors);
}
