import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Command } from '../src/commands.ts';
import { VERSION } from '../src/commands.ts';
import { run } from '../src/main.ts';
import { ExitCode, HelpwrightError, type Envelope } from '../src/output.ts';

async function cli(argv: string[], env: Record<string, string> = {}, commands?: Command[]) {
  let stdout = '';
  let stderr = '';
  const io = {
    stdout: { write: (s: string) => (stdout += s) },
    stderr: { write: (s: string) => (stderr += s) },
    env,
  };
  const code = await run(argv, io, commands);
  return { code, stdout, stderr };
}

/** In --json mode stdout must be exactly one JSON envelope line. */
function envelope(stdout: string): Envelope {
  const lines = stdout.split('\n');
  expect(lines).toHaveLength(2);
  expect(lines[1]).toBe('');
  return JSON.parse(lines[0] ?? '') as Envelope;
}

describe('version', () => {
  it('is one version for the CLI, core, the helper and the skill', () => {
    const root = join(import.meta.dirname, '../../..');
    const read = (path: string) => readFileSync(join(root, path), 'utf8');
    const core = JSON.parse(read('packages/core/package.json')) as { version: string };
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+(-[0-9a-z.]+)?$/);
    expect(core.version).toBe(VERSION);
    expect(read('analyzers/dart/pubspec.yaml')).toContain(`\nversion: ${VERSION}\n`);
    expect(read('skills/helpwright/SKILL.md')).toContain(
      `This skill is for **Helpwright ${VERSION}**.`,
    );
    expect(read('CHANGELOG.md')).toContain(`## ${VERSION} `);
  });

  it.each([['--version'], ['version']])('prints the version for %s', async (arg) => {
    const r = await cli([arg]);
    expect(r).toEqual({ code: 0, stdout: `helpwright ${VERSION}\n`, stderr: '' });
  });

  it('prints an envelope with --json', async () => {
    const r = await cli(['--json', '--version']);
    expect(r.code).toBe(ExitCode.ok);
    expect(r.stderr).toBe('');
    expect(envelope(r.stdout)).toEqual({
      ok: true,
      command: 'version',
      data: { version: VERSION },
      errors: [],
      warnings: [],
    });
  });

  it('takes --json after the command too', async () => {
    expect(envelope((await cli(['version', '--json'])).stdout).ok).toBe(true);
  });

  it('rejects extra arguments', async () => {
    const r = await cli(['version', 'extra']);
    expect(r.code).toBe(ExitCode.error);
    expect(r.stderr).toBe(
      'error: version takes no arguments.\n  fix: Run: helpwright help version\n',
    );
  });
});

describe('help', () => {
  it.each([[[]], [['--help']], [['-h']], [['help']]])('shows global help for %j', async (argv) => {
    const r = await cli(argv);
    expect(r.code).toBe(ExitCode.ok);
    expect(r.stdout).toContain('Usage: helpwright <command> [options]');
    expect(r.stdout).toMatch(/^ {2}version +Print the helpwright version$/m);
    expect(r.stdout).toContain('4 preflight failed');
    expect(r.stderr).toBe('');
  });

  it.each([[['help', 'version']], [['version', '--help']], [['--help', 'version']]])(
    'shows command help for %j',
    async (argv) => {
      const r = await cli(argv);
      expect(r.code).toBe(ExitCode.ok);
      expect(r.stdout).toMatch(/^Usage: helpwright version\n\nPrint the helpwright version\.\n/);
    },
  );

  it('lists every command in --json mode', async () => {
    const data = envelope((await cli(['--json', 'help'])).stdout).data as {
      commands: { name: string; summary: string; usage: string }[];
    };
    expect(data.commands.map((c) => c.name)).toEqual([
      'help',
      'version',
      'init',
      'prepare',
      'scan',
      'status',
      'show',
      'validate',
      'diff',
      'approve',
      'export',
      'skill',
      'uninstall',
    ]);
    for (const c of data.commands) expect(c.usage).toMatch(/^helpwright /);
  });

  it('fails for an unknown command name', async () => {
    const r = await cli(['help', 'nope']);
    expect(r.code).toBe(ExitCode.error);
    expect(r.stderr).toContain('Unknown command "nope".');
  });

  it('rejects more than one command name', async () => {
    expect((await cli(['help', 'a', 'b'])).stderr).toContain('at most one command');
  });
});

describe('errors', () => {
  it('reports an unknown command with a fix', async () => {
    const r = await cli(['nope']);
    expect(r).toEqual({
      code: ExitCode.error,
      stdout: '',
      stderr: 'error: Unknown command "nope".\n  fix: Run: helpwright --help\n',
    });
  });

  it('reports an unknown command as an envelope with --json', async () => {
    const r = await cli(['--json', 'nope']);
    expect(r.stderr).toBe('');
    expect(envelope(r.stdout)).toEqual({
      ok: false,
      command: 'nope',
      data: null,
      errors: [
        {
          code: 'unknown_command',
          message: 'Unknown command "nope".',
          fix: 'Run: helpwright --help',
        },
      ],
      warnings: [],
    });
  });

  it('keeps non-English input intact', async () => {
    const env = envelope((await cli(['--json', '设置'])).stdout);
    expect(env.errors[0]?.message).toBe('Unknown command "设置".');
  });

  it('honours --json even when parsing fails', async () => {
    const r = await cli(['--json', '--bogus']);
    expect(r.code).toBe(ExitCode.error);
    expect(envelope(r.stdout).errors).toEqual([
      { code: 'usage', message: "Unknown option '--bogus'.", fix: 'Run: helpwright --help' },
    ]);
  });

  it('rejects a value on a boolean flag', async () => {
    const r = await cli(['--json=yes']);
    expect(r.code).toBe(ExitCode.error);
    expect(r.stderr).toMatch(/^error: Option '--json' does not take an argument\.\n {2}fix: /);
  });

  it("uses the HelpwrightError's own exit code", async () => {
    const preflight: Command = {
      name: 'scan',
      summary: 'test',
      usage: 'helpwright scan',
      run() {
        throw new HelpwrightError(
          'deps_missing',
          'Dependencies missing.',
          'Run: flutter pub get',
          4,
        );
      },
    };
    const r = await cli(['--json', 'scan'], {}, [preflight]);
    expect(r.code).toBe(ExitCode.preflightFailed);
    expect(envelope(r.stdout).errors[0]?.fix).toBe('Run: flutter pub get');
  });

  it('reports every problem of an error that carries several', async () => {
    const several: Command = {
      name: 'scan',
      summary: 'test',
      usage: 'helpwright scan',
      run() {
        throw HelpwrightError.of(
          [
            { code: 'a', message: 'First.', fix: 'Fix a.' },
            { code: 'b', message: 'Second.', fix: 'Fix b.' },
          ],
          ExitCode.preflightFailed,
        );
      },
    };
    const human = await cli(['scan'], {}, [several]);
    expect(human.code).toBe(ExitCode.preflightFailed);
    expect(human.stderr).toBe('error: First.\n  fix: Fix a.\nerror: Second.\n  fix: Fix b.\n');
    const json = await cli(['--json', 'scan'], {}, [several]);
    expect(envelope(json.stdout).errors.map((e) => e.code)).toEqual(['a', 'b']);
  });

  it('turns an unexpected exception into an internal error with a fix', async () => {
    const crash: Command = {
      name: 'crash',
      summary: 'test',
      usage: 'helpwright crash',
      run() {
        throw new TypeError('boom');
      },
    };
    const quiet = await cli(['crash'], {}, [crash]);
    expect(quiet.code).toBe(ExitCode.error);
    expect(quiet.stderr).toBe(
      'error: Internal error: boom\n  fix: Re-run with --verbose to see details, and report it as a helpwright bug.\n',
    );
    const verbose = await cli(['crash', '--verbose'], {}, [crash]);
    expect(verbose.stderr).toContain('TypeError: boom\n    at ');
  });

  it('prints warnings on stderr in human mode and in the envelope with --json', async () => {
    const warn: Command = {
      name: 'warn',
      summary: 'test',
      usage: 'helpwright warn',
      run: () => ({ data: 1, text: 'done', warnings: [{ code: 'w', message: 'careful' }] }),
    };
    expect(await cli(['warn'], {}, [warn])).toEqual({
      code: 0,
      stdout: 'done\n',
      stderr: 'warning: careful\n',
    });
    const env = envelope((await cli(['warn', '--json'], {}, [warn])).stdout);
    expect(env.warnings).toEqual([{ code: 'w', message: 'careful' }]);
  });
});

describe('logging', () => {
  it('is silent by default', async () => {
    expect((await cli(['version'])).stderr).toBe('');
  });

  it.each([
    [['--verbose', 'version'], {}],
    [['version'], { HELPWRIGHT_DEBUG: '1' }],
  ])('writes debug logs to stderr for %j %j', async (argv, env) => {
    const r = await cli(argv, env);
    expect(r.stdout).toBe(`helpwright ${VERSION}\n`);
    expect(r.stderr).toMatch(/^\[helpwright \+\d+ms\] run version \[\]\n$/);
  });

  it('keeps stdout to the envelope only with --json --verbose', async () => {
    const r = await cli(['--json', '--verbose', 'version']);
    expect(envelope(r.stdout).ok).toBe(true);
    expect(r.stderr).toContain('[helpwright');
  });

  it('ignores HELPWRIGHT_DEBUG values other than 1', async () => {
    expect((await cli(['version'], { HELPWRIGHT_DEBUG: '0' })).stderr).toBe('');
  });
});

describe('a result with problems', () => {
  const problem = { code: 'x', message: 'a.md: wrong', fix: 'Fix it.' };
  const checks: Command = {
    name: 'checks',
    summary: 'Checks',
    usage: 'helpwright checks',
    run: () => ({
      data: { checked: 1 },
      text: '1 checked',
      errors: [problem],
      exitCode: ExitCode.validationFailed,
    }),
  };

  it('keeps its data next to the errors', async () => {
    const r = await cli(['checks', '--json'], {}, [checks]);
    expect(r.code).toBe(ExitCode.validationFailed);
    expect(envelope(r.stdout)).toEqual({
      ok: false,
      command: 'checks',
      data: { checked: 1 },
      errors: [problem],
      warnings: [],
    });
  });

  it('prints the result on stdout and the errors on stderr', async () => {
    expect(await cli(['checks'], {}, [checks])).toEqual({
      code: ExitCode.validationFailed,
      stdout: '1 checked\n',
      stderr: 'error: a.md: wrong\n  fix: Fix it.\n',
    });
  });
});
