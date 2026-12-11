/** `helpwright uninstall`: removes the installed binary and its helper, and with --skills the global skills. */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CommandContext } from '../src/commands.ts';
import { run } from '../src/main.ts';
import { HelpwrightError } from '../src/output.ts';
import { uninstallCommand, type UninstallSystem } from '../src/uninstall-command.ts';
import { tempDir } from './fake-project.ts';

let bin: string;
let home: string;
let calls: { run: string[][]; detach: string[][] };

function system(platform: NodeJS.Platform, binary?: string, pathOutput = ''): UninstallSystem {
  return {
    binary: () => binary,
    platform,
    run: (file, args) => (calls.run.push([file, ...args]), pathOutput),
    detach: (file, args) => void calls.detach.push([file, ...args]),
  };
}

function ctx(options: CommandContext['options'] = {}, answer?: string, args: string[] = []) {
  const asked: string[] = [];
  const c = {
    args,
    options,
    cwd: home,
    env: { HOME: home },
    log: { debug() {} },
    stderr: { write() {} },
    ask:
      answer === undefined
        ? undefined
        : (q: string) => {
            asked.push(q);
            return Promise.resolve(answer);
          },
  } as unknown as CommandContext;
  return { c, asked };
}

beforeEach(() => {
  bin = tempDir();
  home = tempDir();
  calls = { run: [], detach: [] };
  writeFileSync(join(bin, 'helpwright'), 'binary');
  writeFileSync(join(bin, 'helpwright_dart_helper'), 'helper');
  writeFileSync(join(bin, 'other-tool'), 'keep');
});

describe('helpwright uninstall on macOS and Linux', () => {
  it('asks, then removes helpwright and the helper and keeps the folder and its other files', async () => {
    const { c, asked } = ctx({}, 'yes');
    const r = await uninstallCommand(system('darwin', join(bin, 'helpwright'))).run(c);
    expect(asked[0]).toContain(join(bin, 'helpwright'));
    expect(asked[0]).toContain(join(bin, 'helpwright_dart_helper'));
    expect(existsSync(join(bin, 'helpwright'))).toBe(false);
    expect(existsSync(join(bin, 'helpwright_dart_helper'))).toBe(false);
    expect(existsSync(join(bin, 'other-tool'))).toBe(true);
    expect(r.text).toContain(`Removed helpwright and helpwright_dart_helper from ${bin}.`);
    expect(r.data).toMatchObject({ dir: bin, skills: [], path_updated: false });
    expect(calls).toEqual({ run: [], detach: [] });
  });

  it('removes nothing unless the answer is yes', async () => {
    const { c } = ctx({}, 'no');
    const r = await uninstallCommand(system('linux', join(bin, 'helpwright'))).run(c);
    expect(r.text).toBe('Nothing removed.');
    expect(existsSync(join(bin, 'helpwright'))).toBe(true);
    expect(existsSync(join(bin, 'helpwright_dart_helper'))).toBe(true);
  });

  it('with no terminal, refuses unless --yes is given', async () => {
    const cmd = uninstallCommand(system('linux', join(bin, 'helpwright')));
    await expect(cmd.run(ctx().c)).rejects.toMatchObject({ code: 'not_interactive' });
    expect(existsSync(join(bin, 'helpwright'))).toBe(true);
    await cmd.run(ctx({ yes: true }).c);
    expect(existsSync(join(bin, 'helpwright'))).toBe(false);
  });

  it('works when the helper is already gone', async () => {
    const r = await uninstallCommand(system('linux', join(bin, 'helpwright'))).run(
      ctx({ yes: true }).c,
    );
    expect(r.text).toContain('Removed helpwright and helpwright_dart_helper');
    writeFileSync(join(bin, 'helpwright'), 'binary');
    const again = await uninstallCommand(system('linux', join(bin, 'helpwright'))).run(
      ctx({ yes: true }).c,
    );
    expect(again.text).toContain(`Removed helpwright from ${bin}.`);
    expect(existsSync(join(bin, 'helpwright'))).toBe(false);
  });

  it('with --skills also removes the skills installed for every project, never one in an app', async () => {
    for (const folder of ['.claude/skills/helpwright', '.agents/skills/helpwright']) {
      mkdirSync(join(home, folder), { recursive: true });
      writeFileSync(join(home, folder, 'SKILL.md'), 'skill');
    }
    mkdirSync(join(home, '.claude/skills/other'), { recursive: true });
    const app = join(home, 'my_app');
    mkdirSync(join(app, '.claude/skills/helpwright'), { recursive: true });
    const { c, asked } = ctx({ skills: true }, 'yes');
    const r = await uninstallCommand(system('darwin', join(bin, 'helpwright'))).run(c);
    expect(asked[0]).toContain(join(home, '.claude/skills/helpwright'));
    expect(existsSync(join(home, '.claude/skills/helpwright'))).toBe(false);
    expect(existsSync(join(home, '.agents/skills/helpwright'))).toBe(false);
    expect(existsSync(join(home, '.claude/skills/other'))).toBe(true);
    expect(existsSync(join(app, '.claude/skills/helpwright'))).toBe(true);
    expect(r.data).toMatchObject({
      skills: [join(home, '.claude/skills/helpwright'), join(home, '.agents/skills/helpwright')],
    });
    expect(r.text).toContain(`Removed the skill in ${join(home, '.agents/skills/helpwright')}.`);
  });

  it('without --skills leaves the global skills', async () => {
    mkdirSync(join(home, '.claude/skills/helpwright'), { recursive: true });
    await uninstallCommand(system('darwin', join(bin, 'helpwright'))).run(ctx({ yes: true }).c);
    expect(existsSync(join(home, '.claude/skills/helpwright'))).toBe(true);
  });
});

describe('helpwright uninstall on Windows', () => {
  beforeEach(() => {
    writeFileSync(join(bin, 'helpwright.exe'), 'binary');
    writeFileSync(join(bin, 'helpwright_dart_helper.exe'), 'helper');
  });

  it('removes the helper, takes the folder off the user Path, and leaves helpwright.exe to a detached command', async () => {
    const exe = join(bin, 'helpwright.exe');
    const r = await uninstallCommand(system('win32', exe, 'removed\r\n')).run(ctx({ yes: true }).c);
    expect(existsSync(join(bin, 'helpwright_dart_helper.exe'))).toBe(false);
    // A running .exe can't delete itself: the detached command does it after Helpwright exits.
    expect(existsSync(exe)).toBe(true);
    expect(calls.run).toHaveLength(1);
    expect(calls.run[0]?.[0]).toBe('powershell.exe');
    expect(calls.run[0]?.at(-1)).toContain(`$d = '${bin}'`);
    expect(calls.detach).toEqual([
      [
        'cmd.exe',
        '/d',
        '/c',
        `ping -n 3 127.0.0.1 >nul & del /f /q "${exe}" & rmdir "${bin}" 2>nul`,
      ],
    ]);
    expect(r.text).toContain(
      `Removed helpwright.exe and helpwright_dart_helper.exe from ${bin}, and that folder from your user Path.`,
    );
    expect(r.data).toMatchObject({ path_updated: true });
  });

  it('says nothing about the Path when the folder was not on it', async () => {
    const r = await uninstallCommand(system('win32', join(bin, 'helpwright.exe'), '')).run(
      ctx({ yes: true }).c,
    );
    expect(r.text).not.toContain('Path');
    expect(r.data).toMatchObject({ path_updated: false });
  });

  it('quotes a folder with an apostrophe for PowerShell', async () => {
    const odd = join(bin, "O'Brien");
    mkdirSync(odd);
    writeFileSync(join(odd, 'helpwright.exe'), 'binary');
    await uninstallCommand(system('win32', join(odd, 'helpwright.exe'))).run(ctx({ yes: true }).c);
    expect(calls.run[0]?.at(-1)).toContain(`$d = '${odd.replaceAll("'", "''")}'`);
  });
});

describe('helpwright uninstall, other cases', () => {
  it('from source, there is nothing to uninstall', async () => {
    const pending = Promise.resolve(
      uninstallCommand(system('darwin', undefined)).run(ctx({ yes: true }).c),
    );
    await expect(pending).rejects.toBeInstanceOf(HelpwrightError);
    await expect(pending).rejects.toMatchObject({ code: 'not_installed' });
  });

  it('takes no arguments', async () => {
    await expect(
      uninstallCommand(system('darwin', join(bin, 'helpwright'))).run(
        ctx({ yes: true }, undefined, ['x']).c,
      ),
    ).rejects.toMatchObject({ code: 'usage' });
    expect(existsSync(join(bin, 'helpwright'))).toBe(true);
  });

  it('is listed in help, and from source it removes nothing', async () => {
    let stdout = '';
    const code = await run(['uninstall', '--yes', '--json'], {
      stdout: { write: (s: string) => (stdout += s) },
      stderr: { write() {} },
      env: { HOME: home },
      cwd: home,
    });
    expect(code).toBe(1);
    expect(JSON.parse(stdout)).toMatchObject({ ok: false, errors: [{ code: 'not_installed' }] });
    let help = '';
    await run(['help'], {
      stdout: { write: (s: string) => (help += s) },
      stderr: { write() {} },
      env: {},
      cwd: home,
    });
    expect(help).toMatch(/uninstall\s+Remove helpwright from this computer/);
  });
});
