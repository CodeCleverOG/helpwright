/**
 * Builds the standalone `helpwright` binary: esbuild bundle → Node single executable (SEA).
 *
 * The binary always embeds the pinned official Node build (`pinned-node.ts`), downloaded once and
 * checked against nodejs.org's SHA-256 list. Distro builds (e.g. Homebrew) disable SEA,
 * and pinning keeps the binary's runtime independent of the developer's Node.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { TOOL_NAME } from '../packages/core/src/index.ts';
import { cliBundleOptions } from './bundle.ts';
import { buildHelper } from './build-helper.ts';
import { NODE_VERSION, pinnedNode } from './pinned-node.ts';
import { helperFile } from '../packages/cli/src/dart/helper.ts';
import { PROFILES_ASSET, readProfileDir } from '../packages/cli/src/profiles/builtin.ts';
import { SKILL_ASSET, readSkillDir } from '../packages/cli/src/skill-command.ts';
import cliPkg from '../packages/cli/package.json' with { type: 'json' };

const ROOT = join(import.meta.dirname, '..');
const OUT_DIR = join(ROOT, 'dist');
const WORK_DIR = join(OUT_DIR, 'build');

function log(message: string): void {
  process.stderr.write(`build: ${message}\n`);
}

async function main(): Promise<void> {
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(WORK_DIR, { recursive: true });

  const bundle = join(WORK_DIR, `${TOOL_NAME}.cjs`);
  await build(cliBundleOptions(bundle));

  // The built-in profile modules travel inside the binary as one asset.
  const profiles = join(WORK_DIR, PROFILES_ASSET);
  writeFileSync(profiles, JSON.stringify(readProfileDir(join(ROOT, 'profiles'))));
  // So does the skill, which `helpwright skill install` writes into apps.
  const skill = join(WORK_DIR, SKILL_ASSET);
  writeFileSync(skill, JSON.stringify(readSkillDir(join(ROOT, 'skills', 'helpwright'))));

  const binary = join(OUT_DIR, process.platform === 'win32' ? `${TOOL_NAME}.exe` : TOOL_NAME);
  const seaConfig = join(WORK_DIR, 'sea.json');
  writeFileSync(
    seaConfig,
    JSON.stringify({
      main: bundle,
      output: binary,
      disableExperimentalSEAWarning: true,
      useCodeCache: true,
      assets: { [PROFILES_ASSET]: profiles, [SKILL_ASSET]: skill },
    }),
  );
  execFileSync(await pinnedNode(), ['--build-sea', seaConfig], { stdio: 'ignore' });
  // Injecting the app invalidates Node's signature; Apple Silicon refuses to run unsigned code.
  if (process.platform === 'darwin') execFileSync('codesign', ['--sign', '-', '--force', binary]);

  smokeTest(binary);
  log(`ok: ${binary} (${Math.round(readFileSync(binary).length / 1e6)} MB, Node ${NODE_VERSION})`);

  // The analyzer helper ships next to the binary, where the CLI looks for it.
  const helper = join(OUT_DIR, helperFile());
  buildHelper(helper);
  const version = execFileSync(helper, ['--version'], { encoding: 'utf8' });
  if (!version.startsWith('helpwright_dart_helper ')) {
    throw new Error(`Unexpected helper --version output: ${JSON.stringify(version)}`);
  }
  log(`ok: ${helper} (${Math.round(readFileSync(helper).length / 1e6)} MB)`);
}

/** The built binary must answer like the source CLI does. */
function smokeTest(binary: string): void {
  const version = execFileSync(binary, ['--version'], { encoding: 'utf8' });
  if (version !== `${TOOL_NAME} ${cliPkg.version}\n`) {
    throw new Error(`Unexpected --version output: ${JSON.stringify(version)}`);
  }
  const help = JSON.parse(execFileSync(binary, ['--json', '--help'], { encoding: 'utf8' })) as {
    ok: boolean;
  };
  if (!help.ok) throw new Error('`--json --help` did not return ok: true');
  // The skill asset is in the binary, the same as in the repo.
  const home = mkdtempSync(join(tmpdir(), 'helpwright-build-'));
  try {
    execFileSync(binary, ['skill', 'install', 'claude', '--global'], {
      env: { ...process.env, HOME: home, USERPROFILE: home },
      stdio: 'ignore',
    });
    const installed = readSkillDir(join(home, '.claude', 'skills', 'helpwright'));
    if (
      JSON.stringify(installed) !== JSON.stringify(readSkillDir(join(ROOT, 'skills', 'helpwright')))
    )
      throw new Error('`helpwright skill install` wrote another skill than skills/helpwright/');
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

await main();
