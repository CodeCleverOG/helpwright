/**
 * GitHub shows the issue forms only when they keep its rules, so a form that breaks one would
 * silently fall back to a blank issue. The root `CLAUDE.md` stays the one instructions file for
 * agents. GitHub reads the forms as YAML 1.1, so the tests do too.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const root = join(import.meta.dirname, '../../..');
const templates = join(root, '.github/ISSUE_TEMPLATE');

const parseYaml = (text: string): unknown => parse(text, { version: '1.1' });
const readYaml = (name: string): unknown => parseYaml(readFileSync(join(templates, name), 'utf8'));

type Obj = Record<string, unknown>;
const isObj = (value: unknown): value is Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

const FORM_KEYS = [
  'name',
  'description',
  'title',
  'labels',
  'assignees',
  'body',
  'type',
  'projects',
];
const ELEMENT_KEYS = ['type', 'id', 'attributes', 'validations'];
const ELEMENT_TYPES = ['markdown', 'input', 'textarea', 'dropdown', 'checkboxes'];

/** One short message per rule the form breaks, from GitHub's issue form syntax. Empty means valid. */
function formProblems(form: unknown): string[] {
  if (!isObj(form)) return ['the form is not a mapping'];
  const problems: string[] = [];
  for (const key of Object.keys(form))
    if (!FORM_KEYS.includes(key)) problems.push(`unknown top-level key "${key}"`);
  if (!isText(form.name)) problems.push('name is missing or empty');
  if (!isText(form.description)) problems.push('description is missing or empty');

  const body = form.body;
  if (!Array.isArray(body) || body.length === 0) return [...problems, 'body is missing or empty'];
  const elements: unknown[] = body;
  if (!elements.some((el) => isObj(el) && el.type !== 'markdown'))
    problems.push('body has no element that takes input');

  const ids = new Set<string>();
  const labels = new Set<string>();
  for (const [index, element] of elements.entries()) {
    const where = `body[${String(index)}]`;
    if (!isObj(element)) {
      problems.push(`${where} is not a mapping`);
      continue;
    }
    for (const key of Object.keys(element))
      if (!ELEMENT_KEYS.includes(key)) problems.push(`${where}: unknown key "${key}"`);
    const type = element.type;
    if (typeof type !== 'string' || !ELEMENT_TYPES.includes(type)) {
      problems.push(`${where}: unknown type`);
      continue;
    }
    const attributes = isObj(element.attributes) ? element.attributes : {};

    if (type === 'markdown') {
      if (!isText(attributes.value)) problems.push(`${where}: markdown has no value`);
      if ('id' in element) problems.push(`${where}: markdown takes no id`);
      if ('validations' in element) problems.push(`${where}: markdown takes no validations`);
      continue;
    }

    const id = element.id;
    if (typeof id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(id))
      problems.push(`${where}: id must be letters, digits, - and _`);
    else if (ids.has(id)) problems.push(`${where}: duplicate id "${id}"`);
    else ids.add(id);

    const label = attributes.label;
    if (!isText(label)) problems.push(`${where}: label is missing or empty`);
    else {
      const key = label.toLowerCase();
      if (labels.has(key)) problems.push(`${where}: duplicate label "${label}"`);
      labels.add(key);
      if (key.includes('password')) problems.push(`${where}: label contains "password"`);
    }

    const validations = element.validations;
    if (validations !== undefined) {
      if (!isObj(validations)) problems.push(`${where}: validations is not a mapping`);
      else {
        for (const key of Object.keys(validations))
          if (key !== 'required') problems.push(`${where}: unknown validations key "${key}"`);
        if ('required' in validations && typeof validations.required !== 'boolean')
          problems.push(`${where}: required is not a boolean`);
      }
    }

    const options = attributes.options;
    if (type === 'dropdown') {
      if (!Array.isArray(options) || options.length === 0)
        problems.push(`${where}: dropdown has no options`);
      else {
        const seen = new Set<string>();
        for (const option of options as unknown[]) {
          if (!isText(option)) problems.push(`${where}: option is not a non-empty string`);
          else if (option.trim() === 'None') problems.push(`${where}: option "None" is refused`);
          else if (seen.has(option)) problems.push(`${where}: duplicate option "${option}"`);
          else seen.add(option);
        }
      }
    }
    if (type === 'checkboxes') {
      if (!Array.isArray(options) || options.length === 0)
        problems.push(`${where}: checkboxes has no options`);
      else {
        const seen = new Set<string>();
        for (const option of options as unknown[]) {
          if (!isObj(option) || !isText(option.label)) {
            problems.push(`${where}: option has no label`);
            continue;
          }
          if (seen.has(option.label)) problems.push(`${where}: duplicate option "${option.label}"`);
          seen.add(option.label);
          if ('required' in option && typeof option.required !== 'boolean')
            problems.push(`${where}: option required is not a boolean`);
        }
      }
    }
  }
  return problems;
}

/** The elements of a form's body, for the tests that check what a form asks. */
const elementsOf = (form: unknown): Obj[] => {
  if (!isObj(form) || !Array.isArray(form.body)) return [];
  return (form.body as unknown[]).filter(isObj);
};
const askedIds = (form: unknown): string[] =>
  elementsOf(form).flatMap((el) => (typeof el.id === 'string' ? [el.id] : []));
const requiredIds = (form: unknown): string[] =>
  elementsOf(form).flatMap((el) =>
    typeof el.id === 'string' && isObj(el.validations) && el.validations.required === true
      ? [el.id]
      : [],
  );

const FORMS = ['bug_report.yml', 'feature_request.yml'];

describe('the issue forms', () => {
  it('offers the two forms and the chooser, nothing else', () => {
    expect(readdirSync(templates).sort()).toEqual([
      'bug_report.yml',
      'config.yml',
      'feature_request.yml',
    ]);
  });

  it('allows no blank issue and links to the docs', () => {
    const config = readYaml('config.yml');
    expect(isObj(config)).toBe(true);
    if (!isObj(config)) return;
    expect(config.blank_issues_enabled).toBe(false);
    const links = config.contact_links;
    expect(Array.isArray(links)).toBe(true);
    const list = links as unknown[];
    expect(list).toHaveLength(1);
    const link = list[0];
    expect(isObj(link)).toBe(true);
    if (!isObj(link)) return;
    expect(link.url).toBe('https://codecleverog.github.io/helpwright/docs/');
    expect(isText(link.name)).toBe(true);
    expect(isText(link.about)).toBe(true);
  });

  it.each(FORMS)('%s keeps the rules GitHub enforces', (name) => {
    expect(formProblems(readYaml(name))).toEqual([]);
  });

  it('labels the forms with the labels GitHub creates by default', () => {
    expect((readYaml('bug_report.yml') as Obj).labels).toEqual(['bug']);
    expect((readYaml('feature_request.yml') as Obj).labels).toEqual(['enhancement']);
  });

  it('has the bug report ask for everything CONTRIBUTING.md lists', () => {
    const form = readYaml('bug_report.yml');
    expect(askedIds(form)).toEqual([
      'version',
      'command',
      'expected',
      'actual',
      'fact',
      'os',
      'flutter',
      'repro',
      'privacy',
    ]);
    expect(requiredIds(form)).toEqual(['version', 'command', 'expected', 'actual', 'os']);
  });

  it('has the request ask what it is for, and for a package its name and an example', () => {
    const form = readYaml('feature_request.yml');
    expect(askedIds(form)).toEqual(['kind', 'need', 'package', 'example', 'privacy']);
    expect(requiredIds(form)).toEqual(['kind', 'need']);
  });

  it.each(FORMS)('%s makes the reporter confirm nothing private is pasted', (name) => {
    const privacy = elementsOf(readYaml(name)).find((el) => el.id === 'privacy');
    expect(privacy?.type).toBe('checkboxes');
    const options = (isObj(privacy?.attributes) ? privacy.attributes.options : []) as unknown[];
    expect(options).toHaveLength(1);
    const option = options[0];
    expect(isObj(option)).toBe(true);
    if (!isObj(option)) return;
    expect(option.required).toBe(true);
    expect(String(option.label)).toContain('private code');
    expect(String(option.label)).toContain('keys');
  });

  describe('the rules check', () => {
    const valid = `
name: A form
description: Something
body:
  - type: input
    id: one
    attributes:
      label: One
`;
    const withBody = (body: string): string =>
      `name: A form\ndescription: Something\nbody:\n${body}`;
    const problemsOf = (text: string): string[] => formProblems(parseYaml(text));

    it('accepts a minimal valid form', () => {
      expect(problemsOf(valid)).toEqual([]);
    });

    it.each([
      ['an unknown top-level key', `${valid}extra: 1\n`],
      ['a missing description', valid.replace('description: Something\n', '')],
      [
        'a body of markdown only',
        withBody('  - type: markdown\n    attributes:\n      value: Hello\n'),
      ],
      [
        'a markdown element without a value',
        withBody(
          '  - type: markdown\n    attributes: {}\n  - type: input\n    id: one\n    attributes:\n      label: One\n',
        ),
      ],
      [
        'an id with a space',
        withBody('  - type: input\n    id: a b\n    attributes:\n      label: One\n'),
      ],
      [
        'two elements sharing an id',
        withBody(
          '  - type: input\n    id: one\n    attributes:\n      label: One\n  - type: input\n    id: one\n    attributes:\n      label: Two\n',
        ),
      ],
      [
        'a label containing Password',
        withBody('  - type: input\n    id: one\n    attributes:\n      label: Your Password\n'),
      ],
      [
        'a dropdown offering None',
        withBody(
          '  - type: dropdown\n    id: one\n    attributes:\n      label: One\n      options:\n        - A\n        - None\n',
        ),
      ],
      [
        'a label written as an unquoted yes',
        withBody('  - type: input\n    id: one\n    attributes:\n      label: yes\n'),
      ],
      [
        'validations with a key other than required',
        withBody(
          '  - type: input\n    id: one\n    attributes:\n      label: One\n    validations:\n      mandatory: true\n',
        ),
      ],
    ])('rejects %s', (_name, text) => {
      expect(problemsOf(text).length).toBeGreaterThan(0);
    });
  });
});

describe('the agent instructions', () => {
  it('keeps CLAUDE.md at the root as the only instructions file', () => {
    expect(existsSync(join(root, 'CLAUDE.md'))).toBe(true);
    expect(existsSync(join(root, '.claude/CLAUDE.md'))).toBe(false);
  });

  it('has no generated-section markers from GSD in it', () => {
    const text = readFileSync(join(root, 'CLAUDE.md'), 'utf8');
    expect(text).not.toMatch(/<!-- GSD:/);
  });
});
