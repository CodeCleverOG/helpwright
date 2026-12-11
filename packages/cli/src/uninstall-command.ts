/**
 * `helpwright uninstall`: removes this Helpwright (`helpwright` and `helpwright_dart_helper`, side by side in the folder
 * the running binary is in) and, on Windows, takes that folder off the user Path, as the install
 * scripts' uninstall does. With `--skills` it also removes the skills installed for every project
 * (`helpwright skill install --global`). Apps' `.helpwright/` folders and the skills inside apps stay.
 *
 * A running `.exe` can't delete itself on Windows, so there `helpwright.exe` is deleted by a short
 * detached command that waits for this process to exit.
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, rmSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { isSea } from 'node:sea';
import { TOOL_NAME } from '@helpwright/core';
import type { Command } from './commands.ts';
import { helperFile } from './dart/helper.ts';
import { HelpwrightError, usageError } from './output.ts';
import { HOSTS } from './skill-command.ts';

/** What the command needs from the machine, so tests can stand in for it. */
export interface UninstallSystem {
  /** The installed `helpwright` binary; undefined when Helpwright runs from source. */
  binary(): string | undefined;
  platform: NodeJS.Platform;
  /** Runs a program and returns its stdout. */
  run(file: string, args: string[]): string;
  /** Starts a program that outlives this process. */
  detach(file: string, args: string[]): void;
}

const defaultSystem: UninstallSystem = {
  binary: () => (isSea() ? process.execPath : undefined),
  platform: process.platform,
  run: (file, args) => execFileSync(file, args, { encoding: 'utf8', windowsHide: true }),
  detach: (file, args) => {
    spawn(file, args, { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  },
};

/** PowerShell that takes `dir` off the user Path; prints `removed` when it was on it. */
const removeFromUserPath = (dir: string) =>
  `$d = '${dir.replaceAll("'", "''")}'; ` +
  `$p = @([Environment]::GetEnvironmentVariable('Path', 'User') -split ';' | Where-Object { $_ }); ` +
  `if ($p -contains $d) { [Environment]::SetEnvironmentVariable('Path', (($p | Where-Object { $_ -ne $d }) -join ';'), 'User'); 'removed' }`;

export const uninstallCommand = (system: UninstallSystem = defaultSystem): Command => ({
  name: 'uninstall',
  summary: `Remove ${TOOL_NAME} from this computer (with --skills, also the skills installed for every project)`,
  usage: `${TOOL_NAME} uninstall [--skills] [--yes]`,
  options: { skills: { type: 'boolean' }, yes: { type: 'boolean' } },
  async run(ctx) {
    if (ctx.args.length > 0) throw usageError('uninstall takes no arguments.', 'uninstall');
    const binary = system.binary();
    if (!binary)
      throw new HelpwrightError(
        'not_installed',
        `This ${TOOL_NAME} runs from source, so there is nothing to uninstall.`,
        `To remove the development link: pnpm link:global --remove`,
      );
    const windows = system.platform === 'win32';
    const dir = dirname(binary);
    const helper = join(dir, helperFile(system.platform));
    const home = ctx.env.HOME ?? ctx.env.USERPROFILE ?? homedir();
    const skills =
      ctx.options.skills === true
        ? [...new Set(Object.values(HOSTS).map((h) => join(home, h.global)))].filter(existsSync)
        : [];

    const removing = [binary, ...(existsSync(helper) ? [helper] : []), ...skills];
    if (ctx.options.yes !== true) {
      if (!ctx.ask)
        throw new HelpwrightError(
          'not_interactive',
          `${TOOL_NAME} uninstall asks before it removes anything, and there is no terminal to ask in.`,
          `Run it in a terminal, or add --yes: ${TOOL_NAME} uninstall${ctx.options.skills ? ' --skills' : ''} --yes`,
        );
      const answer = await ctx.ask(
        `This removes:\n${removing.map((p) => `  ${p}`).join('\n')}\n` +
          `Your apps' .helpwright/ folders and the skills inside your apps stay. Type yes to uninstall: `,
      );
      if (answer.trim().toLowerCase() !== 'yes')
        return { data: { removed: [], skills: [] }, text: 'Nothing removed.' };
    }

    for (const path of skills) rmSync(path, { recursive: true, force: true });
    if (existsSync(helper)) unlinkSync(helper);
    let pathUpdated = false;
    if (windows) {
      pathUpdated =
        system
          .run('powershell.exe', [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            removeFromUserPath(dir),
          ])
          .trim() === 'removed';
      // Waits about two seconds for this process to exit, deletes helpwright.exe, then the folder if empty.
      system.detach('cmd.exe', [
        '/d',
        '/c',
        `ping -n 3 127.0.0.1 >nul & del /f /q "${binary}" & rmdir "${dir}" 2>nul`,
      ]);
    } else {
      // A running binary can be deleted here. The folder stays, as with install.sh (~/.local/bin).
      unlinkSync(binary);
    }

    const lines = [
      `Removed ${basename(binary)}${removing.includes(helper) ? ` and ${basename(helper)}` : ''} from ${dir}${pathUpdated ? ', and that folder from your user Path' : ''}.`,
      ...skills.map((p) => `Removed the skill in ${p}.`),
      `Your apps' .helpwright/ folders${skills.length ? ' and the skills inside your apps' : ' and skills'} are left as they are.`,
    ];
    return {
      data: {
        dir,
        removed: removing.filter((p) => !skills.includes(p)),
        skills,
        path_updated: pathUpdated,
      },
      text: lines.join('\n'),
    };
  },
});
