/**
 * Every action the workflows run is an exact commit, with its version beside it. The tests read the
 * workflows as raw text: a YAML parser drops the `# vX.Y.Z` comments they check.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const root = join(import.meta.dirname, '../../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

// GitHub runs both `.yml` and `.yaml` files in .github/workflows/.
const workflowFiles = readdirSync(join(root, '.github/workflows'))
  .filter((name) => /\.ya?ml$/.test(name))
  .sort();

/** `owner/repo` (optionally `/path`), `@`, a 40-character commit, ` # v1.2.3`, and nothing else. */
const PINNED =
  /^(?<action>[\w.-]+\/[\w.-]+(?:\/[\w./-]+)?)@(?<sha>[0-9a-f]{40}) # (?<version>v\d+\.\d+\.\d+)$/;

/** The value of every `uses:` line (a step's, with or without its `- `), comment included. */
const usesValues = (text: string): string[] =>
  text.split('\n').flatMap((line) => {
    const m = /^\s*(?:- )?uses:\s*(.*)$/.exec(line);
    return m?.[1] === undefined ? [] : [m[1]];
  });

describe('the pinned actions', () => {
  it('finds uses lines in every workflow', () => {
    expect(workflowFiles).toEqual(expect.arrayContaining(['ci.yml', 'pages.yml', 'release.yml']));
    for (const file of workflowFiles)
      expect(usesValues(read(`.github/workflows/${file}`)).length, file).toBeGreaterThan(0);
  });

  it('names every action by a full commit and its version', () => {
    for (const file of workflowFiles)
      for (const value of usesValues(read(`.github/workflows/${file}`)))
        expect(value, `${file}: ${value}`).toMatch(PINNED);
  });

  it('uses one commit and version per action in all workflows', () => {
    const pins = new Map<string, Set<string>>();
    for (const file of workflowFiles)
      for (const value of usesValues(read(`.github/workflows/${file}`))) {
        const m = PINNED.exec(value);
        if (!m?.groups) continue;
        const { action = '', sha = '', version = '' } = m.groups;
        const set = pins.get(action) ?? new Set<string>();
        set.add(`${sha} # ${version}`);
        pins.set(action, set);
      }
    expect(pins.size).toBeGreaterThan(0);
    for (const [action, refs] of pins) expect([...refs], action).toHaveLength(1);
  });

  it('agrees with the parsed steps, so no uses line escapes the scan', () => {
    for (const file of workflowFiles) {
      const text = read(`.github/workflows/${file}`);
      const doc = parse(text) as { jobs: Record<string, { steps?: { uses?: string }[] }> };
      const parsed = Object.values(doc.jobs).flatMap((job) =>
        (job.steps ?? []).flatMap((s) => (s.uses ? [s.uses] : [])),
      );
      const raw = usesValues(text).map((v) => v.replace(/ #.*$/, ''));
      expect(parsed, file).toEqual(raw);
    }
  });

  it('rejects what is not an exact commit with its version', () => {
    const sha = '3d3c42e5aac5ba805825da76410c181273ba90b1';
    expect(`actions/checkout@${sha} # v7.0.1`).toMatch(PINNED);
    expect(`actions/cache/restore@${sha} # v4.2.0`).toMatch(PINNED);
    for (const bad of [
      'actions/checkout@v7',
      'actions/checkout@main',
      'actions/checkout@3d3c42e',
      `actions/checkout@${sha}`,
      `actions/checkout@${sha} # v7`,
      `actions/checkout@${sha} #v7.0.1`,
      `'actions/checkout@${sha} # v7.0.1'`,
      `"actions/checkout@${sha}" # v7.0.1`,
    ])
      expect(bad, bad).not.toMatch(PINNED);
  });
});

interface Workflow {
  permissions?: Record<string, string>;
  jobs: Record<
    string,
    {
      permissions?: Record<string, string>;
      steps?: { uses?: string; with?: Record<string, unknown> }[];
    }
  >;
}
const workflow = (file: string) => parse(read(`.github/workflows/${file}`)) as Workflow;

describe('the workflows’ tokens', () => {
  it('check out without leaving the token in .git/config, in every workflow', () => {
    let checkouts = 0;
    for (const file of workflowFiles)
      for (const [name, job] of Object.entries(workflow(file).jobs))
        for (const step of job.steps ?? [])
          if (step.uses?.startsWith('actions/checkout@')) {
            checkouts += 1;
            expect(step.with?.['persist-credentials'], `${file}: ${name}`).toBe(false);
          }
    expect(checkouts).toBeGreaterThanOrEqual(workflowFiles.length);
  });

  it('give the website’s publishing token to the deploy job only, not to its build', () => {
    const pages = workflow('pages.yml');
    expect(pages.permissions).toEqual({ contents: 'read' });
    expect(pages.jobs.build?.permissions).toBeUndefined();
    expect(pages.jobs.deploy?.permissions).toEqual({ pages: 'write', 'id-token': 'write' });
    const text = read('.github/workflows/pages.yml');
    expect(text.match(/id-token:/g)).toHaveLength(1);
    expect(text.match(/pages: write/g)).toHaveLength(1);
  });
});

describe('Dependabot', () => {
  it('updates the actions weekly, in one pull request', () => {
    const config = parse(read('.github/dependabot.yml')) as {
      version: number;
      updates: {
        'package-ecosystem': string;
        directory: string;
        schedule: { interval: string };
        groups: Record<string, { patterns: string[] }>;
      }[];
    };
    expect(config.version).toBe(2);
    expect(config.updates).toHaveLength(1);
    const [update] = config.updates;
    if (!update) throw new Error('no update');
    expect(update['package-ecosystem']).toBe('github-actions');
    expect(update.directory).toBe('/');
    expect(update.schedule.interval).toBe('weekly');
    expect(Object.values(update.groups)).toEqual([{ patterns: ['*'] }]);
  });
});
