/**
 * Development install: links a global `helpwright` command to the CLI source, so edits take
 * effect without rebuilding. `--remove` deletes the link again.
 * Uses npm's global bin folder, so no shell config changes are needed.
 */
import { execFileSync } from 'node:child_process';
import { lstatSync, readlinkSync, symlinkSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { TOOL_NAME } from '../packages/core/src/index.ts';

const source = join(import.meta.dirname, '..', 'packages', 'cli', 'src', 'bin.ts');
const prefix = execFileSync('npm', ['prefix', '-g'], { encoding: 'utf8' }).trim();
const link = join(prefix, 'bin', TOOL_NAME);

function existingTarget(): string | null {
  try {
    lstatSync(link);
  } catch {
    return null;
  }
  try {
    return readlinkSync(link);
  } catch {
    return link; // a regular file, not a link
  }
}

const target = existingTarget();
if (target !== null && target !== source) {
  process.stderr.write(
    `${link} already exists and is not this checkout's link. Not touching it.\n`,
  );
  process.exit(1);
}

if (process.argv.includes('--remove')) {
  if (target !== null) unlinkSync(link);
  process.stdout.write(target === null ? `No link at ${link}\n` : `Removed ${link}\n`);
} else {
  if (target === null) symlinkSync(source, link);
  process.stdout.write(`${link} -> ${source}\n`);
}
