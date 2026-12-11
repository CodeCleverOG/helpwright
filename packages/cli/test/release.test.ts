/**
 * The release: the workflow that builds the downloads and the scripts that install them must name
 * the same platforms and archives, and `install.sh` must install only what its checksum vouches for.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { HOSTS } from '../src/skill-command.ts';
import { tempDir } from './fake-project.ts';

const root = join(import.meta.dirname, '../../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const workflow = read('.github/workflows/release.yml');
const installSh = read('install.sh');
// .gitattributes checks .ps1 files out with CRLF, so a fresh clone has them; match on LF.
const installPs1 = read('install.ps1').replaceAll('\r\n', '\n');

const UNIX = ['macos-arm64', 'macos-x64', 'linux-x64', 'linux-arm64'];
const WINDOWS = ['windows-x64'];

describe('the release workflow', () => {
  it('runs only on a version tag', () => {
    expect(workflow).toMatch(/^on:\n {2}push:\n {4}tags: \['v\*'\]\n\n/m);
    expect(workflow).not.toMatch(/pull_request|branches:|schedule:|workflow_dispatch/);
  });

  it('builds every platform the install scripts download, under the names they fetch', () => {
    const targets = [...workflow.matchAll(/target: ([a-z0-9-]+) \}/g)].map((m) => m[1]);
    expect(targets.sort()).toEqual([...UNIX, ...WINDOWS].sort());
    expect(workflow).toContain('name="helpwright-${{ matrix.target }}"');
    expect(workflow).toContain('tar --no-xattrs -czf "$name.tar.gz"');
    expect(workflow).toContain('tar --no-xattrs --no-mac-metadata -czf "$name.tar.gz"');
    expect(workflow).toContain('7z a -tzip "../$name.zip"');
    expect(workflow).toContain('sha256sum helpwright-* > SHA256SUMS');
    expect(installSh).toContain('archive="helpwright-$target.tar.gz"');
    expect(installSh).toContain(`  ${UNIX.join(' | ')}) ;;`);
    expect(installPs1).toContain('$archive = "helpwright-$target.zip"');
    expect(installPs1).toContain("if ($target -ne 'windows-x64')");
    for (const script of [installSh, installPs1]) {
      expect(script).toContain('/releases/latest/download');
      expect(script).toContain('/releases/download/v');
      expect(script).toContain('SHA256SUMS');
    }
  });

  it('a re-run uploads into the release it already made', () => {
    expect(workflow).toContain('gh release upload "$GITHUB_REF_NAME" release/* --clobber');
    expect(workflow).toContain('gh release create "$GITHUB_REF_NAME" release/*');
  });

  it('builds with the pinned Node and the Dart SDK of the pinned Flutter', () => {
    expect(workflow).toContain('node-version-file: .node-version');
    expect(workflow).toContain("sdk: '3.11.5'");
    expect(workflow).toContain('pnpm install --frozen-lockfile');
  });
});

interface Step {
  name?: string;
  uses?: string;
  run?: string;
  if?: string;
  with?: Record<string, unknown>;
}
interface Job {
  permissions?: Record<string, string>;
  needs?: string | string[];
  steps: Step[];
}
const release = parse(workflow) as {
  permissions: Record<string, string>;
  jobs: { build: Job; attest: Job; release: Job };
};
const buildSteps = release.jobs.build.steps;
const attestSteps = release.jobs.attest.steps;
const step = (steps: Step[], name: string) => steps.find((s) => s.name === name);
const usesStep = (steps: Step[], action: string) => steps.filter((s) => s.uses?.startsWith(action));

describe('the release workflow’s attestations', () => {
  it('gives only the attest job the token it signs with, next to read access to contents', () => {
    expect(release.permissions).toEqual({ contents: 'read' });
    expect(release.jobs.build.permissions).toEqual({ contents: 'read' });
    expect(release.jobs.attest.permissions).toEqual({
      contents: 'read',
      'id-token': 'write',
      attestations: 'write',
    });
    expect(release.jobs.release.permissions).toEqual({ contents: 'write' });
    // Nowhere else in the file: a comment or a second job would widen who can sign.
    expect(workflow.match(/id-token/g)).toHaveLength(1);
    expect(workflow.match(/attestations:/g)).toHaveLength(1);
  });

  it('signs in a job that runs no code from the repository: no checkout, no run steps', () => {
    expect(release.jobs.attest.needs).toBe('build');
    expect(usesStep(attestSteps, 'actions/checkout@')).toHaveLength(0);
    expect(attestSteps.filter((s) => s.run !== undefined)).toEqual([]);
    expect(attestSteps.map((s) => s.uses?.replace(/@.*$/, ''))).toEqual([
      'actions/download-artifact',
      'actions/attest',
    ]);
    expect(usesStep(buildSteps, 'actions/attest')).toHaveLength(0);
  });

  it('attests every archive the build uploaded, unguarded, before the release is published', () => {
    const [download, attest] = attestSteps;
    expect(download?.with).toEqual({ path: 'release', 'merge-multiple': true });
    expect(attest?.if).toBeUndefined();
    expect(attest?.with).toEqual({ 'subject-path': 'release/helpwright-*' });
    // The build uploads exactly the archives Pack wrote.
    const upload = usesStep(buildSteps, 'actions/upload-artifact@')[0];
    expect(upload?.with?.path).toBe('helpwright-${{ matrix.target }}.*');
    const order = (s?: Step) => (s ? buildSteps.indexOf(s) : -1);
    expect(order(upload)).toBeGreaterThan(order(step(buildSteps, 'Pack')));
    // The release waits for the attestations, so it is never published without them.
    expect(release.jobs.release.needs).toEqual(['build', 'attest']);
  });

  it('checks out without leaving the token in .git/config', () => {
    const checkouts = Object.values(release.jobs).flatMap((job) =>
      usesStep(job.steps, 'actions/checkout@'),
    );
    expect(checkouts.length).toBeGreaterThan(0);
    for (const checkout of checkouts) expect(checkout.with?.['persist-credentials']).toBe(false);
  });
});

describe('the notices in every archive', () => {
  it('runs pnpm notices after the build and before Pack', () => {
    const runs = buildSteps.map((s) => s.run);
    const build = runs.indexOf('pnpm build');
    const notices = runs.indexOf('pnpm notices');
    const pack = buildSteps.findIndex((s) => s.name === 'Pack');
    expect(build).toBeGreaterThanOrEqual(0);
    expect(notices).toBeGreaterThan(build);
    expect(pack).toBeGreaterThan(notices);
  });

  /** Runs Pack in a folder shaped like the build's, with or without `dist/THIRD-PARTY-NOTICES`. */
  function pack(withNotices: boolean) {
    const work = tempDir();
    mkdirSync(join(work, 'dist'));
    writeFileSync(join(work, 'LICENSE'), 'license\n');
    writeFileSync(join(work, 'NOTICE'), 'notice\n');
    if (withNotices) writeFileSync(join(work, 'dist', 'THIRD-PARTY-NOTICES'), 'third party\n');
    for (const program of ['helpwright', 'helpwright_dart_helper']) {
      writeFileSync(join(work, 'dist', program), `#!/bin/sh\necho "${program} 9.9.9"\n`);
      chmodSync(join(work, 'dist', program), 0o755);
    }
    // The step names the archive folder with the matrix target: test it as the Linux x64 build.
    const script = (step(buildSteps, 'Pack')?.run ?? '').replaceAll(
      '${{ matrix.target }}',
      'linux-x64',
    );
    const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], {
      cwd: work,
      encoding: 'utf8',
      env: { PATH: process.env.PATH ?? '', RUNNER_OS: 'Linux', VERSION: '9.9.9' },
    });
    return { work, code: r.status, err: r.stderr };
  }

  it('puts LICENSE, NOTICE and THIRD-PARTY-NOTICES next to the two programs', () => {
    const { work, code, err } = pack(true);
    expect([code, err]).toEqual([0, '']);
    const listing = execFileSync('tar', ['-tzf', join(work, 'helpwright-linux-x64.tar.gz')], {
      encoding: 'utf8',
    })
      .split('\n')
      .filter(Boolean)
      .map((entry) => entry.replace(/^\.\//, ''))
      .sort();
    expect(listing).toEqual(
      [
        'helpwright-linux-x64/',
        'helpwright-linux-x64/LICENSE',
        'helpwright-linux-x64/NOTICE',
        'helpwright-linux-x64/THIRD-PARTY-NOTICES',
        'helpwright-linux-x64/helpwright',
        'helpwright-linux-x64/helpwright_dart_helper',
      ].sort(),
    );
  });

  it('stops, and writes no archive, when THIRD-PARTY-NOTICES is missing', () => {
    const { work, code } = pack(false);
    expect(code).not.toBe(0);
    expect(existsSync(join(work, 'helpwright-linux-x64.tar.gz'))).toBe(false);
  });
});

/** Runs a step's script the way GitHub does (bash with `-e` and `pipefail`), in `cwd`. */
function runStep(steps: Step[], name: string, cwd: string, env: Record<string, string>) {
  const script = step(steps, name)?.run;
  expect(script, name).toBeDefined();
  return spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script as string], {
    cwd,
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', ...env },
  });
}

describe('the publish step', () => {
  let work: string;
  let bin: string;
  let log: string;

  beforeEach(() => {
    work = tempDir();
    bin = tempDir();
    log = join(tempDir(), 'gh-calls');
    mkdirSync(join(work, 'release'));
    writeFileSync(join(work, 'release', 'helpwright-linux-x64.tar.gz'), 'archive');
    writeFileSync(join(work, 'notes.md'), 'notes\n');
    // A `gh` that logs each call on one line; `release view` answers with the exit code asked for.
    writeFileSync(
      join(bin, 'gh'),
      '#!/bin/sh\nprintf \'%s\\n\' "$*" >> "$HW_LOG"\n' +
        'if [ "$1 $2" = "release view" ]; then exit "$HW_VIEW_EXIT"; fi\n',
    );
    chmodSync(join(bin, 'gh'), 0o755);
  });

  /** Runs "Create the release" for `tag`; `viewExit` is what `gh release view` answers. */
  function publish(tag: string, viewExit: string) {
    const r = runStep(release.jobs.release.steps, 'Create the release', work, {
      PATH: `${bin}:${process.env.PATH ?? ''}`,
      GH_TOKEN: 'x',
      GITHUB_REF_NAME: tag,
      HW_LOG: log,
      HW_VIEW_EXIT: viewExit,
    });
    const calls = existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : [];
    return { code: r.status, err: r.stderr, calls };
  }

  it('publishes a version with a hyphen as a pre-release, which the install scripts skip', () => {
    const r = publish('v0.2.0-beta.1', '1');
    expect([r.code, r.err]).toEqual([0, '']);
    expect(r.calls).toEqual([
      'release view v0.2.0-beta.1',
      'release create v0.2.0-beta.1 release/helpwright-linux-x64.tar.gz --prerelease=true --title helpwright 0.2.0-beta.1 --notes-file notes.md',
    ]);
  });

  it('publishes any other version as a normal release', () => {
    const r = publish('v0.2.0', '1');
    expect([r.code, r.err]).toEqual([0, '']);
    expect(r.calls).toEqual([
      'release view v0.2.0',
      'release create v0.2.0 release/helpwright-linux-x64.tar.gz --prerelease=false --title helpwright 0.2.0 --notes-file notes.md',
    ]);
  });

  it('uploads into a release that exists, and creates none', () => {
    const r = publish('v0.2.0-beta.1', '0');
    expect([r.code, r.err]).toEqual([0, '']);
    expect(r.calls).toEqual([
      'release view v0.2.0-beta.1',
      'release upload v0.2.0-beta.1 release/helpwright-linux-x64.tar.gz --clobber',
    ]);
  });
});

describe('the version check', () => {
  /** Runs the check in a folder holding the CLI's package.json at `version` and a CHANGELOG.md. */
  function check(version: string, tag: string, heading: string) {
    const work = tempDir();
    mkdirSync(join(work, 'packages/cli'), { recursive: true });
    writeFileSync(join(work, 'packages/cli/package.json'), JSON.stringify({ version }));
    writeFileSync(
      join(work, 'CHANGELOG.md'),
      `# Changelog\n\n## Unreleased\n\n${heading}\n\n- A change.\n`,
    );
    const env = join(tempDir(), 'env');
    const r = runStep(
      buildSteps,
      'The tag is the version, and CHANGELOG.md has its dated section',
      work,
      {
        GITHUB_REF_NAME: tag,
        GITHUB_ENV: env,
      },
    );
    return { code: r.status, env: existsSync(env) ? readFileSync(env, 'utf8') : '' };
  }

  it('accepts a pre-release version with its own dated section', () => {
    expect(check('0.2.0-beta.1', 'v0.2.0-beta.1', '## 0.2.0-beta.1 — 2027-01-05')).toEqual({
      code: 0,
      env: 'VERSION=0.2.0-beta.1\n',
    });
  });

  it('refuses a pre-release version that has only the final version’s section', () => {
    expect(check('0.2.0-beta.1', 'v0.2.0-beta.1', '## 0.2.0 — 2027-01-05').code).not.toBe(0);
  });

  it('refuses a tag that is not the version', () => {
    expect(check('0.2.0-beta.1', 'v0.2.0-beta.2', '## 0.2.0-beta.1 — 2027-01-05').code).not.toBe(0);
  });

  it('refuses a section that is still unreleased', () => {
    expect(check('0.2.0-beta.1', 'v0.2.0-beta.1', '## 0.2.0-beta.1 — unreleased').code).not.toBe(0);
  });
});

describe('the changelog', () => {
  it('the website shows CHANGELOG.md as it is (after a change: pnpm sync in website/)', () => {
    // As website/scripts/sync-from-helpwright.mjs writes it: the title dropped, after its comment.
    const changelog = read('CHANGELOG.md')
      .replace(/^# Changelog\s*\n/, '')
      .trim();
    const page = read('website/src/content/docs/docs/changelog.md');
    const shown = page.slice(page.indexOf('-->') + 3).trim();
    expect(shown, 'run pnpm sync in website/').toBe(changelog);
  });
});

describe('the install scripts’ skill options', () => {
  it('accept exactly the agents helpwright skill install knows', () => {
    const agents = Object.keys(HOSTS);
    expect(installSh).toContain(`      ${agents.join(' | ')}) ;;`);
    expect(installPs1).toContain(`-notin ${agents.map((a) => `'${a}'`).join(', ')}`);
  });

  it('install.ps1 takes them as parameters, then from the environment, and hands them on', () => {
    expect(installPs1).toMatch(
      /^param\(\n {2}\[string\[\]\]\$Skill = @\(\),\n {2}\[switch\]\$Global,/m,
    );
    for (const name of ['HELPWRIGHT_SKILL', 'HELPWRIGHT_SKILL_GLOBAL', 'HELPWRIGHT_PROJECT'])
      expect(installPs1).toContain(`$env:${name}`);
    expect(installPs1).toContain("$skillArgs = @('skill', 'install', ($agents -join ','))");
  });
});

describe('install.sh', () => {
  let release: string;
  let dir: string;
  let home: string;
  let log: string;

  /** A release folder with one fake build of `target`, and its SHA256SUMS. */
  function fakeRelease(target: string, version = '9.9.9') {
    const build = join(release, 'build', `helpwright-${target}`);
    mkdirSync(build, { recursive: true });
    // The fake helpwright prints its version, and records any other call's arguments, one per line.
    writeFileSync(
      join(build, 'helpwright'),
      `#!/bin/sh\nif [ $# -eq 0 ] || [ "$1" = --version ]; then echo "helpwright ${version}"; exit 0; fi\n` +
        `printf '%s\\n' "$@" >> "$HELPWRIGHT_TEST_LOG"\nexit "\${HELPWRIGHT_TEST_EXIT:-0}"\n`,
    );
    writeFileSync(
      join(build, 'helpwright_dart_helper'),
      `#!/bin/sh\necho "helpwright_dart_helper ${version}"\n`,
    );
    for (const file of ['helpwright', 'helpwright_dart_helper'])
      chmodSync(join(build, file), 0o755);
    // As in a real archive: the license files travel with the programs, and are not installed.
    for (const file of ['LICENSE', 'NOTICE', 'THIRD-PARTY-NOTICES'])
      writeFileSync(join(build, file), `${file}\n`);
    const archive = `helpwright-${target}.tar.gz`;
    execFileSync('tar', [
      '-czf',
      join(release, archive),
      '-C',
      join(release, 'build'),
      `helpwright-${target}`,
    ]);
    const sum = createHash('sha256')
      .update(readFileSync(join(release, archive)))
      .digest('hex');
    writeFileSync(join(release, 'SHA256SUMS'), `${sum}  ${archive}\n`);
  }

  function install(env: Record<string, string> = {}, args: string[] = []) {
    const r = spawnSync('sh', [join(root, 'install.sh'), ...args], {
      encoding: 'utf8',
      env: {
        PATH: process.env.PATH ?? '',
        HOME: home,
        HELPWRIGHT_DOWNLOAD_BASE: pathToFileURL(release).href,
        HELPWRIGHT_INSTALL_DIR: dir,
        HELPWRIGHT_TARGET: 'linux-x64',
        HELPWRIGHT_TEST_LOG: log,
        ...env,
      },
    });
    return { code: r.status, out: r.stdout, err: r.stderr };
  }

  beforeEach(() => {
    release = tempDir();
    dir = join(tempDir(), 'bin');
    home = tempDir();
    log = join(tempDir(), 'helpwright-calls');
  });

  /** The arguments of each `helpwright` call other than --version, one array per call. */
  const calls = () =>
    existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : [];

  /** An app folder (with pubspec.yaml) under `parent`. */
  function app(parent: string, name: string) {
    const path = join(parent, name);
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, 'pubspec.yaml'), `name: ${name}\n`);
    return path;
  }

  it('installs both files, says where, and how to put them on PATH', () => {
    fakeRelease('linux-x64');
    const r = install();
    expect([r.code, r.err]).toEqual([0, '']);
    expect(execFileSync(join(dir, 'helpwright'), { encoding: 'utf8' })).toBe('helpwright 9.9.9\n');
    expect(execFileSync(join(dir, 'helpwright_dart_helper'), { encoding: 'utf8' })).toBe(
      'helpwright_dart_helper 9.9.9\n',
    );
    expect(r.out).toContain(`Installed helpwright 9.9.9 in ${dir}`);
    expect(r.out).toContain(`${dir} is not on your PATH`);
    expect(r.out).toContain('helpwright skill install claude');
    // The archive also holds the license files; the installer copies only the two programs.
    expect(readdirSync(dir).sort()).toEqual(['helpwright', 'helpwright_dart_helper']);
  });

  it('a second run updates; a folder already on PATH needs no hint', () => {
    fakeRelease('linux-x64');
    install();
    fakeRelease('linux-x64', '9.9.10');
    const r = install({ PATH: `${dir}:${process.env.PATH ?? ''}` });
    expect(r.code).toBe(0);
    expect(r.out).toContain('Installed helpwright 9.9.10');
    expect(r.out).not.toContain('is not on your PATH');
  });

  it('a wrong checksum stops it, with nothing installed', () => {
    fakeRelease('linux-x64');
    writeFileSync(join(release, 'SHA256SUMS'), `${'0'.repeat(64)}  helpwright-linux-x64.tar.gz\n`);
    const r = install();
    expect(r.code).toBe(1);
    expect(r.err).toBe(
      'helpwright install: helpwright-linux-x64.tar.gz does not match its checksum in SHA256SUMS. Nothing was installed.\n',
    );
    expect(existsSync(dir)).toBe(false);
  });

  it('refuses a platform with no build and a missing archive', () => {
    expect(install({ HELPWRIGHT_TARGET: 'freebsd-x64' }).err).toContain(
      'there is no Helpwright build for freebsd-x64',
    );
    expect(install().err).toContain('could not download');
    expect(existsSync(dir)).toBe(false);
  });

  it('downloads from the repository the README names, in both scripts', () => {
    const repo = 'CodeCleverOG/helpwright';
    expect(installSh).toContain(`REPO="${repo}"`);
    expect(installPs1).toContain(`$Repo = '${repo}'`);
    expect(read('README.md')).toContain(
      `https://raw.githubusercontent.com/${repo}/main/install.sh`,
    );
  });

  it('finds this machine’s platform by itself', () => {
    const os = process.platform === 'darwin' ? 'macos' : 'linux';
    const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
    fakeRelease(`${os}-${arch}`);
    const r = install({ HELPWRIGHT_TARGET: '' });
    expect([r.code, r.err]).toEqual([0, '']);
    expect(r.out).toContain(`Downloading helpwright-${os}-${arch}.tar.gz`);
  });
  it('--uninstall removes the two files and nothing else, and says so', () => {
    fakeRelease('linux-x64');
    install();
    writeFileSync(join(dir, 'other-tool'), 'keep');
    const r = install({ HELPWRIGHT_DOWNLOAD_BASE: '' }, ['--uninstall']);
    expect([r.code, r.err]).toEqual([0, '']);
    expect(r.out).toContain(`Removed helpwright and helpwright_dart_helper from ${dir}.`);
    expect(existsSync(join(dir, 'helpwright'))).toBe(false);
    expect(existsSync(join(dir, 'helpwright_dart_helper'))).toBe(false);
    expect(readFileSync(join(dir, 'other-tool'), 'utf8')).toBe('keep');
  });

  it('--uninstall with nothing installed says so; an unknown option stops', () => {
    const r = install({}, ['--uninstall']);
    expect([r.code, r.err]).toEqual([0, '']);
    expect(r.out).toBe(`Helpwright is not installed in ${dir}: nothing to remove.\n`);
    const bad = install({}, ['--remove']);
    expect([bad.code, bad.err]).toEqual([
      1,
      'helpwright install: unknown option --remove (see --help).\n',
    ]);
    expect(install({}, ['--uninstall', '--skill', 'claude', '--global']).err).toBe(
      'helpwright install: --uninstall takes no other options.\n',
    );
    expect(existsSync(dir)).toBe(false);
  });

  it('--help says the options and installs nothing', () => {
    const r = install({}, ['--help']);
    expect([r.code, r.err]).toEqual([0, '']);
    expect(r.out).toContain('--skill <agents>');
    expect(existsSync(dir)).toBe(false);
  });

  it('--skill with --global and --project: the installed helpwright installs the skill there', () => {
    fakeRelease('linux-x64');
    const spaced = app(home, 'my app');
    const other = app(home, 'other');
    const r = install({}, [
      '--skill',
      'claude,codex',
      '--global',
      '--project',
      spaced,
      '--project=~/other',
    ]);
    expect([r.code, r.err]).toEqual([0, '']);
    expect(calls()).toEqual([
      'skill',
      'install',
      'claude,codex',
      '--global',
      '--project',
      spaced,
      '--project',
      other,
    ]);
    expect(r.out).toContain('run this again with the same options');
    expect(r.out).not.toContain("in your app's root");
  });

  it('the same from HELPWRIGHT_SKILL, HELPWRIGHT_SKILL_GLOBAL and HELPWRIGHT_PROJECT', () => {
    fakeRelease('linux-x64');
    const project = app(home, 'my_app');
    const r = install({
      HELPWRIGHT_SKILL: 'cursor',
      HELPWRIGHT_SKILL_GLOBAL: '1',
      HELPWRIGHT_PROJECT: project,
    });
    expect([r.code, r.err]).toEqual([0, '']);
    expect(calls()).toEqual(['skill', 'install', 'cursor', '--global', '--project', project]);
  });

  it('wrong skill options stop it before anything is downloaded', () => {
    const noApp = tempDir();
    for (const [args, err] of [
      [
        ['--skill', 'vscode', '--global'],
        'there is no agent "vscode" for --skill (claude, cursor, codex).',
      ],
      [['--skill', ',', '--global'], '--skill needs an agent (claude, cursor, codex).'],
      [
        ['--skill', 'claude'],
        '--skill needs where: --global (every project) and/or --project <path> (an app).',
      ],
      [
        ['--global'],
        '--global and --project say where the skill goes: add --skill <agents> (claude, cursor, codex).',
      ],
      [
        ['--skill', 'claude', '--project', join(noApp, 'gone')],
        `there is no folder ${join(noApp, 'gone')} (--project).`,
      ],
      [
        ['--skill', 'claude', '--project', noApp],
        `there is no pubspec.yaml in ${noApp}: --project takes the app's root.`,
      ],
      [['--skill'], '--skill needs a value.'],
    ] as const) {
      // No release at all: a download would fail with another message.
      const r = install({}, [...args]);
      expect([args, r.code, r.err]).toEqual([args, 1, `helpwright install: ${err}\n`]);
    }
    expect(existsSync(dir)).toBe(false);
  });

  it('a skill that fails to install leaves Helpwright installed and says how to retry', () => {
    fakeRelease('linux-x64');
    const project = app(home, 'my_app');
    const r = install({ HELPWRIGHT_TEST_EXIT: '1' }, ['--skill', 'claude', '--project', project]);
    expect(r.code).toBe(1);
    expect(r.err).toBe(
      `helpwright install: Helpwright is installed, but the skill is not. Run this again, or: helpwright skill install claude --project ${project}\n`,
    );
    expect(execFileSync(join(dir, 'helpwright'), { encoding: 'utf8' })).toBe('helpwright 9.9.9\n');
  });
});
