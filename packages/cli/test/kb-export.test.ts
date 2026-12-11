/** `helpwright export` with no FAQs yet: the KB as `kb.md` and `kb.docx` for support platforms. */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseMarkdown } from '../src/kb/documents.ts';
import { docx } from '../src/kb/docx.ts';
import { exportKb, ordered } from '../src/kb/kb-export.ts';
import { ExitCode, type Envelope } from '../src/output.ts';
import { tempDir } from './fake-project.ts';
import { FAQ, TASK, goodFiles, runIn, unzip, writeProject } from './kb-fixture.ts';

const OUT = '.helpwright/export/support';
const MD = `${OUT}/kb.md`;
const DOCX = `${OUT}/kb.docx`;

let dir: string;
/** The manual, before any FAQ is written. */
const kbOnly = () =>
  Object.fromEntries(Object.entries(goodFiles()).filter(([path]) => path !== FAQ));
beforeEach(() => {
  dir = tempDir();
  writeProject(dir, kbOnly());
});
afterEach(() => {
  rmSync(dir, { recursive: true });
});

const read = (path: string) => readFileSync(join(dir, path), 'utf8');
const edit = (path: string, from: string | RegExp, to: string) => {
  const before = read(path);
  const after = before.replace(from, to);
  if (after === before) throw new Error(`no ${String(from)} in ${path}`);
  writeFileSync(join(dir, path), after);
};
async function json(...argv: string[]) {
  const r = await runIn(dir, [...argv, '--json']);
  return { code: r.code, ...(JSON.parse(r.stdout) as Envelope) };
}
const codes = (e: Envelope) => e.errors.map((x) => x.code);

/** GitHub's anchors for a Markdown text's headings. */
function anchors(markdown: string): Set<string> {
  const seen = new Map<string, number>();
  const out = new Set<string>();
  for (const m of markdown.matchAll(/^#{1,6}[ \t]+(.+?)[ \t]*$/gm)) {
    const base = (m[1] ?? '')
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
      .trim()
      .replace(/\s/g, '-');
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    out.add(n ? `${base}-${n}` : base);
  }
  return out;
}

describe('helpwright export, the KB', () => {
  it('writes the manual as users read it, in kb.md and kb.docx', async () => {
    const e = await json('export');
    expect(e.code).toBe(ExitCode.ok);
    expect(e.data).toMatchObject({ faq: null });
    expect((e.data as { kb: unknown }).kb).toMatchObject({
      files: [MD, DOCX],
      written: [MD, DOCX],
      sections: [
        'kb.overview',
        'kb.navigation',
        'kb.screen.login',
        'kb.task.reset_your_password',
        'kb.setting.receipts',
        'kb.limitations',
      ],
      left_out: [{ id: 'kb.limitations', text: 'its Unknowns' }],
    });
    expect(e.warnings.map((w) => w.code)).toEqual(['not_committed']);
    const md = read(MD);
    expect(md.split('\n## Moving around')[0]).toBe(
      [
        '# shoply user manual',
        'App version 2.4.0',
        '---',
        '## Contents',
        [
          '- **Start here:** [Overview](#overview) · [Moving around](#moving-around)',
          '- **More:** [Sign in](#sign-in) · [Reset your password](#reset-your-password) · [Scan receipts](#scan-receipts)',
          '- **Limits:** [Limitations](#limitations)',
        ].join('\n'),
        '---',
        '## Overview',
        'About this.',
        '### What the app is for',
        'Shopping.',
        '### Main areas',
        '- Your account ([Sign in](#sign-in)).',
        '---\n',
      ].join('\n\n'),
    );
    expect(md).not.toMatch(/\[(?:ref|code):|grounded_in|status:|\.md\)/);
    expect(md).toContain('1. On the sign-in screen, tap **Forgot password?**.');
    expect(md).toContain('### Questions this answers\n\n- How do I reset my password?');
    expect(md).toContain('**扫描收据**');
    expect(md).toContain('To [Reset your password](#reset-your-password).');
    expect(md).not.toContain('Unknowns');
    expect(md).toContain('### Not reachable');
    const targets = [...md.matchAll(/\]\(#([^)]+)\)/g)].map((m) => m[1]);
    expect(targets.length).toBeGreaterThan(0);
    for (const t of targets) expect(anchors(md)).toContain(t);
  });

  it('writes a Word document with the same sections, links and steps', async () => {
    await runIn(dir, ['export']);
    const parts = unzip(readFileSync(join(dir, DOCX)));
    expect([...parts.keys()]).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'docProps/core.xml',
      'word/document.xml',
      'word/styles.xml',
      'word/numbering.xml',
      'word/_rels/document.xml.rels',
    ]);
    const doc = parts.get('word/document.xml') ?? '';
    expect(doc.match(/w:val="Title"/g)).toHaveLength(1);
    expect(doc.match(/w:val="Heading1"/g)).toHaveLength(7);
    expect(doc).toContain(
      '<w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t xml:space="preserve">Steps</w:t>',
    );
    const marks = new Set(
      [...doc.matchAll(/w:bookmarkStart w:id="\d+" w:name="([^"]+)"/g)].map((m) => m[1]),
    );
    expect(marks.size).toBe(6);
    const links = [...doc.matchAll(/w:hyperlink w:anchor="([^"]+)"/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) expect(marks).toContain(l);
    expect(doc).toContain('<w:t xml:space="preserve">1.</w:t><w:tab/>');
    expect(doc).toContain('<w:b/></w:rPr><w:t xml:space="preserve">扫描收据</w:t>');
    expect(doc).not.toMatch(/\[ref:|\*\*/);
    expect(parts.get('docProps/core.xml')).toContain('<dc:title>shoply user manual</dc:title>');
    expect(parts.get('word/styles.xml')).toContain('<w:lang w:val="en"/>');
  });

  it('leaves out "Unknown" notes, and a heading nothing is left under', async () => {
    edit(TASK, 'open_questions: []', 'open_questions: [whether it works offline]');
    edit(TASK, '## Steps', '## Before you start\n\nUnknown: whether it works offline.\n\n## Steps');
    edit(TASK, 'A new password.', 'A new password. Unknown whether it works offline.');
    const e = await json('export');
    expect(e.code).toBe(ExitCode.ok);
    expect((e.data as { kb: unknown }).kb).toMatchObject({
      left_out: [
        { id: 'kb.task.reset_your_password', text: 'Unknown whether it works offline.' },
        { id: 'kb.task.reset_your_password', text: 'Unknown: whether it works offline.' },
        { id: 'kb.limitations', text: 'its Unknowns' },
      ],
    });
    const md = read(MD);
    expect(md).not.toMatch(/Unknown|Before you start|open_questions/);
    expect(md).toContain('### Goal\n\nA new password.\n\n### Steps');
  });

  it('keeps links to the web; a link to a file users lack keeps only its words', async () => {
    edit(
      TASK,
      'Try again.',
      'Try again ([report](../_report.md), [help](https://example.com/help)).',
    );
    await runIn(dir, ['export']);
    const md = read(MD);
    expect(md).toContain('Try again (report, [help](https://example.com/help)).');
    const doc = unzip(readFileSync(join(dir, DOCX))).get('word/document.xml') ?? '';
    expect(doc).toContain('<w:hyperlink r:id="rId3" w:history="1">');
  });

  it('is the same bytes for the same KB, wherever it is', async () => {
    await runIn(dir, ['export']);
    const [md, word] = [read(MD), readFileSync(join(dir, DOCX))];
    const again = await runIn(dir, ['export']);
    expect(again.stdout).toContain(`No change in ${MD} and ${DOCX}: 6 sections (en)`);
    expect(again.stdout).toContain('No FAQs yet: only the KB is exported.');
    expect(read(MD)).toBe(md);
    expect(readFileSync(join(dir, DOCX)).equals(word)).toBe(true);
    const other = tempDir();
    writeProject(other, kbOnly());
    await runIn(other, ['export']);
    expect(readFileSync(join(other, DOCX)).equals(word)).toBe(true);
    rmSync(other, { recursive: true });
  });

  it('dates the files by the commit of the KB and artifacts, not by today', async () => {
    const git = (...args: string[]) =>
      execFileSync('git', args, {
        cwd: dir,
        env: {
          ...process.env,
          GIT_AUTHOR_DATE: '2026-11-30T12:00:00Z',
          GIT_COMMITTER_DATE: '2026-11-30T12:00:00Z',
        },
        stdio: 'ignore',
      });
    git('init', '-q');
    git('add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'docs');
    const e = await json('export');
    expect(e.warnings).toEqual([]);
    expect(read(MD).split('\n')[2]).toBe(
      "App version 2.4.0 · written from the app's code of 2026-11-30",
    );
  });

  it('--support-out: another folder, other files there left alone; not a file', async () => {
    mkdirSync(join(dir, 'help'));
    writeFileSync(join(dir, 'help/notes.txt'), 'mine');
    const r = await runIn(dir, ['export', '--support-out', 'help']);
    expect(r.code).toBe(ExitCode.ok);
    expect(existsSync(join(dir, 'help/kb.md'))).toBe(true);
    expect(read('help/notes.txt')).toBe('mine');
    const e = await json('export', '--support-out', 'help/notes.txt');
    expect(codes(e)).toEqual(['bad_out']);
  });

  it('refuses a KB that fails validate, and says what to fix', async () => {
    edit(TASK, '[ref:action.forgot_password.send]', '[ref:action.forgot_password.nope]');
    const e = await json('export');
    expect([e.code, codes(e)]).toEqual([ExitCode.error, ['kb_invalid']]);
    expect(e.errors[0]?.message).toContain('action.forgot_password.nope');
    expect(existsSync(join(dir, MD))).toBe(false);
  });

  it('refuses with no KB, with a scan older than the app, and with arguments', async () => {
    writeFileSync(join(dir, 'pubspec.yaml'), 'name: shoply\nversion: 2.5.0\n');
    expect(codes(await json('export'))).toEqual(['scan_outdated']);
    rmSync(join(dir, 'pubspec.yaml'));
    rmSync(join(dir, '.helpwright/kb'), { recursive: true });
    expect(codes(await json('export'))).toEqual(['no_kb']);
    for (const args of [['kb'], ['faq'], ['pdf']])
      expect(codes(await json('export', ...args))).toEqual(['usage']);
  });
});

describe('the KB export', () => {
  const section = (id: string, area?: string, body = '## Goal\n\nX.\n') =>
    parseMarkdown(
      `.helpwright/kb/${id.split('.')[1]}s/${id.split('.')[2] ?? ''}.md`,
      `---\nid: ${id}\ntype: ${id.split('.')[1]}\ntitle: ${id}\nsummary: S.\n${area ? `area: ${area}\n` : ''}questions: []\ngrounded_in: []\nopen_questions: []\nstatus: draft\n---\n\n${body}`,
    );

  it("orders by the links in the overview's main areas, then by area name, type and id", () => {
    const overview = parseMarkdown(
      '.helpwright/kb/overview.md',
      '---\nid: kb.overview\ntype: overview\ntitle: O\nsummary: S.\nquestions: []\ngrounded_in: []\nopen_questions: []\nstatus: draft\n---\n\n## What the app is for\n\nGifts [first](screens/gifts.md).\n\n## Main areas\n\n- Wallet: [Pay](tasks/pay.md).\n- Gifts: [Send](tasks/send.md), [Gifts](screens/gifts.md).\n- Help, by mail.\n',
    );
    const docs = [
      section('kb.task.send', 'Gifts'),
      section('kb.limitations'),
      section('kb.screen.gifts', 'Gifts'),
      section('kb.task.other'),
      section('kb.task.pay', 'Wallet'),
      section('kb.concept.zebra', 'Zoo'),
      section('kb.concept.mail', 'Help'),
      overview,
    ];
    expect(ordered(docs).map((d) => (d.meta as { id: string }).id)).toEqual([
      'kb.overview',
      'kb.task.pay',
      'kb.task.send',
      'kb.screen.gifts',
      'kb.concept.mail',
      'kb.concept.zebra',
      'kb.task.other',
      'kb.limitations',
    ]);
  });

  it('numbers headings that repeat as a Markdown viewer does', () => {
    const { markdown } = exportKb([section('kb.task.steps'), section('kb.task.goal')], {
      app: 'a',
      version: null,
      date: '2026-12-01',
      locale: 'de',
    });
    expect(markdown.split('\n').slice(0, 3)).toEqual([
      '# a user manual',
      '',
      "Written from the app's code of 2026-12-01",
    ]);
    expect(anchors(markdown)).toEqual(
      new Set(['a-user-manual', 'contents', 'kbtaskgoal', 'goal', 'kbtasksteps', 'goal-1']),
    );
  });

  it('keeps text that looks like markup as text in the Word document', () => {
    const body =
      '## Goal\n\nType <b>&"x" and **bold** *italic* \\*not\\*.\n\n- one\n  - two\n\n3. third\n4. fourth\n';
    const { docx: file } = exportKb([section('kb.task.x', undefined, body)], {
      app: 'a',
      version: '1.0.0',
      date: null,
      locale: 'ar',
    });
    const parts = unzip(file);
    const doc = parts.get('word/document.xml') ?? '';
    expect(doc).toContain('Type &lt;b&gt;&amp;&quot;x&quot; and ');
    expect(doc).toContain('<w:i/></w:rPr><w:t xml:space="preserve">italic</w:t>');
    expect(doc).toContain('*not*');
    expect(doc).toContain('<w:ilvl w:val="1"/>');
    expect(doc).toContain('<w:t xml:space="preserve">3.</w:t>');
    expect(doc).toContain('<w:t xml:space="preserve">4.</w:t>');
    expect(parts.get('word/styles.xml')).toContain('<w:bidi/>');
  });

  it('writes an empty Markdown text as a valid document', () => {
    const parts = unzip(docx('', { title: 't', locale: 'en', bookmarks: new Map() }));
    expect(parts.get('word/document.xml')).toContain('<w:body><w:sectPr>');
  });
});
