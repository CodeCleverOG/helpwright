/**
 * `.helpwright/helpwright.yaml`, the project configuration: read by every command that scans,
 * written once by `helpwright init`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HelpwrightConfig, TOOL_NAME } from '@helpwright/core';
import { parse as parseYaml } from 'yaml';
import { HelpwrightError } from './output.ts';

export const HELPWRIGHT_DIR = `.${TOOL_NAME}`;
export const CONFIG_FILE = `${HELPWRIGHT_DIR}/helpwright.yaml`;
/** Where the committed artifacts live ("Storage in the repo"). */
export const ARTIFACTS_DIR = `${HELPWRIGHT_DIR}/artifacts`;
/** The artifacts' folder in early versions; a scan removes it. */
export const OLD_ARTIFACTS_DIR = `${HELPWRIGHT_DIR}/model`;

/** The parsed config, or null when the project has none (defaults then apply). */
export function readConfig(projectDir: string): HelpwrightConfig | null {
  const file = join(projectDir, CONFIG_FILE);
  if (!existsSync(file)) return null;
  let raw: unknown;
  try {
    raw = parseYaml(readFileSync(file, 'utf8'));
  } catch (err) {
    const reason = err instanceof Error ? err.message.split('\n')[0] : String(err);
    throw new HelpwrightError(
      'invalid_config',
      `${CONFIG_FILE} is not valid YAML: ${reason}`,
      `Fix the YAML in ${CONFIG_FILE}.`,
    );
  }
  // An empty file is an empty config.
  const result = HelpwrightConfig.safeParse(raw ?? {});
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.length ? issue.path.join('.') : 'top level';
    throw new HelpwrightError(
      'invalid_config',
      `${CONFIG_FILE} is invalid at ${where}: ${issue?.message ?? 'unknown problem'}.`,
      `Fix ${CONFIG_FILE} (its schema is schemas/v1/helpwright-yaml.json).`,
    );
  }
  return result.data;
}

/** The helpwright.yaml `helpwright init` writes: commented, so the developer can see what to fill in. */
export function initialConfig(appRoots: readonly string[]): string {
  const apps =
    appRoots.length === 1 && appRoots[0] === '.'
      ? ''
      : `\n# The apps to scan (found by ${TOOL_NAME} init). Remove the ones you don't want documented.\napps:\n${appRoots.map((r) => `  - root: ${JSON.stringify(r)}`).join('\n')}\n`;
  return `# ${TOOL_NAME} configuration. Commit this file.
extends: flutter

# Language of the UI text written directly in code (apps without localization files).
default_locale: en
${apps}
exclude:
  # Globs relative to the app root: never analyzed (e.g. "lib/generated/**").
  paths: []
  # Screens never documented: file globs or class names (e.g. "lib/debug/**", "DevMenuScreen").
  screens: []
`;
}
