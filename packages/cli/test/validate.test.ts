/**
 * `helpwright validate`. A small, correct KB and FAQs over the contract's example artifacts pass;
 * each broken copy fails with the right code, place and message.
 */
import { rmSync } from 'node:fs';
import { parseCitations, type Artifacts } from '@helpwright/core';
import { describe, expect, it } from 'vitest';
import { parseMarkdown } from '../src/kb/documents.ts';
import { fixDocument } from '../src/kb/fix.ts';
import { dartLiterals, findInCode, matchesText, quotesPart } from '../src/kb/texts.ts';
import { run } from '../src/main.ts';
import { ExitCode, type Envelope } from '../src/output.ts';
import { tempDir } from './fake-project.ts';
import { FAQ, REPORT, TASK, example, goodFiles, runIn, writeProject } from './kb-fixture.ts';

async function validate(
  files: Record<string, string>,
  artifacts: Artifacts = example(),
  argv: string[] = [],
) {
  const dir = tempDir();
  try {
    writeProject(dir, files, artifacts);
    return await runIn(dir, ['validate', ...argv]);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

async function check(files: Record<string, string>, artifacts: Artifacts = example()) {
  const r = await validate(files, artifacts, ['--json']);
  const e = JSON.parse(r.stdout) as Envelope;
  expect(r.code).toBe(e.errors.length ? ExitCode.validationFailed : ExitCode.ok);
  expect(e.ok).toBe(!e.errors.length);
  for (const x of [...e.errors, ...e.warnings]) expect(x.fix, x.message).toBeTruthy();
  return {
    errors: e.errors.map((x) => `${x.code} ${x.message}`),
    warnings: e.warnings.map((x) => `${x.code} ${x.message}`),
    fixes: e.errors.map((x) => x.fix),
    data: e.data as { coverage: unknown; sections: number; faqs: number },
  };
}

/** One file changed: every `from` must be in it, so a test can't silently change nothing. */
function edited(path: string, ...changes: [from: string, to: string][]) {
  const files = goodFiles();
  for (const [from, to] of changes) {
    const text = files[path] ?? '';
    expect(text).toContain(from);
    files[path] = text.replace(from, () => to);
  }
  return files;
}

describe('a KB and FAQs that follow the format', () => {
  it('pass, with the coverage', async () => {
    const r = await check(goodFiles());
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.data).toEqual({
      sections: 6,
      faqs: 1,
      citations: { ref: 16, code: 2 },
      coverage: [
        { kind: 'screens', total: 3, covered: 3, left_out: 0 },
        { kind: 'flows', total: 1, covered: 1, left_out: 0 },
        { kind: 'errors', total: 2, covered: 2, left_out: 0 },
        { kind: 'permissions', total: 1, covered: 1, left_out: 0 },
        { kind: 'topics', total: 1, covered: 1, left_out: 0 },
      ],
    });
  });

  it('pass with Windows line ends and a byte order mark, and without FAQs or a report', async () => {
    const files = Object.fromEntries(
      Object.entries(goodFiles())
        .filter(([p]) => p !== FAQ && p !== REPORT)
        .map(([p, t]) => [p, `\uFEFF${t.replaceAll('\n', '\r\n')}`]),
    );
    expect((await check(files)).errors).toEqual([]);
  });

  it('say so in words; the same files always give the same output', async () => {
    const r = await validate(goodFiles(), example());
    expect(r).toEqual({
      code: 0,
      stderr: '',
      stdout:
        '6 KB sections, 1 FAQs, 16 facts and 2 code lines cited\nIn the manual: screens 3/3, flows 1/1, errors 2/2, permissions 1/1\nIn the FAQs: topics 1/1\nNo errors, 0 warnings\n',
    });
    const broken = edited(TASK, ['screen.forgot_password]', 'screen.nope]']);
    const first = await validate(broken, example());
    expect(first.code).toBe(ExitCode.validationFailed);
    expect(first.stderr).toContain(`error: ${TASK}:`);
    expect(first.stderr).toContain('  fix: ');
    expect(await validate(broken, example())).toEqual(first);
  });
});

describe('what stops it', () => {
  it('no artifacts, no KB, an argument, several apps', async () => {
    const r = await validate({}, example(), ['--json']);
    expect(r.code).toBe(ExitCode.error);
    expect(r.stdout).toContain('no_kb');
    expect((await validate(goodFiles(), example(), ['x'])).stderr).toContain('takes no arguments');
    const dir = tempDir();
    const out = { write: () => undefined };
    expect(await run(['validate'], { stdout: out, stderr: out, env: {}, cwd: dir })).toBe(1);
  });

  it('reads the code from the app root', async () => {
    const files = goodFiles();
    files['apps/mobile/lib/reset.dart'] = files['lib/reset.dart'] ?? '';
    delete files['lib/reset.dart'];
    const mobile = example((a) => (a.manifest.app.root = 'apps/mobile'));
    expect((await check(files, mobile)).errors).toEqual([]);
    expect((await check(files)).errors.join()).toContain('there is no file lib/reset.dart');
  });
});

describe('--fix', () => {
  const artifacts = example();
  const fix = (path: string, source: string) =>
    fixDocument(parseMarkdown(path, source), artifacts, {});
  const login = '.helpwright/kb/screens/login.md';

  it('changes nothing in files that are right', () => {
    for (const [path, text] of Object.entries(goodFiles()))
      if (path.endsWith('.md') && path !== REPORT) expect(fix(path, text)).toBe(text);
  });

  it('writes grounded_in from the body: added, removed, listed twice, empty, as a block', () => {
    const good = goodFiles()[TASK] ?? '';
    const list =
      'action.login.forgot_password, screen.forgot_password, field.forgot_password.email, action.forgot_password.send, message.reset_email_sent';
    expect(good).toContain(`grounded_in: [${list}]`);
    const written = (to: string) =>
      fix(
        TASK,
        good.replace(`grounded_in: [${list}]`, () => to),
      );
    expect(written('grounded_in: []')).toBe(good);
    expect(written('grounded_in:')).toBe(good);
    expect(written('grounded_in: none # mine')).toBe(good.replace(`[${list}]`, `[${list}] # mine`));
    const block = list.split(', ').map((id) => `  - ${id}`);
    expect(written(`grounded_in:\n${block.slice(0, 3).join('\n')}\n  - screen.gone`)).toBe(good);
    expect(written(`grounded_in:\n${block.join('\n')}`)).toContain(block.join('\n'));
    // As many ids as before, but not the same ones.
    expect(written(`grounded_in: [${list.replace('screen.forgot', 'screen.other')}]`)).toContain(
      'field.forgot_password.email, action.forgot_password.send, message.reset_email_sent, screen.forgot_password]',
    );
    expect(written(`grounded_in: [${list}, screen.forgot_password]`)).toBe(good);
    expect(fix(TASK, good.replace('[ref:screen.forgot_password]', '[ref:扫描.a-b]'))).toContain(
      'message.reset_email_sent, 扫描.a-b]',
    );
    expect(fix(TASK, good.replace('[ref:screen.forgot_password]', '[ref:1]'))).toContain(', "1"]');
  });

  it("adds a screen section's own screen, when the artifacts have it", () => {
    const good = goodFiles()[login] ?? '';
    const uncited = good.replace(' [ref:screen.login]', '');
    expect(fix(login, uncited)).toBe(uncited);
    expect(fix(login, uncited.replace('[screen.login, ', '['))).toContain(', screen.login]');
    expect(
      fix(login, uncited.replace('kb.screen.login', 'kb.screen.x').replace('[screen.login, ', '[')),
    ).not.toContain('screen.login]');
  });

  it('writes a repeated citation once, keeping line ends and a byte order mark', () => {
    const good = `\uFEFF${(goodFiles()[FAQ] ?? '').replaceAll('\n', '\r\n')}`;
    const cite = '[code:lib/reset.dart:3]';
    const twice = good
      .replace(cite, `${cite} ${cite}  ${cite}`)
      .replace('[action.login.forgot_password]', '[]');
    expect(fix(FAQ, twice)).toBe(good);
    // Not a repeat: another citation, or other words between.
    const other = good.replace(cite, `${cite} [code:lib/reset.dart:5] ${cite}. ${cite}`);
    expect(fix(FAQ, other)).toBe(other);
  });

  it('makes what no person approved a draft again', () => {
    for (const path of [TASK, FAQ]) {
      const good = goodFiles()[path] ?? '';
      const approved = good.replace('status: draft', 'status: approved # done');
      expect(fix(path, approved.replace(/grounded_in: .*/, 'grounded_in: []'))).toBe(
        good.replace('status: draft', 'status: draft # done'),
      );
    }
  });

  it('leaves files it cannot read alone', () => {
    const good = goodFiles()[TASK] ?? '';
    for (const broken of [
      good.replace('title: Reset', 'title: : Reset'),
      good.replace('status: draft\n', ''),
      good.slice(4),
      '',
    ]) {
      const text = broken.replace(/grounded_in: .*/, 'grounded_in: []');
      expect(fix(TASK, text)).toBe(text);
    }
    const none = good.replace(/grounded_in: .*\n/, '');
    expect(fix(TASK, none)).toBe(none);
  });

  it('runs before the check, reports the files, and changes nothing the second time', async () => {
    const files = goodFiles();
    for (const path of [TASK, FAQ])
      files[path] = (files[path] ?? '').replace(/grounded_in: .*/, 'grounded_in: []');
    expect((await check(files)).errors.map((e) => e.split(' ')[0])).toEqual([
      'grounded_in',
      'grounded_in',
    ]);
    const r = await validate(files, artifacts, ['--fix', '--json']);
    const e = JSON.parse(r.stdout) as Envelope;
    expect([r.code, e.errors]).toEqual([ExitCode.ok, []]);
    expect((e.data as { fixed: string[] }).fixed).toEqual([TASK, FAQ]);
    expect((await validate(goodFiles(), artifacts, ['--fix'])).stdout).toContain('Fixed 0 files');
  });
});

describe('frontmatter and layout', () => {
  it.each([
    ['no frontmatter', ['---\nid', 'id'], 'has no frontmatter'],
    ['broken YAML', ['title: Reset your', 'title: Reset: your'], 'not valid YAML at line 4'],
  ] as const)('%s', async (_, change, message) => {
    const r = await check(edited(TASK, [change[0], change[1]]));
    expect(r.errors[0]).toContain(`frontmatter ${TASK}: `);
    expect(r.errors.join('\n')).toContain(message);
  });

  it('unknown, missing, empty, misordered and wrong keys', async () => {
    const one = async (from: string, to: string) =>
      (await check(edited(TASK, [from, to]))).errors.join('\n');
    expect(await one('status: draft', 'status: draft\nkeywords: []')).toContain('keywords');
    expect(await one('summary: About this.\n', '')).toContain('summary: ');
    expect(await one('summary: About this.', 'summary: About this.\narea:')).toContain(
      'area: is empty: leave the key out',
    );
    expect(
      await one(
        'title: Reset your password\nsummary: About this.',
        'summary: About this.\ntitle: Reset your password',
      ),
    ).toContain('its keys are in the order id, type, summary, title');
    expect(await one('type: task', 'type: concept')).toContain('the id is of type "task"');
    expect(await one('questions: ["How do I reset my password?"]', 'questions: []')).toContain(
      'a task needs questions',
    );
    expect(await one('grounded_in: [', 'grounded_in: [screen.forgot_password, ')).toContain(
      'lists the same id twice',
    );
    expect(await one('id: kb.task.reset_your_password', 'id: kb.task.Reset-it')).toContain(
      'expected kb.<type>.<slug>',
    );
    expect(await one('id: kb.task.reset_your_password', 'id: kb.task.reset')).toContain(
      'its id is kb.task.reset',
    );
    expect(await one('status: draft', 'status: approved')).toContain('status is approved');
  });

  it('a missing overview, a file outside the layout', async () => {
    const files = goodFiles();
    files['.helpwright/kb/features/a.md'] = files['.helpwright/kb/overview.md'] ?? '';
    files['.helpwright/kb/screens/login.md'] = files['.helpwright/kb/screens/login.md'] ?? '';
    delete files['.helpwright/kb/overview.md'];
    const r = await check(files);
    expect(r.errors).toContain('layout .helpwright/kb/overview.md: is missing');
    expect(r.errors).toContain('layout .helpwright/kb/features/a.md: its id is kb.overview');
  });

  it('headings: missing, extra, out of order, empty, text before the first', async () => {
    const one = async (from: string, to: string) =>
      (await check(edited(TASK, [from, to]))).errors.filter((e) => e.startsWith('headings'));
    expect(await one("## If it doesn't work", '## Problems')).toEqual([
      `headings ${TASK}: has "## Problems", which its type doesn't have and lacks "## If it doesn't work"`,
    ]);
    expect((await one('## Goal', '## Result'))[0]).toContain('lacks "## Goal"');
    expect(
      (await one('## Goal\n\nA new password.\n\n## Steps', '## Steps\n\nx\n\n## Goal'))[0],
    ).toContain('out of order (Steps, Goal, Result');
    expect((await one('A new password.', ''))[0]).toMatch(
      /:12: nothing is written under "## Goal"/,
    );
    expect((await one('## Goal', 'Hi.\n\n## Goal'))[0]).toContain('text before its first heading');
    expect(await one('A new password.', 'A new password.\n\n### More\n\nx')).toEqual([]);
    expect(await one('## Steps', '## Before you start\n\nx\n\n## Steps')).toEqual([]);
  });
});

describe('citations', () => {
  const task = async (from: string, to: string) => check(edited(TASK, [from, to]));

  it('unknown facts, with similar ones; ids not listed or not cited', async () => {
    const r = await task('[ref:action.forgot_password.send]', '[ref:action.forgot_password.sent]');
    expect(r.errors).toEqual([
      `unknown_ref ${TASK}:19: no fact "action.forgot_password.sent" in the artifacts`,
      `grounded_in ${TASK}: grounded_in lacks action.forgot_password.sent`,
      `grounded_in ${TASK}: grounded_in lists action.forgot_password.send, which the body never cites`,
      expect.stringMatching(/^coverage .*the flow /),
    ]);
    const near = await task('[ref:action.forgot_password.send]', '[ref:action.other.send]');
    expect(near.fixes[0]).toContain('action.forgot_password.send');
  });

  it('text that is not the fact’s text; a quote may be a part of it, bold may not', async () => {
    expect((await task('**Send link**', '**Send Link**')).errors).toEqual([
      `ui_text ${TASK}:19: "Send Link" is not the text of action.forgot_password.send: "Send link"`,
    ]);
    // The button's own words, cited with the screen it opens: the fix names the button.
    const label = await task(
      '**Reset password** [ref:screen.forgot_password]',
      'the **Forgot password?** screen [ref:screen.forgot_password]',
    );
    expect(label.errors[0]).toContain(
      '"Forgot password?" is not the text of screen.forgot_password',
    );
    expect(label.fixes[0]).toContain('(action.login.forgot_password');
    expect((await task('"Check your inbox, {email}"', '"Check your inbox"')).errors).toEqual([]);
    expect((await task('"Check your inbox, {email}"', '"Check inbox"')).errors).toHaveLength(1);
    expect((await task('"Check your inbox, {email}"', '**Check your inbox**')).errors).toHaveLength(
      1,
    );
    expect(
      (await task('"Check your inbox, {email}"', '"Check your inbox, [your email]"')).errors,
    ).toEqual([]);
  });

  it('text on a fact that has none is a warning', async () => {
    const r = await check(
      goodFiles(),
      example((a) => {
        const n = a.nodes.find((x) => x.id === 'action.forgot_password.send');
        if (n?.kind === 'action') n.label = null;
      }),
    );
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([expect.stringContaining('which has no text in the artifacts')]);
  });

  it('code lines that do not exist, or say something else', async () => {
    const code = async (to: string) => {
      const r = await task('"Link valid for 1 hour" [code:lib/reset.dart:3]', to);
      return [...r.errors, ...r.warnings]
        .filter((e) => e.startsWith('code') || e.startsWith('citation'))
        .map((e) => e.replace(/^(\S+) \S+ /, '$1 '));
    };
    expect(await code('"Link valid for 1 hour" [code:lib/reset.dart:1-3]')).toEqual([]);
    expect(await code('"Link valid for {hours} hour" [code:lib/reset.dart:3]')).toEqual([]);
    expect(await code('"Later text" [code:lib/reset.dart:3]')).toEqual([
      'code_text "Later text" is not within 5 lines of lib/reset.dart:3',
    ]);
    // Comments and identifiers are not what users see.
    expect(await code('"Link valid for 2 hours" [code:lib/reset.dart:3]')).toEqual([
      'code_text words the cited files don\'t have: "Link valid for 2 hours" (lib/reset.dart:3)',
    ]);
    expect(await code('[code:lib/reset.dart:900]')).toEqual([
      'code_line lib/reset.dart has 27 lines, not 900',
    ]);
    expect(await code('[code:lib/none.dart:1]')).toEqual([
      'code_line there is no file lib/none.dart',
    ]);
    expect(await code('[code:lib:1]')).toEqual(['code_line there is no file lib']);
    expect(await code('[code:/etc/hosts:1]')).toEqual(['code_line there is no file /etc/hosts']);
    for (const bad of [
      '[code:lib/reset.dart]',
      '[code:lib/reset.dart:3,5]',
      '[code:lib/reset.dart:5-3]',
      '[code:lib/reset.dart:0]',
    ])
      expect(await code(bad)).toEqual([`citation ${bad} is not a citation`]);
  });

  it('several facts in one ref, an unclosed ref', async () => {
    const r = await task(
      '[ref:screen.forgot_password]',
      '[ref:screen.forgot_password, screen.login]',
    );
    expect(r.errors[0]).toContain('citation');
    const open = await task('[ref:screen.forgot_password], fill', '[ref:screen.forgot_password');
    expect(open.errors[0]).toContain('citation');
  });

  it('bold text the artifacts know but the section never cites is a warning', async () => {
    const r = await task(
      'A new password.',
      'A new password. Not the **Settings** tab, nor **anything** else.',
    );
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([
      `uncited_text ${TASK}: UI text with no citation in this section: "Settings" (for example nav_section.settings)`,
    ]);
  });

  it('links that go nowhere', async () => {
    const link = async (to: string) => (await task('- Try again.', `- See ${to}.`)).errors;
    expect(await link('[x](sign_in.md)')).toEqual([
      `link ${TASK}:27: links to sign_in.md, which is not there`,
    ]);
    expect(await link('[x](kb.screen.login)')).toEqual([
      `link ${TASK}:27: links to kb.screen.login, which is an id, not a file`,
    ]);
    expect((await task('- Try again.', '- See [x](kb.screen.login).')).fixes[0]).toContain(
      '../screens/login.md',
    );
    expect(await link('[x](../screens/login.md#what-its-for)')).toEqual([]);
    expect(await link('[x](https://example.com/help)')).toEqual([]);
  });
});

describe('FAQs', () => {
  const faq = async (...changes: [string, string][]) =>
    (await check(edited(FAQ, ...changes))).errors;

  it('wrong frontmatter', async () => {
    const one = async (from: string, to: string) => (await faq([from, to])).join('\n');
    expect(await one('title: How do I reset my password?', 'title: Reset password')).toContain(
      'title: must end with "?"',
    );
    expect(await one('  - How do I reset my password?\n', '')).toContain('questions');
    expect(await one('kind: how_to', 'kind: guide')).toContain('kind: ');
    expect(await one('kind: how_to', 'kind: meaning')).toContain(
      'a meaning FAQ is taken from a concept, setting, permission, screen section, not from kb.task.reset_your_password',
    );
    expect(await one('id: faq.reset_your_password', 'id: faq.other')).toContain(
      'its id is faq.other',
    );
    expect(await one('from: kb.task.reset_your_password', 'from: kb.task.other')).toContain(
      'there is no section kb.task.other',
    );
    expect(await one('title: How do I', 'title: how do I')).toContain(
      'questions[0]: must be exactly the title',
    );
  });

  it('what its section does not have', async () => {
    expect(await faq(['[code:lib/reset.dart:3]', '[code:lib/reset.dart:5]'])).toEqual([
      `faq_from ${FAQ}:18: [code:lib/reset.dart:5] is not in its section ${TASK}`,
    ]);
    expect(
      await faq(
        [
          '**Forgot password?** [ref:action.login.forgot_password]',
          '**Sign in** [ref:action.login.submit]',
        ],
        ['grounded_in: [action.login.forgot_password]', 'grounded_in: [action.login.submit]'],
      ),
    ).toEqual([
      `faq_from ${FAQ}:16: [ref:action.login.submit] is not in its section ${TASK}`,
      `faq_from ${FAQ}:16: "Sign in" is not in its section ${TASK}`,
    ]);
    expect(
      await faq(['../../kb/tasks/reset_your_password.md', '../../kb/screens/login.md']),
    ).toEqual([expect.stringContaining(`doesn't link to its section ${TASK}`)]);
  });

  it('a section that has the line in a range', async () => {
    const files = edited(TASK, ['[code:lib/reset.dart:3]', '[code:lib/reset.dart:1-5]']);
    expect((await check(files)).errors).toEqual([]);
  });

  it('another heading; a long answer is fine (no word limit)', async () => {
    expect((await faq(['## Answer', '## Reply']))[0]).toContain('headings');
    const r = await check(edited(FAQ, ['You see', `${'word '.repeat(140)}. You see`]));
    expect(r.warnings).toEqual([]);
  });
});

describe('what passing must not hide', () => {
  it('a citation twice in a row', async () => {
    const ref = '[ref:action.login.forgot_password]';
    expect((await check(edited(TASK, [ref, `${ref} ${ref}`]))).errors).toEqual([
      `citation ${TASK}:18: ${ref} is written twice in a row`,
    ]);
  });

  it('something unknown with no open question', async () => {
    const said = async (text: string, open = '[]') =>
      (
        await check(
          edited(TASK, ['- Try again.', text], ['open_questions: []', `open_questions: ${open}`]),
        )
      ).errors;
    for (const text of ['Unknown: what it shows.', '- Unknown.', 'It may fail. Unknown whether.']) {
      expect(await said(text)).toEqual([expect.stringContaining(`open_questions ${TASK}:`)]);
      expect(await said(text, '[What it shows]')).toEqual([]);
    }
    for (const text of ['Tap "Unknown: x".', '**Unknown**', 'An Unknown person.', 'unknown: x'])
      expect(await said(text)).toEqual([]);
    const limits = edited('.helpwright/kb/limitations.md', [
      '## Unknowns\n\nNone.',
      '## Unknowns\n\n- Unknown: x.',
    ]);
    expect((await check(limits)).errors).toEqual([]);
  });

  it('a text cited to the code that is a fact found there', async () => {
    const at = (file: string, line: number) =>
      example((a) => {
        const m = a.nodes.find((n) => n.id === 'message.login.invalid_credentials');
        if (m?.kind === 'message') m.source = { ...m.source, file, line };
      });
    const files = edited(TASK, [
      '- Try again.',
      '- You see "Wrong email or password" [code:lib/reset.dart:27].',
    ]);
    files['lib/reset.dart'] = (files['lib/reset.dart'] ?? '').replace(
      'Later text',
      'Wrong email or password',
    );
    const known = async (file: string, line: number) =>
      (await check(files, at(file, line))).warnings;
    expect(await known('lib/reset.dart', 25)).toEqual([
      expect.stringContaining(
        `known_fact ${TASK}: texts cited to the code that the artifacts have: "Wrong email or password" (message.login.invalid_credentials)`,
      ),
    ]);
    expect(await known('lib/reset.dart', 3)).toEqual([]);
    expect(await known('lib/other.dart', 27)).toEqual([]);
  });
});

describe('coverage', () => {
  const without = () =>
    edited(
      '.helpwright/kb/limitations.md',
      ['[permission.ios.camera]', '[]'],
      [' [ref:permission.ios.camera]', ''],
    );

  it('names what no section covers', async () => {
    const r = await check(without());
    expect(r.errors).toEqual([
      'coverage .helpwright/kb: the permission NSCameraUsageDescription permission.ios.camera is in no section',
    ]);
  });

  it('accepts what the report lists as left out, only under that heading', async () => {
    const files = without();
    files[REPORT] = '# Report\n\n## For the reviewer\n\npermission.ios.camera\n';
    expect((await check(files)).errors).toHaveLength(1);
    files[REPORT] =
      '# Report\n\n## Left out of the manual\n\n- `permission.ios.camera`: only a test page uses it.\n\n## Tokens\n';
    const r = await check(files);
    expect(r.errors).toEqual([]);
    expect(r.data.coverage).toContainEqual({
      kind: 'permissions',
      total: 1,
      covered: 0,
      left_out: 1,
    });
  });

  it('an error with no known text is a warning', async () => {
    const files = edited(
      '.helpwright/kb/screens/login.md',
      [
        ' If it fails you see "Wrong email or password" [ref:message.login.invalid_credentials].',
        '',
      ],
      [', message.login.invalid_credentials', ''],
    );
    expect((await check(files)).errors).toEqual([
      'coverage .helpwright/kb: the error "Wrong email or password" message.login.invalid_credentials is in no section',
    ]);
    const r = await check(
      files,
      example((a) => {
        const m = a.nodes.find((n) => n.id === 'message.login.invalid_credentials');
        if (m?.kind === 'message') m.text = null;
      }),
    );
    expect(r.errors).toEqual([]);
    expect(r.warnings).toHaveLength(1);
  });
});

describe('FAQ topics', () => {
  const open = async (files: Record<string, string>) =>
    (await check(files)).warnings.filter((w) => w.startsWith('faq_coverage'));
  // The one FAQ taken from the navigation section instead: the task has none.
  const fromNavigation = () =>
    edited(
      FAQ,
      ['kb.task.reset_your_password', 'kb.navigation'],
      ['[action.login.forgot_password]', '[nav_section.settings]'],
      [
        '1. On the sign-in screen, tap **Forgot password?** [ref:action.login.forgot_password].\n\nYou see "Link valid for 1 hour" [code:lib/reset.dart:3]. More is in [Reset your password](../../kb/tasks/reset_your_password.md).',
        'The **Settings** tab [ref:nav_section.settings]. More is in [Moving around](../../kb/navigation.md).',
      ],
    );

  it('a task with no FAQ taken from it is named, unless the report says why', async () => {
    const files = fromNavigation();
    expect(await open(files)).toEqual([`faq_coverage ${TASK}: no FAQ is taken from this task`]);
    files[REPORT] = '# Report\n\n## For the reviewer\n\n- kb.task.reset_your_password: why\n';
    expect(await open(files)).toHaveLength(1);
    files[REPORT] =
      '# Report\n\n## FAQs you skipped\n\n- kb.task.reset_your_password: shown on screen\n';
    expect(await open(files)).toEqual([]);
  });

  it('not every question a section lists needs a FAQ, and other section types need none', async () => {
    const more = edited(TASK, [
      '["How do I reset my password?"]',
      '["How do I reset my password?", "Can I reset it twice?"]',
    ]);
    expect(await open(more)).toEqual([]);
    const about = (path: string) => edited(path, ['questions: []', 'questions: ["What is it?"]']);
    for (const p of [
      '.helpwright/kb/navigation.md',
      '.helpwright/kb/screens/login.md',
      '.helpwright/kb/overview.md',
    ])
      expect(await open(about(p))).toEqual([]);
  });

  it('wait until there are FAQs', async () => {
    const none = Object.fromEntries(
      Object.entries(goodFiles()).filter(([p]) => p !== FAQ && p !== REPORT),
    );
    expect(await open(none)).toEqual([]);
  });

  it('a how-to may come from navigation', async () => {
    const files = edited(
      FAQ,
      ['kb.task.reset_your_password', 'kb.navigation'],
      ['[action.login.forgot_password]', '[nav_section.settings]'],
      [
        '1. On the sign-in screen, tap **Forgot password?** [ref:action.login.forgot_password].\n\nYou see "Link valid for 1 hour" [code:lib/reset.dart:3]. More is in [Reset your password](../../kb/tasks/reset_your_password.md).',
        'The **Settings** tab [ref:nav_section.settings]. More is in [Moving around](../../kb/navigation.md).',
      ],
    );
    expect((await check(files)).errors).toEqual([]);
  });
});

describe('comparing texts', () => {
  it('matches placeholders and ICU branches', () => {
    expect(matchesText('Hello  world', 'Hello\nworld')).toBe(true);
    expect(matchesText('Delete {name}?', 'Delete {name}?')).toBe(true);
    expect(matchesText('Delete the trip?', 'Delete {name}?')).toBe(true);
    expect(matchesText('Delete (it)', 'Delete {name}?')).toBe(false);
    const icu = '{n, plural, =0{No items} one{# item} other{# items in {place}}}';
    for (const t of ['No items', '{count} items in your cart', icu])
      expect(matchesText(t, icu)).toBe(true);
    expect(matchesText('items', icu)).toBe(false);
    expect(matchesText('a', '{n, plural, one{broken')).toBe(false);
  });

  it('takes a part of a text as a quote only when it is long enough', () => {
    expect(quotesPart('to take photos', 'Needed to take photos of you')).toBe(true);
    expect(quotesPart('…to take photos', 'Needed to take photos of you')).toBe(true);
    expect(quotesPart('photos', 'Needed to take photos of you')).toBe(false);
    expect(quotesPart('有小概率触发风控', '使用需获取，有小概率触发风控导致退出')).toBe(true);
    expect(quotesPart('使用', '使用需获取')).toBe(false);
  });

  it('reads Dart literals: adjacent, raw, multi-line, escaped, with values inside', () => {
    const texts = (code: string) => dartLiterals(code).map((l) => [l.text, l.line, l.end]);
    expect(texts("a('x' \n 'y'); // 'no'\nb(\"it's\"); /* 'no' */")).toEqual([
      ['xy', 1, 2],
      ["it's", 3, 3],
    ]);
    expect(texts(String.raw`f(r'\d $x', 'a\'b $name!')`)).toEqual([
      [String.raw`\d $x`, 1, 1],
      ["a'b {}!", 1, 1],
    ]);
    expect(texts("'a ${b ? 'c' : {'d': 1}['d']} e'")).toEqual([
      ['c', 1, 1],
      ['d', 1, 1],
      ['d', 1, 1],
      ['a {} e', 1, 1],
    ]);
    expect(texts("'''one\ntwo''' ")).toEqual([['one\ntwo', 1, 2]]);
    expect(texts("bad('open\nnext('ok'")).toEqual([
      ['open', 1, 1],
      ['ok', 2, 2],
    ]);
    expect(texts("'${")).toEqual([['{}', 1, 1]]);
    expect(texts('')).toEqual([]);
  });

  it('finds a text near the line, elsewhere or nowhere', () => {
    const lits = dartLiterals("a('SAVE');\n\n\n\n\n\n\n\n\nb('Save all', saveKey: 'save_key');");
    expect(findInCode(lits, 'Save', 1, 1)).toEqual({ at: 'near' });
    expect(findInCode(lits, 'Save', 4, 4)).toEqual({ at: 'near' });
    expect(findInCode(lits, 'Save all', 1, 1)).toEqual({ at: 'line', line: 10 });
    expect(findInCode(lits, 'key', 1, 1)).toEqual({ at: 'none' });
    expect(findInCode(lits, '+', 1, 1)).toEqual({ at: 'near' });
  });

  it('reads the text right before a citation', () => {
    const body =
      '**A** and **B** [ref:x.y], "a" or "b c" [code:l.dart:2], plain [ref:x.z], 2" [ref:x.q] **Orders** list tab [ref:x.o] **No** more than two [ref:x.n] **un\\*it** [ref:x.w]';
    expect(parseCitations(body).citations.map((c) => [c.text, c.quoted])).toEqual([
      ['B', false],
      ['b c', true],
      [null, false],
      [null, false],
      ['Orders', false],
      [null, false],
      ['un*it', false],
    ]);
  });

  it('keeps line numbers in a document', () => {
    const d = parseMarkdown('a.md', '---\nid: x\n---\n\n## H\n[ref:a.b]');
    expect([d.bodyLine, d.keys, d.problem]).toEqual([4, ['id'], null]);
    expect(parseMarkdown('a.md', '---\n---\n').problem).toContain('not a list of keys');
    expect(parseMarkdown('a.md', '').problem).toContain('no frontmatter');
  });
});
