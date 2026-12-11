import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const bin = fileURLToPath(new URL('../src/bin.ts', import.meta.url));

// The real process: exit codes and streams as an agent sees them.
describe('bin', () => {
  it('exits 0 and prints one envelope', () => {
    const r = spawnSync(process.execPath, [bin, '--json', '--version'], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stderr).toBe('');
    expect(JSON.parse(r.stdout)).toMatchObject({ ok: true, command: 'version' });
  });

  it('exits 1 on an unknown command', () => {
    const r = spawnSync(process.execPath, [bin, 'nope'], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('');
    expect(r.stderr).toContain('fix: Run: helpwright --help');
  });

  it('stops quietly when the reader closes the pipe early', () => {
    // `helpwright --help | head -c 1`: the help is longer than what the reader takes.
    const r = spawnSync('/bin/sh', ['-c', `"${process.execPath}" "${bin}" --help | head -c 1`], {
      encoding: 'utf8',
    });
    expect(r.status).toBe(0);
    expect(r.stderr).not.toContain('EPIPE');
  });
});
