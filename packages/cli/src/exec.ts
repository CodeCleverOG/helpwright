import { spawn } from 'node:child_process';
import type { TextSink } from './log.ts';

/** Runs a program and returns its exit code. Its output goes to `output` (stderr in the CLI). */
export type Runner = (program: string, args: readonly string[], cwd: string) => Promise<number>;

/** A program's file name on this platform: Flutter's `flutter` and `dart` are batch files on Windows. */
export function toolFile(tool: string, platform: NodeJS.Platform = process.platform): string {
  return platform === 'win32' ? `${tool}.bat` : tool;
}

/**
 * How to start `program`. Windows starts a batch file only through cmd.exe, which joins the
 * arguments into one line: the path is quoted, and so is an argument with anything but plain
 * characters. Elsewhere, no shell.
 */
export function spawnCommand(
  program: string,
  args: readonly string[],
  platform: NodeJS.Platform = process.platform,
): { command: string; args: string[]; shell: boolean } {
  if (platform !== 'win32' || !/\.(bat|cmd)$/i.test(program))
    return { command: program, args: [...args], shell: false };
  const quote = (s: string) => {
    if (/^[\w.:=/\\@+-]+$/.test(s)) return s;
    if (/["%^&|<>]/.test(s)) throw new Error(`Can't pass ${JSON.stringify(s)} to ${program}.`);
    return `"${s}"`;
  };
  return { command: `"${program}"`, args: args.map(quote), shell: true };
}

/** The real runner: no shell (but for Windows batch files), stdout and stderr forwarded, so `--json` stdout stays clean. */
export function processRunner(output: TextSink, env: Record<string, string | undefined>): Runner {
  return (program, args, cwd) =>
    new Promise((resolve, reject) => {
      const run = spawnCommand(program, args);
      const child = spawn(run.command, run.args, {
        cwd,
        env,
        shell: run.shell,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      child.stdout.on('data', (chunk: Buffer) => output.write(chunk.toString()));
      child.stderr.on('data', (chunk: Buffer) => output.write(chunk.toString()));
      child.on('error', reject);
      child.on('close', (code, signal) => {
        resolve(code ?? (signal ? 128 : 1));
      });
    });
}
