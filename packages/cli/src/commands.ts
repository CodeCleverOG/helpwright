import type { ParseArgsOptionsConfig } from 'node:util';
import { TOOL_NAME } from '@helpwright/core';
import pkg from '../package.json' with { type: 'json' };
import type { Logger, TextSink } from './log.ts';
import {
  HelpwrightError,
  usageError,
  type ErrorItem,
  type ExitCode,
  type WarningItem,
} from './output.ts';
import { showCommand, statusCommand } from './inspect-commands.ts';
import { initCommand, prepareCommand, scanCommand } from './project-commands.ts';
import { approveCommand, diffCommand, exportCommand, validateCommand } from './kb-commands.ts';
import { skillCommand } from './skill-command.ts';
import { uninstallCommand } from './uninstall-command.ts';

export const VERSION = pkg.version;

export interface CommandContext {
  /** Positional arguments after the command name. */
  args: string[];
  /** The command's own options (`Command.options`), as parsed. */
  options: Record<string, string | boolean | string[] | undefined>;
  log: Logger;
  /** The project folder the command works on (absolute). */
  cwd: string;
  env: Record<string, string | undefined>;
  /** For progress and tool output; stdout is reserved for the result. */
  stderr: TextSink;
  /** Asks the person at the terminal; undefined when there is none (an agent, a script, CI). */
  ask?: ((question: string) => Promise<string>) | undefined;
}

export interface CommandResult {
  /** Goes into the envelope's `data` in `--json` mode. */
  data: unknown;
  /** Printed on stdout in human mode. */
  text: string;
  warnings?: WarningItem[];
  /** Problems the command found in what it checked: the result is still printed, the exit code isn't 0. */
  errors?: ErrorItem[];
  exitCode?: ExitCode;
}

export interface Command {
  name: string;
  summary: string;
  usage: string;
  /** Options this command takes besides the global ones (`node:util` parseArgs format). */
  options?: ParseArgsOptionsConfig;
  run(ctx: CommandContext): CommandResult | Promise<CommandResult>;
}

export function findCommand(commands: readonly Command[], name: string): Command {
  const command = commands.find((c) => c.name === name);
  if (!command) {
    throw new HelpwrightError(
      'unknown_command',
      `Unknown command "${name}".`,
      `Run: ${TOOL_NAME} --help`,
    );
  }
  return command;
}

const GLOBAL_HELP = `Global options:
  --json      Print only one JSON envelope on stdout: { ok, command, data, errors, warnings }
  --verbose   Print debug logs on stderr (same as ${TOOL_NAME.toUpperCase()}_DEBUG=1)
  -h, --help  Show help
  --version   Print the version

Exit codes: 0 ok, 1 error, 2 docs to update (diff), 3 validation failed, 4 preflight failed`;

function describe(c: Command) {
  return { name: c.name, summary: c.summary, usage: c.usage };
}

function helpCommand(commands: () => readonly Command[]): Command {
  return {
    name: 'help',
    summary: 'Show help for all commands or one command',
    usage: `${TOOL_NAME} help [command]`,
    run({ args }) {
      if (args.length > 1) throw usageError('help takes at most one command name.', 'help');
      const [name] = args;
      if (name !== undefined) {
        const c = findCommand(commands(), name);
        return {
          data: { commands: [describe(c)] },
          text: `Usage: ${c.usage}\n\n${c.summary}.\n\n${GLOBAL_HELP}`,
        };
      }
      const all = commands();
      const width = Math.max(...all.map((c) => c.name.length));
      const list = all.map((c) => `  ${c.name.padEnd(width)}  ${c.summary}`).join('\n');
      return {
        data: { commands: all.map(describe) },
        text: `${TOOL_NAME} ${VERSION}\n\nUsage: ${TOOL_NAME} <command> [options]\n\nCommands:\n${list}\n\n${GLOBAL_HELP}`,
      };
    },
  };
}

const versionCommand: Command = {
  name: 'version',
  summary: `Print the ${TOOL_NAME} version`,
  usage: `${TOOL_NAME} version`,
  run({ args }) {
    if (args.length > 0) throw usageError('version takes no arguments.', 'version');
    return { data: { version: VERSION }, text: `${TOOL_NAME} ${VERSION}` };
  },
};

export const COMMANDS: readonly Command[] = [
  helpCommand(() => COMMANDS),
  versionCommand,
  initCommand,
  prepareCommand(),
  scanCommand(),
  statusCommand,
  showCommand,
  validateCommand,
  diffCommand(),
  approveCommand(),
  exportCommand(),
  skillCommand(),
  uninstallCommand(),
];
