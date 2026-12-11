/** `helpwright status` and `helpwright show`: read the written artifacts, never rescan. */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { TOOL_NAME, type Artifacts } from '@helpwright/core';
import type { Command, CommandContext } from './commands.ts';
import { ARTIFACTS_DIR } from './config.ts';
import { readArtifacts } from './artifacts/files.ts';
import {
  ArtifactsView,
  flowsText,
  nodeReport,
  nodeText,
  screenTree,
  screenTreeText,
  similarIds,
  statusReport,
  statusText,
} from './artifacts/inspect.ts';
import { screenBrief, screenIdOf } from './artifacts/brief.ts';
import { HelpwrightError, usageError } from './output.ts';

interface AppArtifacts {
  /** The artifacts folder, relative to the project. */
  dir: string;
  artifacts: Artifacts;
}

/**
 * The artifacts written by `helpwright scan`: `.helpwright/artifacts/` for one app, else each subfolder that has a
 * manifest. Missing or broken artifacts name the scan as the fix.
 */
export function findArtifacts(projectDir: string): AppArtifacts[] {
  const root = join(projectDir, ARTIFACTS_DIR);
  const dirs = existsSync(join(root, 'manifest.json'))
    ? [ARTIFACTS_DIR]
    : existsSync(root)
      ? readdirSync(root, { withFileTypes: true })
          .filter((e) => e.isDirectory() && existsSync(join(root, e.name, 'manifest.json')))
          .map((e) => `${ARTIFACTS_DIR}/${e.name}`)
          .sort()
      : [];
  if (!dirs.length) {
    throw new HelpwrightError(
      'no_artifacts',
      `No artifacts in ${ARTIFACTS_DIR}/.`,
      `Run: ${TOOL_NAME} scan`,
    );
  }
  return dirs.map((dir) => {
    try {
      return { dir, artifacts: readArtifacts(join(projectDir, dir)) };
    } catch (err) {
      const why = err instanceof Error ? err.message.split('\n')[0] : String(err);
      throw new HelpwrightError(
        'artifacts_unreadable',
        `The artifacts in ${dir}/ can't be read (${why}). It may be from another ${TOOL_NAME} version, or edited by hand.`,
        `Run: ${TOOL_NAME} scan`,
      );
    }
  });
}

/** The artifacts `--app` names, or the only ones. */
export function pickApp(
  found: AppArtifacts[],
  app: string | undefined,
  command: string,
): AppArtifacts {
  const names = found.map((m) => m.artifacts.manifest.app.name);
  if (app !== undefined) {
    const m = found.find((x) => x.artifacts.manifest.app.name === app);
    if (!m) {
      throw new HelpwrightError(
        'unknown_app',
        `No artifacts for an app named "${app}". Apps: ${names.join(', ')}.`,
        `Run: ${TOOL_NAME} ${command} --app ${names[0] ?? '<name>'}`,
      );
    }
    return m;
  }
  const [only, ...rest] = found;
  if (!only || rest.length) {
    throw new HelpwrightError(
      'app_required',
      `This project has ${found.length} apps (${names.join(', ')}); say which one.`,
      `Run: ${TOOL_NAME} ${command} --app ${names[0] ?? '<name>'}`,
    );
  }
  return only;
}

export const appOption = { app: { type: 'string' } } as const;

export function appArg(ctx: CommandContext): string | undefined {
  const app = ctx.options.app;
  return typeof app === 'string' ? app : undefined;
}

export const statusCommand: Command = {
  name: 'status',
  summary: 'Show what the artifacts cover and where their gaps are',
  usage: `${TOOL_NAME} status [--app <name>]`,
  options: appOption,
  run(ctx) {
    if (ctx.args.length) throw usageError('status takes no arguments.', 'status');
    const all = findArtifacts(ctx.cwd);
    const app = appArg(ctx);
    const picked = app === undefined ? all : [pickApp(all, app, 'status')];
    const reports = picked.map((m) => ({ artifacts: m.dir, ...statusReport(m.artifacts) }));
    return {
      data: { apps: reports },
      text: reports.map((r) => statusText(r, r.artifacts)).join('\n\n'),
    };
  },
};

export const showCommand: Command = {
  name: 'show',
  summary:
    'Show an artifact node with its edges, paths, conditions, texts and source; or all screens or flows; --brief: the compact view of screens for agents',
  usage: `${TOOL_NAME} show <id> | --brief <screen>... | --screens | --flows [--app <name>]`,
  options: {
    ...appOption,
    screens: { type: 'boolean' },
    flows: { type: 'boolean' },
    brief: { type: 'boolean' },
  },
  run(ctx) {
    const screens = ctx.options.screens === true;
    const flows = ctx.options.flows === true;
    const brief = ctx.options.brief === true;
    const modes = [screens, flows, ctx.args.length > 0].filter(Boolean).length;
    if (modes !== 1 || (ctx.args.length > 1 && !brief) || (brief && !ctx.args.length)) {
      throw usageError(
        'show takes one node id, or --brief and one or more screen ids, or --screens, or --flows.',
        'show',
      );
    }
    const { dir, artifacts } = pickApp(findArtifacts(ctx.cwd), appArg(ctx), 'show');
    const view = new ArtifactsView(artifacts);
    const app = artifacts.manifest.app.name;
    if (brief) {
      const views = ctx.args.map((asked) => {
        const id = screenIdOf(view, asked.normalize('NFC'));
        const b = id === null ? null : screenBrief(view, id);
        if (!b) {
          const like = similarIds(artifacts, asked, Infinity)
            .filter((x) => x.startsWith('screen.'))
            .slice(0, 5);
          throw new HelpwrightError(
            'unknown_screen',
            `No screen "${asked}" in the artifacts of ${app}.${like.length ? ` Similar: ${like.join(', ')}.` : ''}`,
            like[0]
              ? `Run: ${TOOL_NAME} show --brief ${like[0]}`
              : `Run: ${TOOL_NAME} show --screens`,
          );
        }
        return b;
      });
      return {
        data: { app, artifacts: dir, screens: views },
        text: views.map((v) => v.text).join('\n\n'),
      };
    }
    if (screens) {
      const tree = screenTree(view);
      return { data: { app, artifacts: dir, ...tree }, text: screenTreeText(view, tree) };
    }
    if (flows) {
      return {
        data: { app, artifacts: dir, flows: artifacts.derived.flows },
        text: flowsText(view),
      };
    }
    const id = (ctx.args[0] ?? '').normalize('NFC');
    const report = nodeReport(view, id);
    if (!report) {
      const like = similarIds(artifacts, id);
      throw new HelpwrightError(
        'unknown_node',
        `No node "${id}" in the artifacts of ${app}.${like.length ? ` Similar: ${like.join(', ')}.` : ''}`,
        like[0] ? `Run: ${TOOL_NAME} show ${like[0]}` : `Run: ${TOOL_NAME} show --screens`,
      );
    }
    return { data: { app, artifacts: dir, ...report }, text: nodeText(view, report) };
  },
};
