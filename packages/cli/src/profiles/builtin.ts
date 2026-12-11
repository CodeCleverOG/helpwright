/**
 * The profile modules shipped with Helpwright: `profiles/<framework>/<module>.yaml` in
 * the repo. The standalone binary carries them as one SEA asset (`profiles.json`, written by
 * `scripts/build.ts`), so they are versioned with the binary and never read from the project.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { getAsset, isSea } from 'node:sea';

/** Name of the SEA asset holding every built-in module. */
export const PROFILES_ASSET = 'profiles.json';

/** `profiles/` in the repo; undefined in the bundled binary (CommonJS), which uses the asset. */
const REPO_PROFILES =
  (import.meta.dirname as string | undefined) &&
  join(import.meta.dirname, '..', '..', '..', '..', 'profiles');

/** Module sources by path: `flutter/core.yaml` → its YAML text. Sorted by path. */
export type ProfileSources = Record<string, string>;

/** Reads every `<framework>/<module>.yaml` under `dir`. */
export function readProfileDir(dir: string): ProfileSources {
  const out: ProfileSources = {};
  const frameworks = readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory());
  for (const framework of frameworks.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const files = readdirSync(join(dir, framework.name)).filter((f) => f.endsWith('.yaml'));
    for (const file of files.sort()) {
      out[`${framework.name}/${file}`] = readFileSync(join(dir, framework.name, file), 'utf8');
    }
  }
  return out;
}

/** The built-in modules: from the binary's asset, or from the repo when run from source. */
export function builtinProfiles(): ProfileSources {
  if (isSea()) return JSON.parse(getAsset(PROFILES_ASSET, 'utf8')) as ProfileSources;
  if (!REPO_PROFILES) throw new Error('profiles folder not found');
  return readProfileDir(REPO_PROFILES);
}
