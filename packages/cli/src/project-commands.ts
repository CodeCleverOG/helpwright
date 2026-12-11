/** `helpwright init`, `helpwright prepare` and `helpwright scan`. */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isSea } from 'node:sea';
import {
  TOOL_NAME,
  type Artifacts,
  type CodeQueryResult,
  type HelpwrightConfig,
} from '@helpwright/core';
import type { Command, CommandContext } from './commands.ts';
import {
  CONFIG_FILE,
  HELPWRIGHT_DIR,
  ARTIFACTS_DIR,
  OLD_ARTIFACTS_DIR,
  initialConfig,
  readConfig,
} from './config.ts';
import { analysisIssues } from './dart/analysis.ts';
import { generatedFiles } from './dart/generated.ts';
import { relPath, type FlutterApp } from './dart/detect.ts';
import { findHelper, openAnalysis } from './dart/helper.ts';
import { prepareSteps } from './dart/prepare.ts';
import { checkSdk, orphanParts, preflight } from './dart/preflight.ts';
import { dartSdkPath, findFlutterSdk, toolchainOf, type FlutterSdk } from './dart/toolchain.ts';
import { processRunner, type Runner } from './exec.ts';
import { builtinProfiles } from './profiles/builtin.ts';
import { loadRulebook, type AppFacts } from './profiles/rulebook.ts';
import { readGetxTranslations } from './resources/getx.ts';
import { readAppResources, type AppResources } from './resources/index.ts';
import { readEasyLocalization, tableStrings, type StringTable } from './resources/strings.ts';
import { extract, type Extraction } from './engine/extract.ts';
import { buildArtifacts } from './artifacts/build.ts';
import { artifactFiles, writeFiles } from './artifacts/files.ts';
import pkg from '../package.json' with { type: 'json' };
import { helperQuery, type CodeQuery } from './engine/query.ts';
import {
  ExitCode,
  HelpwrightError,
  usageError,
  type ErrorItem,
  type WarningItem,
} from './output.ts';
import { projectApps } from './project.ts';
import { git, gitKeeps } from './kb/git.ts';

const CACHE_IGNORE = `${HELPWRIGHT_DIR}/cache/`;
const PLATFORM_DIRS = ['android', 'ios', 'linux', 'macos', 'web', 'windows'] as const;

/**
 * Each app's artifacts folder, relative to the project: `.helpwright/artifacts` for one app, else
 * `.helpwright/artifacts/<pubspec name>` per app. Two apps with one name can't both be written.
 */
export function artifactDirs(apps: readonly FlutterApp[]): Map<FlutterApp, string> {
  if (apps.length === 1 && apps[0]) return new Map([[apps[0], ARTIFACTS_DIR]]);
  const byName = new Map<string, FlutterApp[]>();
  for (const app of apps)
    byName.set(app.pubspec.name, [...(byName.get(app.pubspec.name) ?? []), app]);
  const clash = [...byName].find(([, list]) => list.length > 1);
  if (clash) {
    throw new HelpwrightError(
      'duplicate_app_name',
      `Apps ${clash[1].map((a) => a.root).join(' and ')} are both named ${clash[0]}, so their artifacts would share ${ARTIFACTS_DIR}/${clash[0]}/.`,
      `Rename one of them in its pubspec.yaml, or leave one out of apps: in ${CONFIG_FILE}.`,
    );
  }
  return new Map(apps.map((app) => [app, `${ARTIFACTS_DIR}/${app.pubspec.name}`]));
}

function noArgs(ctx: CommandContext, name: string): void {
  if (ctx.args.length > 0) throw usageError(`${name} takes no arguments.`, name);
}

function failOn(items: ErrorItem[]): void {
  const [first, ...rest] = items;
  if (first) throw HelpwrightError.of([first, ...rest], ExitCode.preflightFailed);
}

/** What profile activation reads from an app: its files and resolved packages. */
export function appFacts(app: FlutterApp): AppFacts {
  const packages = app.lock
    ? app.lock.packages.map((p) => p.name)
    : [...app.pubspec.dependencies, ...app.pubspec.devDependencies];
  return {
    package: app.pubspec.name,
    packages: new Set(packages),
    direct: new Set([...app.pubspec.dependencies, ...app.pubspec.devDependencies]),
    readFile(path) {
      const file = join(app.dir, path);
      return existsSync(file) ? readFileSync(file, 'utf8') : null;
    },
  };
}

function withSdks(ctx: CommandContext, apps: FlutterApp[]): { app: FlutterApp; sdk: FlutterSdk }[] {
  return apps.map((app) => ({ app, sdk: findFlutterSdk(app.dir, ctx.env) }));
}

/** The framework profile an app uses: its `apps[].extends`, the top-level one, or Flutter. */
function appFramework(config: HelpwrightConfig | null, app: FlutterApp): string {
  const listed = config?.apps?.find((a) => a.root === app.root);
  return listed?.extends ?? config?.extends ?? 'flutter';
}

function appLabel(app: FlutterApp): string {
  const name = `${app.pubspec.name}${app.pubspec.version ? ` ${app.pubspec.version}` : ''}`;
  return app.root === '.' ? name : `${app.root} (${name})`;
}

// ── init ─────────────────────────────────────────────────────────────────────────────────────

/** Adds `.helpwright/cache/` to `.gitignore` unless it is there. Returns whether the file changed. */
function ignoreCache(projectDir: string): boolean {
  const file = join(projectDir, '.gitignore');
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const covered = text
    .split(/\r?\n/)
    .map((l) =>
      l
        .trim()
        .replace(/^\/|^\*\*\//, '')
        .replace(/\/$/, ''),
    )
    .includes(CACHE_IGNORE.replace(/\/$/, ''));
  if (covered) return false;
  const sep = text === '' || text.endsWith('\n') ? '' : '\n';
  writeFileSync(file, `${text}${sep}${CACHE_IGNORE}\n`);
  return true;
}

/** Files Helpwright writes that belong in git: one of each kind. */
const COMMITTED = [
  `${HELPWRIGHT_DIR}/helpwright.yaml`,
  `${HELPWRIGHT_DIR}/content.lock`,
  `${HELPWRIGHT_DIR}/artifacts/manifest.json`,
  `${HELPWRIGHT_DIR}/kb/overview.md`,
  `${HELPWRIGHT_DIR}/content/faq/a.md`,
  `${HELPWRIGHT_DIR}/export/faq.json`,
];
const ignoredByGit = (projectDir: string) =>
  gitKeeps(projectDir)
    ? COMMITTED.filter((f) => git(projectDir, ['check-ignore', '-q', f]) !== null)
    : [];

/**
 * Keeps Helpwright's files in git when the app's ignore rules would drop them (a
 * `*.lock` rule would ignore `.helpwright/content.lock`, so nobody else would have the approval). Returns what git still
 * ignores after that: a folder rule a `!` line can't undo.
 */
function keepHelpwrightFiles(projectDir: string): { changed: boolean; ignored: string[] } {
  if (!ignoredByGit(projectDir).length) return { changed: false, ignored: [] };
  const file = join(projectDir, '.gitignore');
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const sep = text === '' || text.endsWith('\n') ? '' : '\n';
  writeFileSync(
    file,
    `${text}${sep}# ${TOOL_NAME}: keep its files in git\n!/${HELPWRIGHT_DIR}/**\n${CACHE_IGNORE}\n`,
  );
  return { changed: true, ignored: ignoredByGit(projectDir) };
}

export const initCommand: Command = {
  name: 'init',
  summary: `Find the apps in this folder and write ${CONFIG_FILE}`,
  usage: `${TOOL_NAME} init`,
  run(ctx) {
    noArgs(ctx, 'init');
    const configPath = join(ctx.cwd, CONFIG_FILE);
    const existed = existsSync(configPath);
    const { apps, nested } = projectApps(ctx.cwd, readConfig(ctx.cwd));
    if (!existed) {
      mkdirSync(join(ctx.cwd, HELPWRIGHT_DIR), { recursive: true });
      writeFileSync(configPath, initialConfig(apps.map((a) => a.root)));
    }
    const cacheIgnored = ignoreCache(ctx.cwd);
    const kept = keepHelpwrightFiles(ctx.cwd);
    const gitignoreChanged = cacheIgnored || kept.changed;
    const list = apps.map((a) => `  ${appLabel(a)}`).join('\n');
    const done = existed
      ? `${CONFIG_FILE} already exists; it was left as it is.`
      : `Wrote ${CONFIG_FILE}.`;
    const ignored = [
      cacheIgnored ? `\nAdded ${CACHE_IGNORE} to .gitignore.` : '',
      kept.changed
        ? `\nAdded !/${HELPWRIGHT_DIR}/** to .gitignore: its rules ignored files of ${HELPWRIGHT_DIR}/ that belong in git.`
        : '',
    ].join('');
    const skipped = nested.length
      ? `\nLeft out, inside another app: ${nested.join(', ')}. To include one, list it under "apps:" in ${CONFIG_FILE}.\n`
      : '';
    return {
      data: {
        config: CONFIG_FILE,
        created: !existed,
        gitignore_updated: gitignoreChanged,
        apps: apps.map((a) => ({ root: a.root, name: a.pubspec.name })),
        nested,
      },
      text: `Found ${apps.length} Flutter app${apps.length === 1 ? '' : 's'}:\n${list}\n${skipped}\n${done}${ignored}\n\nNext:\n  ${TOOL_NAME} prepare   fetch dependencies and generate code\n  ${TOOL_NAME} scan      write the artifacts`,
      warnings: kept.ignored.map((f) => ({
        code: 'helpwright_files_ignored',
        message: `git ignores ${f}, so it won't be committed: a rule ignores a folder above it.`,
        fix: `Find the rule with: git check-ignore -v ${f}. Then let git keep ${HELPWRIGHT_DIR}/.`,
      })),
    };
  },
};

// ── prepare ──────────────────────────────────────────────────────────────────────────────────

export function prepareCommand(
  makeRunner: (ctx: CommandContext) => Runner = (ctx) => processRunner(ctx.stderr, ctx.env),
): Command {
  return {
    name: 'prepare',
    summary: 'Fetch dependencies and generate code, so the apps can be scanned',
    usage: `${TOOL_NAME} prepare`,
    async run(ctx) {
      noArgs(ctx, 'prepare');
      const config = readConfig(ctx.cwd);
      const apps = withSdks(ctx, projectApps(ctx.cwd, config).apps);
      failOn(apps.flatMap(({ app, sdk }) => checkSdk(app, sdk)));
      const runner = makeRunner(ctx);
      const steps = prepareSteps(apps, ctx.cwd);
      for (const step of steps) {
        ctx.stderr.write(`$ ${step.display}\n`);
        let code: number;
        try {
          code = await runner(step.program, step.args, step.cwd);
        } catch (err) {
          code = -1;
          ctx.log.debug(err instanceof Error ? err.message : String(err));
        }
        if (code !== 0) {
          throw new HelpwrightError(
            'prepare_failed',
            `"${step.display}" failed${code === -1 ? ' to start' : ` (exit code ${code})`}.`,
            `Fix the problem shown in its output, then run: ${TOOL_NAME} prepare`,
          );
        }
      }
      // What prepare can't fix (another generator, a missing file) is still reported now.
      const exclude = config?.exclude?.paths ?? [];
      const remaining: WarningItem[] = apps.flatMap(({ app, sdk }) =>
        preflight(app, { projectDir: ctx.cwd, sdk, exclude }),
      );
      return {
        data: { steps: steps.map((s) => s.display) },
        text: `Ran ${steps.length} step${steps.length === 1 ? '' : 's'}.${remaining.length ? '' : ` Ready: run ${TOOL_NAME} scan`}`,
        warnings: remaining,
      };
    },
  };
}

// ── scan ─────────────────────────────────────────────────────────────────────────────────────

/** Warns when the scan's toolchain differs from the committed artifacts'. */
export function toolchainWarnings(
  projectDir: string,
  toolchain: Record<string, string>,
  artifactsDir = ARTIFACTS_DIR,
): WarningItem[] {
  const file = join(projectDir, artifactsDir, 'manifest.json');
  if (!existsSync(file)) return [];
  let committed: unknown;
  try {
    committed = (JSON.parse(readFileSync(file, 'utf8')) as { toolchain?: unknown }).toolchain;
  } catch {
    return [];
  }
  if (committed === null || typeof committed !== 'object') return [];
  const before = Object.fromEntries(
    Object.entries(committed).filter((e): e is [string, string] => typeof e[1] === 'string'),
  );
  return Object.keys({ ...before, ...toolchain })
    .sort()
    .filter((tool) => before[tool] !== toolchain[tool])
    .map((tool) => ({
      code: 'toolchain_changed',
      message: `The committed artifacts were built with ${tool} ${before[tool] ?? '(none)'}; this scan uses ${toolchain[tool] ?? '(none)'}. Symbols can resolve differently.`,
      fix: `Use the toolchain the artifacts were built with, or rescan and commit the new artifacts.`,
    }));
}

/** What the scan reads through the helper: diagnostics, and the tables that live in code. */
export interface Analysis {
  diagnostics: Diagnostic[];
  /** Translation tables written as code (GetX `Translations`), read when there are no errors. */
  tables: StringTable[];
  warnings: WarningItem[];
}

/**
 * What runs while the helper is open, once the app analyzes without errors: reading the
 * resource files and extracting the artifacts. It gets the code tables found so far.
 */
export type WithCode = (query: CodeQuery, tables: StringTable[]) => Promise<void>;

/** Analyzes one app with the helper (injectable for tests). */
export type Analyze = (
  ctx: CommandContext,
  app: FlutterApp,
  sdk: FlutterSdk,
  exclude: string[],
  defaultLocale: string,
  withCode?: WithCode,
) => Promise<Analysis>;

type Diagnostic = CodeQueryResult<'diagnostics'>['diagnostics'][number];

/** The real analysis: start the Dart helper on the app, ask what the scan needs, stop it. */
export const helperAnalyze: Analyze = async (ctx, app, sdk, exclude, defaultLocale, withCode) => {
  const helper = await openAnalysis(findHelper(ctx.env, isSea()), {
    env: ctx.env,
    log: ctx.log,
    root: app.dir,
    sdkPath: dartSdkPath(sdk),
    exclude,
  });
  try {
    const { diagnostics } = await helper.request('diagnostics', {});
    const analysis: Analysis = { diagnostics, tables: [], warnings: [] };
    if (diagnostics.some((d) => d.severity === 'error')) return analysis;
    if (app.pubspec.dependencies.includes('get')) {
      const getx = await readGetxTranslations(helper, defaultLocale);
      if (getx.table !== null) analysis.tables.push(getx.table);
      analysis.warnings.push(...getx.warnings);
    }
    await withCode?.(helperQuery(helper), analysis.tables);
    return analysis;
  } finally {
    await helper.close();
  }
};

/**
 * Node counts by kind and gaps of one app, for the scan's report. Gaps are counted as written
 * (`derived/gaps.json`): each once, plus those the artifacts add (orphan screens).
 */
function factCounts(e: Extraction, written: Artifacts['derived']['gaps']) {
  const nodes: Record<string, number> = {};
  for (const n of e.nodes) nodes[n.kind] = (nodes[n.kind] ?? 0) + 1;
  const gaps: Record<string, number> = {};
  for (const g of written) gaps[g.kind] = (gaps[g.kind] ?? 0) + 1;
  return { nodes, edges: e.edges.length, gaps };
}

/** Globs (relative to the app) that keep apps nested in this one out of its analysis. */
export function nestedExcludes(
  projectDir: string,
  app: FlutterApp,
  nested: readonly string[],
): string[] {
  return nested
    .map((root) => relPath(app.dir, join(projectDir, root)))
    .filter((rel) => rel !== '.' && !rel.startsWith('..'));
}

export function scanCommand(analyze: Analyze = helperAnalyze): Command {
  return {
    name: 'scan',
    summary: 'Check the apps are ready, then write the artifacts',
    usage: `${TOOL_NAME} scan`,
    async run(ctx) {
      noArgs(ctx, 'scan');
      const config = readConfig(ctx.cwd);
      const detected = projectApps(ctx.cwd, config);
      const apps = withSdks(ctx, detected.apps);
      const dirs = artifactDirs(detected.apps);
      const exclude = config?.exclude?.paths ?? [];
      const defaultLocale = config?.default_locale ?? 'en';
      // The rulebook each app is scanned with: its framework's modules that apply.
      const profiles = builtinProfiles();
      const books = apps.map(({ app }) =>
        loadRulebook(profiles, appFramework(config, app), appFacts(app), config),
      );
      failOn(apps.flatMap(({ app, sdk }) => preflight(app, { projectDir: ctx.cwd, sdk, exclude })));

      // Analyzer errors stop the scan too. Apps are analyzed one at a time.
      const issues: ErrorItem[] = [];
      const warnings: WarningItem[] = [];
      const tables = new Map<FlutterApp, StringTable[]>();
      const read = new Map<FlutterApp, AppResources>();
      const extracted = new Map<FlutterApp, Extraction>();
      for (const { app, sdk } of apps) {
        const orphans = orphanParts(app, exclude);
        for (const file of orphans) {
          warnings.push({
            code: 'orphan_part_file',
            message: `${relPath(ctx.cwd, join(app.dir, file))} is a part of a file that doesn't exist, so it isn't app code and wasn't analyzed.`,
            fix: 'Delete it if it was left over by a code generator.',
          });
        }
        ctx.log.debug(`analyzing ${appLabel(app)}`);
        const book = books[apps.findIndex((a) => a.app === app)];
        const analysis = await analyze(
          ctx,
          app,
          sdk,
          [...exclude, ...nestedExcludes(ctx.cwd, app, detected.nested), ...orphans],
          defaultLocale,
          async (query, codeTables) => {
            // Resource files, then the artifacts. A broken resource file stops the scan.
            const resources = readAppResources(app, defaultLocale, codeTables);
            read.set(app, resources);
            if (!book) return;
            extracted.set(
              app,
              await extract({
                query,
                book,
                appPackage: app.pubspec.name,
                config,
                strings: resources.strings,
                defaultLocale,
                generated: generatedFiles(app),
                permissions: resources.permissions,
                deepLinks: resources.deepLinks,
                readFolder: (folder) => {
                  const easy = readEasyLocalization(join(app.dir, folder), app.dir, defaultLocale);
                  warnings.push(...easy.warnings);
                  return tableStrings(easy.table);
                },
              }),
            );
          },
        );
        issues.push(...analysisIssues(app, ctx.cwd, analysis.diagnostics));
        warnings.push(...analysis.warnings);
        tables.set(app, analysis.tables);
      }
      failOn(issues);

      // Resource files. A broken one stops the scan like preflight: the app won't build.
      const resources = apps.map(
        ({ app }) => read.get(app) ?? readAppResources(app, defaultLocale, tables.get(app) ?? []),
      );
      for (const r of resources) warnings.push(...r.warnings);

      const seen = new Set<string>();
      warnings.push(
        ...apps
          .flatMap(({ app, sdk }) => toolchainWarnings(ctx.cwd, toolchainOf(sdk), dirs.get(app)))
          .filter((w) => !seen.has(w.message) && seen.add(w.message)),
      );

      // The artifacts: built, checked against the contract, written. The artifacts folder
      // holds exactly the apps' artifacts, so one app's files never linger in another's layout.
      const files = new Map<string, string>();
      const gaps = new Map<FlutterApp, Artifacts['derived']['gaps']>();
      for (const [i, { app, sdk }] of apps.entries()) {
        const extraction = extracted.get(app);
        if (!extraction) continue;
        const artifacts = buildArtifacts(extraction, {
          toolVersion: pkg.version,
          app: { name: app.pubspec.name, version: app.pubspec.version ?? null, root: app.root },
          platforms: PLATFORM_DIRS.filter((d) => existsSync(join(app.dir, d))),
          defaultLocale,
          profiles: books[i]?.modules ?? [],
          toolchain: toolchainOf(sdk),
        });
        gaps.set(app, artifacts.derived.gaps);
        for (const id of extraction.collisions)
          warnings.push({
            code: 'id_collision',
            message: `Helpwright gave ${id} to two different texts or conditions, so one of them is wrong in the artifacts. This is a bug in Helpwright.`,
            fix: 'Report it with the app code that shows both.',
          });
        const sub = (dirs.get(app) ?? ARTIFACTS_DIR).slice(ARTIFACTS_DIR.length + 1);
        for (const [path, text] of artifactFiles(artifacts))
          files.set(sub ? `${sub}/${path}` : path, text);
      }
      const changes = extracted.size ? writeFiles(join(ctx.cwd, ARTIFACTS_DIR), files) : null;
      // The folder's name in early versions: the new artifacts replace it.
      if (changes && existsSync(join(ctx.cwd, OLD_ARTIFACTS_DIR))) {
        rmSync(join(ctx.cwd, OLD_ARTIFACTS_DIR), { recursive: true, force: true });
        warnings.push({
          code: 'old_artifacts_removed',
          message: `${OLD_ARTIFACTS_DIR}/ is the old name of ${ARTIFACTS_DIR}/, so the scan removed it.`,
          fix: `Commit the move: git add -A ${HELPWRIGHT_DIR}`,
        });
      }
      const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
      const summary = [];
      const lines = [];
      for (const [i, { app, sdk }] of apps.entries()) {
        const r = resources[i];
        const found = {
          strings: r?.strings.length ?? 0,
          locales: r?.locales ?? [],
          permissions: r?.permissions.length ?? 0,
          deep_links: r?.deepLinks.length ?? 0,
        };
        const packages = app.lock?.packages.length ?? 0;
        const modules = books[i]?.modules ?? [];
        const extraction = extracted.get(app);
        const facts = extraction && factCounts(extraction, gaps.get(app) ?? []);
        summary.push({
          root: app.root,
          name: app.pubspec.name,
          version: app.pubspec.version,
          toolchain: toolchainOf(sdk),
          packages,
          profiles: modules,
          resources: found,
          ...(facts ? { facts, artifacts: dirs.get(app) } : {}),
        });
        const locales = found.locales.length ? ` in ${found.locales.join(', ')}` : '';
        lines.push(
          `✔ ${appLabel(app)}: ready (Flutter ${sdk.flutter}, Dart ${sdk.dart}, ${count(packages, 'package')}, no analysis errors)`,
          `  ${count(found.strings, 'string')}${locales}, ${count(found.permissions, 'permission')}, ${count(found.deep_links, 'deep link')}`,
          `  profiles: ${modules.join(', ')}`,
          ...(facts
            ? [
                `  ${count(facts.nodes.screen ?? 0, 'screen')}, ${count(facts.nodes.action ?? 0, 'action')}, ${count(facts.nodes.field ?? 0, 'field')}, ${count(facts.nodes.message ?? 0, 'message')}, ${count(facts.edges, 'edge')} → ${dirs.get(app) ?? ARTIFACTS_DIR}/`,
              ]
            : []),
        );
      }
      if (changes) {
        const n = changes.written.length + changes.removed.length;
        lines.push(
          n === 0
            ? 'Artifacts unchanged.'
            : `Artifacts updated: ${count(changes.written.length, 'file')} written, ${changes.removed.length} removed.`,
        );
      }
      return {
        data: {
          apps: summary,
          stopped_after: changes ? 'write' : 'resources',
          ...(changes ? { changes } : {}),
        },
        text: lines.join('\n'),
        warnings,
      };
    },
  };
}
