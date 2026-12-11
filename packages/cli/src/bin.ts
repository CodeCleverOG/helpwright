#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { run, type Io } from './main.ts';

/** One line typed by a person; empty when they close the input (Ctrl+C, Ctrl+D) instead. */
const ask = (question: string) =>
  new Promise<string>((resolve) => {
    const lines = createInterface({ input: process.stdin, output: process.stderr });
    lines.on('close', () => {
      resolve('');
    });
    lines.question(question, (answer) => {
      resolve(answer);
      lines.close();
    });
  });

// A reader that stops early (`helpwright status --json | head`) closes the pipe: the rest of the output
// has nowhere to go, which is not an error of the command.
for (const stream of [process.stdout, process.stderr]) {
  stream.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code !== 'EPIPE') throw err;
    process.exit(process.exitCode ?? 0);
  });
}

const io: Io = { stdout: process.stdout, stderr: process.stderr, env: process.env };
if (process.stdin.isTTY && process.stderr.isTTY && process.stdout.isTTY) io.ask = ask;

void run(process.argv.slice(2), io).then((code) => {
  process.exitCode = code;
});
