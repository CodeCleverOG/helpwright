/** `helpwright skill install`: the skill, from inside Helpwright, into an app or the user's skills folder. */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { VERSION } from '../src/commands.ts';
import { run } from '../src/main.ts';
import { ExitCode, type Envelope } from '../src/output.ts';
import { parse } from 'yaml';
import { CURSOR_RULE, builtinSkill, readSkillDir } from '../src/skill-command.ts';
import { tempDir } from './fake-project.ts';

const repoSkill = join(import.meta.dirname, '../../../skills/helpwright');

let app: string;
let home: string;
beforeEach(() => {
  app = tempDir();
  home = tempDir();
  writeFileSync(join(app, 'pubspec.yaml'), 'name: my_app\n');
});

async function cli(argv: string[], cwd = app) {
  let stdout = '';
  let stderr = '';
  const code = await run(argv, {
    stdout: { write: (s: string) => (stdout += s) },
    stderr: { write: (s: string) => (stderr += s) },
    env: { HOME: home },
    cwd,
  });
  return { code, stdout, stderr };
}
const json = async (...argv: string[]) => {
  const r = await cli([...argv, '--json']);
  return { code: r.code, ...(JSON.parse(r.stdout) as Envelope) };
};

/** Every file under `dir`, by relative path, with its text. */
function tree(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out[relative(dir, p).split('\\').join('/')] = readFileSync(p, 'utf8');
    }
  };
  if (existsSync(dir)) walk(dir);
  return out;
}

/** The YAML between the first two `---` lines; throws as the agents' parsers do on bad YAML. */
const frontmatter = (text: string): Record<string, unknown> => {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!m?.[1]) throw new Error('no frontmatter');
  return parse(m[1], { strict: true, uniqueKeys: true }) as Record<string, unknown>;
};

describe('the skill Helpwright carries', () => {
  it('has frontmatter that parses as YAML, with a name and a description agents accept', () => {
    const meta = frontmatter(builtinSkill()['SKILL.md'] ?? '');
    expect(Object.keys(meta)).toEqual(['name', 'description']);
    expect(meta.name).toBe('helpwright');
    expect(typeof meta.description).toBe('string');
    // Agent skill descriptions are capped at 1024 characters.
    expect((meta.description as string).length).toBeLessThanOrEqual(1024);
    const rule = frontmatter(CURSOR_RULE);
    expect(typeof rule.description).toBe('string');
    expect(rule.alwaysApply).toBe(false);
  });

  it('is SKILL.md and every reference file, as in the repo', () => {
    const skill = builtinSkill();
    expect(Object.keys(skill)[0]).toBe('SKILL.md');
    expect(Object.keys(skill)).toContain('reference/kb-format.md');
    expect(skill).toEqual(readSkillDir(repoSkill));
    expect(skill['SKILL.md']).toContain(`This skill is for **Helpwright ${VERSION}**.`);
  });
});

describe('helpwright skill install', () => {
  it.each([
    ['claude', '.claude/skills/helpwright', 'Claude Code'],
    ['codex', '.agents/skills/helpwright', 'Codex'],
  ])('%s: the skill in %s, exactly', async (key, folder, name) => {
    const r = await cli(['skill', 'install', key]);
    expect(r).toEqual({
      code: ExitCode.ok,
      stderr: '',
      stdout: `Installed the helpwright ${VERSION} skill for ${name}: ${folder}/\n`,
    });
    expect(tree(join(app, folder))).toEqual(builtinSkill());
    expect(Object.keys(tree(app)).sort()).toEqual(
      ['pubspec.yaml', ...Object.keys(builtinSkill()).map((f) => `${folder}/${f}`)].sort(),
    );
  });

  it('cursor: the skill and the rule that points at it', async () => {
    const r = await json('skill', 'install', 'cursor');
    expect(r.data).toEqual({
      version: VERSION,
      installed: [
        {
          agent: 'cursor',
          global: false,
          app,
          written: ['.cursor/skills/helpwright/', '.cursor/rules/helpwright.mdc'],
        },
      ],
      files: Object.keys(builtinSkill()),
    });
    expect(tree(join(app, '.cursor/skills/helpwright'))).toEqual(builtinSkill());
    const rule = readFileSync(join(app, '.cursor/rules/helpwright.mdc'), 'utf8');
    expect(rule).toContain('alwaysApply: false');
    expect(rule).toContain('`.cursor/skills/helpwright/SKILL.md`');
  });

  it('again: the same bytes; an older skill’s other files go, the app’s own stay', async () => {
    await cli(['skill', 'install', 'claude']);
    const first = tree(app);
    writeFileSync(join(app, '.claude/skills/helpwright/reference/old.md'), 'from an older skill');
    writeFileSync(join(app, '.claude/skills/helpwright/SKILL.md'), 'edited');
    mkdirSync(join(app, '.claude/skills/mine'), { recursive: true });
    writeFileSync(join(app, '.claude/skills/mine/SKILL.md'), 'the app’s own skill');
    await cli(['skill', 'install', 'claude']);
    expect(tree(app)).toEqual({ ...first, '.claude/skills/mine/SKILL.md': 'the app’s own skill' });
  });

  it('--global: Claude Code’s skills folder for every project, no pubspec.yaml needed', async () => {
    const elsewhere = tempDir();
    const r = await cli(['skill', 'install', 'claude', '--global'], elsewhere);
    expect(r.code).toBe(ExitCode.ok);
    expect(r.stdout).toBe(
      `Installed the helpwright ${VERSION} skill for Claude Code (every project): ${join(home, '.claude/skills/helpwright')}/\n`,
    );
    expect(tree(join(home, '.claude/skills/helpwright'))).toEqual(builtinSkill());
    expect(tree(elsewhere)).toEqual({});
  });

  it('--global: Codex’s skills folder for every project', async () => {
    expect((await cli(['skill', 'install', 'codex', '--global'])).code).toBe(ExitCode.ok);
    expect(tree(join(home, '.agents/skills/helpwright'))).toEqual(builtinSkill());
    expect(Object.keys(tree(app))).toEqual(['pubspec.yaml']);
  });

  it('--global: Cursor’s skills folder for every project, without the app rule', async () => {
    expect((await cli(['skill', 'install', 'cursor', '--global'])).code).toBe(ExitCode.ok);
    expect(tree(home)).toEqual(
      Object.fromEntries(
        Object.entries(builtinSkill()).map(([f, t]) => [`.cursor/skills/helpwright/${f}`, t]),
      ),
    );
    expect(Object.keys(tree(app))).toEqual(['pubspec.yaml']);
  });

  it('no app here: refused, nothing written', async () => {
    const empty = tempDir();
    const r = await cli(['skill', 'install', 'claude', '--json'], empty);
    const e = JSON.parse(r.stdout) as Envelope;
    expect(e.errors.map((x) => x.code)).toEqual(['not_app_root']);
    expect(e.errors[0]?.fix).toBe(
      'Run it in the folder with pubspec.yaml: cd <app> && helpwright skill install claude',
    );
    expect(tree(empty)).toEqual({});
  });

  it('several agents at once, written apart or with commas, each named once', async () => {
    const r = await cli(['skill', 'install', 'claude', 'codex,cursor', 'claude']);
    expect(r.code).toBe(ExitCode.ok);
    expect(r.stdout.split('\n').filter(Boolean)).toEqual([
      `Installed the helpwright ${VERSION} skill for Claude Code: .claude/skills/helpwright/`,
      `Installed the helpwright ${VERSION} skill for Codex: .agents/skills/helpwright/`,
      `Installed the helpwright ${VERSION} skill for Cursor: .cursor/skills/helpwright/, .cursor/rules/helpwright.mdc`,
    ]);
    for (const folder of [
      '.claude/skills/helpwright',
      '.agents/skills/helpwright',
      '.cursor/skills/helpwright',
    ])
      expect(tree(join(app, folder))).toEqual(builtinSkill());
  });

  it('--project: into each app by path (relative, ~, repeated), not the folder it runs in', async () => {
    const other = join(home, 'apps', 'other');
    mkdirSync(other, { recursive: true });
    writeFileSync(join(other, 'pubspec.yaml'), 'name: other\n');
    const here = tempDir();
    writeFileSync(join(here, 'pubspec.yaml'), 'name: here\n');
    const r = await cli(
      [
        'skill',
        'install',
        'claude',
        '--project',
        relative(here, app),
        '--project',
        '~/apps/other',
        '--project',
        app,
      ],
      here,
    );
    expect([r.code, r.stderr]).toEqual([ExitCode.ok, '']);
    expect(r.stdout.split('\n').filter(Boolean)).toEqual([
      `Installed the helpwright ${VERSION} skill for Claude Code: ${join(app, '.claude/skills/helpwright')}/`,
      `Installed the helpwright ${VERSION} skill for Claude Code: ${join(other, '.claude/skills/helpwright')}/`,
    ]);
    expect(tree(join(app, '.claude/skills/helpwright'))).toEqual(builtinSkill());
    expect(tree(join(other, '.claude/skills/helpwright'))).toEqual(builtinSkill());
    expect(tree(here)).toEqual({ 'pubspec.yaml': 'name: here\n' });
  });

  it('--global with --project: both; the folder it runs in is left alone', async () => {
    const here = tempDir();
    const e = await cli(
      ['skill', 'install', 'codex', '--global', '--project', app, '--json'],
      here,
    );
    const data = (JSON.parse(e.stdout) as Envelope).data as { installed: unknown[] };
    expect(data.installed).toEqual([
      { agent: 'codex', global: true, written: [`${join(home, '.agents/skills/helpwright')}/`] },
      {
        agent: 'codex',
        global: false,
        app,
        written: [`${join(app, '.agents/skills/helpwright')}/`],
      },
    ]);
    expect(tree(join(home, '.agents/skills/helpwright'))).toEqual(builtinSkill());
    expect(tree(join(app, '.agents/skills/helpwright'))).toEqual(builtinSkill());
    expect(tree(here)).toEqual({});
  });

  it('--project to a missing folder or one with no pubspec.yaml: nothing written anywhere', async () => {
    const noApp = tempDir();
    for (const [path, message] of [
      [join(noApp, 'gone'), `There is no folder ${join(noApp, 'gone')}.`],
      [noApp, `There is no pubspec.yaml in ${noApp}: the skill goes in the app's root.`],
    ] as const) {
      const e = await json(
        'skill',
        'install',
        'claude',
        '--global',
        '--project',
        app,
        '--project',
        path,
      );
      expect([e.code, e.errors[0]?.code, e.errors[0]?.message]).toEqual([
        ExitCode.error,
        'not_app_root',
        message,
      ]);
      expect(e.errors[0]?.fix).toBe(
        'Give the folder with pubspec.yaml: helpwright skill install claude --project <app>',
      );
    }
    expect(tree(home)).toEqual({});
    expect(tree(app)).toEqual({ 'pubspec.yaml': 'name: my_app\n' });
    expect(tree(noApp)).toEqual({});
  });

  it('refuses wrong arguments', async () => {
    for (const argv of [
      ['skill'],
      ['skill', 'install'],
      ['skill', 'add', 'claude'],
      ['skill', 'install', ','],
      ['skill', 'install', 'claude', '--project'],
    ]) {
      const e = await json(...argv);
      expect([argv, e.code, e.errors.map((x) => x.code)]).toEqual([
        argv,
        ExitCode.error,
        ['usage'],
      ]);
    }
    const e = await json('skill', 'install', 'vscode');
    expect(e.errors[0]?.message).toBe(
      'There is no agent "vscode". Choose one of: claude|cursor|codex.',
    );
    expect(tree(app)).toEqual({ 'pubspec.yaml': 'name: my_app\n' });
  });
});
