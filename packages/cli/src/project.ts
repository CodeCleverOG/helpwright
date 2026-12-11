/** The apps a command works on: the ones listed in helpwright.yaml, or else the detected ones. */
import { resolve } from 'node:path';
import type { HelpwrightConfig } from '@helpwright/core';
import { CONFIG_FILE } from './config.ts';
import { detectApps, loadApp, type Detected } from './dart/detect.ts';
import { HelpwrightError } from './output.ts';

export function projectApps(projectDir: string, config: HelpwrightConfig | null): Detected {
  if (!config?.apps) return detectApps(projectDir);
  const apps = config.apps.map(({ root }) => {
    const app = loadApp(projectDir, resolve(projectDir, root));
    if (app === null) {
      throw new HelpwrightError(
        'not_an_app',
        `${CONFIG_FILE} lists the app "${root}", but there is no Flutter app there (a pubspec.yaml that depends on Flutter, and a lib/main.dart).`,
        `Fix "apps" in ${CONFIG_FILE}, or remove it to scan the apps that are found.`,
      );
    }
    return app;
  });
  return { apps, nested: [] };
}
