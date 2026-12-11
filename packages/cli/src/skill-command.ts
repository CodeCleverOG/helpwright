/**
 * `helpwright skill install <host>...`: writes the Helpwright skill for each agent into the app here, into
 * the apps named by `--project`, and with `--global` into the user's skills folder for every
 * project. The skill's files travel inside the standalone binary as one SEA asset (`skill.json`,
 * written by `scripts/build.ts`), so the skill an app gets is always the one of the Helpwright that
 * installs it.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { getAsset, isSea } from 'node:sea';
import { TOOL_NAME } from '@helpwright/core';
import pkg from '../package.json' with { type: 'json' };
import type { Command } from './commands.ts';
import { HelpwrightError, usageError } from './output.ts';

/** Name of the SEA asset holding the skill's files. */
export const SKILL_ASSET = 'skill.json';

/** `skills/helpwright/` in the repo; undefined in the bundled binary (CommonJS), which uses the asset. */
const REPO_SKILL =
  (import.meta.dirname as string | undefined) &&
  join(import.meta.dirname, '..', '..', '..', 'skills', 'helpwright');

/** The skill's files by path inside the skill folder (`SKILL.md`, `reference/kb-format.md`). */
export type SkillFiles = Record<string, string>;

/** Reads `SKILL.md` and `reference/*.md` under `dir`, sorted by path. */
export function readSkillDir(dir: string): SkillFiles {
  const out: SkillFiles = { 'SKILL.md': readFileSync(join(dir, 'SKILL.md'), 'utf8') };
  for (const file of readdirSync(join(dir, 'reference'))
    .filter((f) => f.endsWith('.md'))
    .sort())
    out[`reference/${file}`] = readFileSync(join(dir, 'reference', file), 'utf8');
  return out;
}

/** The skill: from the binary's asset, or from the repo when run from source. */
export function builtinSkill(): SkillFiles {
  if (isSea()) return JSON.parse(getAsset(SKILL_ASSET, 'utf8')) as SkillFiles;
  if (!REPO_SKILL) throw new Error('skill folder not found');
  return readSkillDir(REPO_SKILL);
}

/** For Cursor versions without Agent Skills: a rule that points at the skill. */
export const CURSOR_RULE = `---
description: Write or update this app's user manual (KB) with Helpwright, and write FAQs from it when asked. Use when asked to write or update the user manual, help docs, knowledge base, or FAQs, or when @helpwright is called with no request (then it does all the work the app needs now).
alwaysApply: false
---
Follow the instructions in \`.cursor/skills/helpwright/SKILL.md\` exactly. Its \`reference/\` files are in \`.cursor/skills/helpwright/reference/\`.
`;

interface Host {
  name: string;
  /** The skill folder, relative to the app root. */
  folder: string;
  /** The skill folder for every project, relative to the user's home. */
  global: string;
  /** Other files it writes, relative to the app root. */
  extra?: Record<string, string>;
}

/**
 * Where each agent reads skills (from their docs). Claude Code: `.claude/skills/`, and
 * `~/.claude/skills/` for every project. Codex: `.agents/skills/`, read in every folder from where
 * it runs up to the repository root, and `~/.agents/skills/` for every project. Cursor:
 * `.cursor/skills/` (plus a rule for versions without skills), and `~/.cursor/skills/` for every
 * project.
 */
export const HOSTS: Record<string, Host> = {
  claude: {
    name: 'Claude Code',
    folder: '.claude/skills/helpwright',
    global: '.claude/skills/helpwright',
  },
  cursor: {
    name: 'Cursor',
    folder: '.cursor/skills/helpwright',
    global: '.cursor/skills/helpwright',
    extra: { '.cursor/rules/helpwright.mdc': CURSOR_RULE },
  },
  codex: {
    name: 'Codex',
    folder: '.agents/skills/helpwright',
    global: '.agents/skills/helpwright',
  },
};

const hostList = Object.keys(HOSTS).join('|');

/** Makes `dir` hold exactly `files`: an older skill's other files go. */
function writeSkill(dir: string, files: SkillFiles): void {
  rmSync(dir, { recursive: true, force: true });
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
}

/** One place the skill goes: the user's home (`--global`) or an app's root. */
interface Target {
  root: string;
  global: boolean;
}

/** `~` and `~/x` against the user's home; other paths against `cwd`. */
function expandPath(path: string, cwd: string, home: string): string {
  if (path === '~') return home;
  if (path.startsWith('~/') || path.startsWith('~\\')) return join(home, path.slice(2));
  return resolve(cwd, path);
}

export const skillCommand = (skill: () => SkillFiles = builtinSkill): Command => ({
  name: 'skill',
  summary: `Install the ${TOOL_NAME} skill for one or more agents into the app here, into apps by path (--project), or for every project (--global)`,
  usage: `${TOOL_NAME} skill install <${hostList}>... [--global] [--project <path>]...`,
  options: { global: { type: 'boolean' }, project: { type: 'string', multiple: true } },
  run(ctx) {
    const [action, ...names] = ctx.args;
    const keys = [...new Set(names.flatMap((n) => n.split(',')).filter((n) => n !== ''))];
    if (action !== 'install' || keys.length === 0)
      throw usageError(
        `skill takes: install <${hostList}>... [--global] [--project <path>]...`,
        'skill',
      );
    for (const key of keys)
      if (!HOSTS[key])
        throw usageError(`There is no agent "${key}". Choose one of: ${hostList}.`, 'skill');
    const home = ctx.env.HOME ?? ctx.env.USERPROFILE ?? homedir();
    const projectOption = ctx.options.project;
    const projects = Array.isArray(projectOption)
      ? projectOption
      : typeof projectOption === 'string'
        ? [projectOption]
        : [];
    const targets: Target[] = [];
    if (ctx.options.global === true) targets.push({ root: home, global: true });
    const apps = projects.length || targets.length ? projects : [ctx.cwd];
    // Every app is checked before anything is written: one wrong path writes nothing.
    for (const path of apps) {
      const root = path === ctx.cwd ? path : expandPath(path, ctx.cwd, home);
      if (!existsSync(join(root, 'pubspec.yaml'))) {
        const here = root === ctx.cwd;
        throw new HelpwrightError(
          'not_app_root',
          !existsSync(root)
            ? `There is no folder ${root}.`
            : `There is no pubspec.yaml in ${root}: the skill goes in the app's root.`,
          here
            ? `Run it in the folder with pubspec.yaml: cd <app> && ${TOOL_NAME} skill install ${keys.join(' ')}`
            : `Give the folder with pubspec.yaml: ${TOOL_NAME} skill install ${keys.join(' ')} --project <app>`,
        );
      }
      if (!targets.some((t) => !t.global && t.root === root)) targets.push({ root, global: false });
    }
    const files = skill();
    const installed = [];
    const lines = [];
    for (const target of targets)
      for (const key of keys) {
        const host = HOSTS[key] as Host;
        const folder = target.global ? host.global : host.folder;
        writeSkill(join(target.root, folder), files);
        const extra = target.global ? {} : (host.extra ?? {});
        for (const [path, text] of Object.entries(extra)) {
          mkdirSync(dirname(join(target.root, path)), { recursive: true });
          writeFileSync(join(target.root, path), text);
        }
        const shown = (path: string) =>
          target.root === ctx.cwd && !target.global
            ? relative(ctx.cwd, join(target.root, path))
            : join(target.root, path);
        const written = [`${shown(folder)}/`, ...Object.keys(extra).map(shown)];
        installed.push({
          agent: key,
          global: target.global,
          ...(target.global ? {} : { app: target.root }),
          written,
        });
        lines.push(
          `Installed the ${TOOL_NAME} ${pkg.version} skill for ${host.name}${target.global ? ' (every project)' : ''}: ${written.join(', ')}`,
        );
      }
    return {
      data: { version: pkg.version, installed, files: Object.keys(files) },
      text: lines.join('\n'),
    };
  },
});
