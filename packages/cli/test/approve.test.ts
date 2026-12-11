/**
 * `helpwright approve` records what a person approved and notices when it is no longer
 * that; `helpwright export` writes what the app's users read, refusing while one waits.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContentLock, FaqExport, type Artifacts } from '@helpwright/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { artifactFiles, writeFiles } from '../src/artifacts/files.ts';
import { fileHash, lockText, readFullLock, toLock } from '../src/kb/approval.ts';
import { parseMarkdown } from '../src/kb/documents.ts';
import {
  developerWords,
  placeholders,
  onlyPoints,
  renderAnswer,
  sentences,
  withoutCitations,
} from '../src/kb/render.ts';
import { linesHash, sameCode } from '../src/kb/source.ts';
import { ExitCode, type Envelope } from '../src/output.ts';
import { tempDir } from './fake-project.ts';
import { FAQ, TASK, example, goodFiles, runIn, unzip, writeProject } from './kb-fixture.ts';

const LOCK = '.helpwright/content.lock';
const OUT = '.helpwright/export/faq.json';
const KB_MD = '.helpwright/export/support/kb.md';
const KB_DOCX = '.helpwright/export/support/kb.docx';
const FAQ_MD = '.helpwright/export/support/faq.md';
const FAQ_DOCX = '.helpwright/export/support/faq.docx';
const ID = 'faq.reset_your_password';
/** A second FAQ, with no claim from the code; it links to the first. */
const RECEIPT = '.helpwright/content/faq/a_receipt.md';
const receipt = `---
id: faq.a_receipt
type: faq
kind: meaning
title: What does scanning a receipt do?
questions:
  - What does scanning a receipt do?
  - What is it for?
from: kb.setting.receipts
grounded_in: [action.settings.scan]
status: draft
---

## Answer

**扫描收据** [ref:action.settings.scan] reads a receipt. If you can't sign in, see [How do I reset my password?](reset_your_password.md). More is in [Scan receipts](../../kb/settings/receipts.md).
`;

let dir: string;
beforeEach(() => {
  dir = tempDir();
  writeProject(dir, { ...goodFiles(), [RECEIPT]: receipt });
});
afterEach(() => {
  rmSync(dir, { recursive: true });
});

const read = (path: string) => readFileSync(join(dir, path), 'utf8');
const edit = (path: string, from: string | RegExp, to: string) => {
  const before = read(path);
  const after = before.replace(from, () => to);
  expect(after).not.toBe(before);
  writeFileSync(join(dir, path), after);
};
const rescan = (change: (a: Artifacts) => void) =>
  writeFiles(join(dir, '.helpwright/artifacts'), artifactFiles(example(change)));
const yes = () => Promise.resolve('yes');
const approve = (...args: string[]) => runIn(dir, ['approve', ...args], yes);
const lock = () => ContentLock.parse(JSON.parse(read(LOCK))).faqs;

async function json(...argv: string[]) {
  const r = await runIn(dir, [...argv, '--json'], yes);
  return { code: r.code, ...(JSON.parse(r.stdout) as Envelope) };
}
const codes = (e: Envelope) => e.errors.map((x) => x.code);
interface Waiting {
  id: string;
  state: string;
  reasons: string[];
  check: string[];
  errors: { code: string }[];
  answer: string;
}
const list = async () => (await json('approve')).data as { waiting: Waiting[]; approved: string[] };
const states = async () => {
  const { waiting, approved } = await list();
  return Object.fromEntries([
    ...waiting.map((w) => [w.id, w.state] as const),
    ...approved.map((id) => [id, 'approved'] as const),
  ]);
};

describe('helpwright approve --yes', () => {
  const noTerminal = (...args: string[]) => runIn(dir, ['approve', ...args, '--json']);
  const parsed = async (...args: string[]) => {
    const r = await noTerminal(...args);
    return { code: r.code, ...(JSON.parse(r.stdout) as Envelope) };
  };

  it('refuses without a terminal and names --yes', async () => {
    const r = await parsed('--all');
    expect(r.code).not.toBe(0);
    expect(r.errors[0]).toMatchObject({
      code: 'not_interactive',
      fix: expect.stringContaining('helpwright approve --all --yes') as string,
    });
    expect(existsSync(join(dir, LOCK))).toBe(false);
  });

  it('approves everything with --all --yes, asking nothing', async () => {
    const r = await parsed('--all', '--yes');
    expect(r.code).toBe(0);
    expect(Object.keys(lock()).sort()).toEqual(['faq.a_receipt', ID]);
    expect(await states()).toEqual({ [ID]: 'approved', 'faq.a_receipt': 'approved' });
  });

  it('approves only the ids it names', async () => {
    expect((await parsed(ID, '--yes')).code).toBe(0);
    expect(await states()).toEqual({ [ID]: 'approved', 'faq.a_receipt': 'draft' });
  });

  it('writes the same lock as a typed yes', async () => {
    await approve('--all');
    const typed = read(LOCK);
    rmSync(join(dir, LOCK));
    await parsed('--all', '--yes');
    expect(read(LOCK)).toBe(typed);
  });

  it('needs ids or --all', async () => {
    const r = await parsed('--yes');
    expect(r.code).toBe(ExitCode.error);
    expect(codes(r)).toEqual(['usage']);
    expect(existsSync(join(dir, LOCK))).toBe(false);
  });
});

describe('helpwright approve with no ids', () => {
  it('lists what waits, what rests on the code first, and what to check', async () => {
    const r = await runIn(dir, ['approve']);
    expect(r).toEqual({
      code: 0,
      stderr: '',
      stdout: `── ${ID} (draft)  ${FAQ}
How do I reset my password?
  check: from the code, not from a fact: lib/reset.dart:3

── faq.a_receipt (draft)  ${RECEIPT}
What does scanning a receipt do?
  check: users won't get "If you can't sign in, see [How do I reset my password?](reset_your_password.md).": a sentence with a link is left out

0 of 2 FAQs approved, 2 waiting (0 with errors)
Docs version: none yet
To approve them, in a terminal: helpwright approve <id>... | --all
`,
    });
    expect(await runIn(dir, ['approve'])).toEqual(r);
    expect(existsSync(join(dir, LOCK))).toBe(false);
  });

  it('names errors, open questions and unread labels; a broken file is listed too', async () => {
    rescan((a) => {
      const n = a.nodes.find((x) => x.id === 'action.login.forgot_password');
      if (n?.kind !== 'action' || !n.label) throw new Error('no label');
      n.unresolved = [
        { part: 'label', reason: 'runtime_value', symbol: 'x', candidates: [n.label] },
      ] as never;
      n.label = null;
    });
    edit(TASK, 'open_questions: []', 'open_questions: [How long does it take]');
    edit(RECEIPT, 'kind: meaning', 'kind: guide');
    const { waiting } = await list();
    expect(waiting.map((w) => [w.id, w.errors.map((e) => e.code)])).toEqual([
      [ID, []],
      ['faq.a_receipt', ['frontmatter']],
    ]);
    expect(waiting[0]?.check).toEqual([
      'from the code, not from a fact: lib/reset.dart:3',
      '16: "Forgot password?" may be the label of action.login.forgot_password: the scan couldn\'t read it',
      'its section leaves open: How long does it take',
    ]);
    expect((await runIn(dir, ['approve'])).stdout).toContain('1 error: run helpwright validate');
  });

  it('needs FAQs and a KB', async () => {
    rmSync(join(dir, '.helpwright/content'), { recursive: true });
    expect(codes(await json('approve'))).toEqual(['no_faqs']);
    // No FAQs yet: the KB alone is exported.
    expect((await json('export')).data).toMatchObject({ faq: null });
    rmSync(join(dir, '.helpwright/kb'), { recursive: true });
    expect(codes(await json('approve'))).toEqual(['no_kb']);
  });
});

describe('approving', () => {
  it('asks in a terminal, and refuses without one unless --yes', async () => {
    for (const args of [[ID], ['--all'], ['--all', '--json']]) {
      const r = await runIn(dir, ['approve', ...args]);
      expect(r.code).toBe(ExitCode.error);
      expect(r.stdout + r.stderr).toContain('asks for a typed yes');
    }
    expect(existsSync(join(dir, LOCK))).toBe(false);
    expect(read(FAQ)).toBe(goodFiles()[FAQ]);
  });

  it('shows each FAQ as users read it, and does nothing unless they type yes', async () => {
    for (const typed of ['', 'y', 'no']) {
      const r = await runIn(dir, ['approve', ID], () => Promise.resolve(typed));
      expect([r.code, r.stdout]).toEqual([0, 'Nothing approved.\n']);
      expect(r.stderr).toContain(
        '1. On the sign-in screen, tap **Forgot password?**.\n\nYou see "Link valid for 1 hour".\n\n  check: from',
      );
      expect(r.stderr).not.toMatch(/\[ref:|\[code:|a_receipt/);
    }
    expect(existsSync(join(dir, LOCK))).toBe(false);
  });

  it('changes only the status, and records what the FAQ and its section rest on', async () => {
    const asked: string[] = [];
    const r = await runIn(dir, ['approve', 'reset_your_password'], (q) => {
      asked.push(q);
      return Promise.resolve(' Yes ');
    });
    expect(asked).toEqual(['Approve 1 FAQ as docs 2.4.0 r1? Type yes: ']);
    expect(r.stdout).toBe(
      'Approved 1 FAQ. Docs version: 2.4.0 r1. Tell your agent, or run: helpwright export\n',
    );
    const before = goodFiles()[FAQ] ?? '';
    expect(read(FAQ)).toBe(before.replace('status: draft', 'status: approved'));
    expect(read(RECEIPT)).toBe(receipt);

    const entry = lock()[ID];
    const hashOf = (id: string) => example().nodes.find((n) => n.id === id)?.hash;
    expect(Object.keys(lock())).toEqual([ID]);
    expect(entry?.file).toBe(fileHash(read(FAQ)));
    // Only what the FAQ cites itself, not its section's other facts.
    expect(entry?.facts).toEqual(
      ['action.login.forgot_password'].map((ref) => ({ ref, ...hashOf(ref) })),
    );
    // The cited line 3 and the 5 around it, as far as the file goes.
    const lines = read('lib/reset.dart').split('\n');
    expect(entry?.code).toEqual([
      { file: 'lib/reset.dart', line: 1, end: 8, hash: linesHash(lines, 1, 8) },
    ]);
    expect(read(LOCK)).toBe(lockText(readFullLock(dir)));
    expect((await json('validate')).errors).toEqual([]);
    expect(await states()).toEqual({ 'faq.a_receipt': 'draft', [ID]: 'approved' });
  });

  it('all at once, again, and one by one: the same file but for the revision', async () => {
    expect((await approve('--all')).stdout).toContain('Approved 2 FAQs');
    const all = read(LOCK);
    expect((await approve('--all')).stdout).toBe('Already approved, nothing to do.\n');
    expect((await approve(ID)).stdout).toBe('Already approved, nothing to do.\n');
    expect(read(LOCK)).toBe(all);
    writeProject(dir, { ...goodFiles(), [RECEIPT]: receipt });
    rmSync(join(dir, LOCK));
    await approve('a_receipt');
    await approve(ID, ID);
    // Two approvals that each changed what is approved: r2, where one at once is r1.
    expect(read(LOCK)).toBe(all.replace('"docs_revision": 1', '"docs_revision": 2'));
  });

  it('keeps line ends, a byte order mark and comments; line ends are not an edit', async () => {
    const windows = `\u{FEFF}${read(FAQ)
      .replace('status: draft', 'status: "draft" # mine')
      .replaceAll('\n', '\r\n')}`;
    writeFileSync(join(dir, FAQ), windows);
    await approve(ID);
    expect(read(FAQ)).toBe(windows.replace('"draft"', 'approved'));
    writeFileSync(join(dir, FAQ), read(FAQ).slice(1).replaceAll('\r\n', '\n'));
    expect((await states())[ID]).toBe('approved');
  });

  it('refuses a FAQ with an error in it or in its section; --all approves the rest', async () => {
    edit(TASK, '[ref:screen.forgot_password]', '[ref:screen.nope]');
    const one = await json('approve', ID, 'a_receipt');
    expect([one.code, codes(one)[0]]).toEqual([ExitCode.validationFailed, 'unknown_ref']);
    expect(existsSync(join(dir, LOCK))).toBe(false);
    const all = await json('approve', '--all');
    expect([all.code, all.data]).toEqual([
      ExitCode.validationFailed,
      { approved: ['faq.a_receipt'], blocked: [ID], baseline: [], docs_version: '2.4.0 r1' },
    ]);
    expect(Object.keys(lock())).toEqual(['faq.a_receipt']);
    expect((await approve('--all')).stdout).toBe('No FAQ can be approved.\n');
  });

  it('refuses wrong arguments', async () => {
    expect(codes(await json('approve', 'faq.nope'))).toEqual(['unknown_faq']);
    expect(codes(await json('approve', ID, '--all'))).toEqual(['usage']);
  });

  it('refuses a file that changed while the person was reading', async () => {
    const r = await runIn(dir, ['approve', '--all'], () => {
      edit(FAQ, 'You see', 'Then you see');
      return yes();
    });
    expect([r.code, r.stderr]).toEqual([1, expect.stringContaining('was changed while you were')]);
    expect(existsSync(join(dir, LOCK))).toBe(false);
    expect(read(RECEIPT)).toBe(receipt);
  });

  it('forgets FAQs that are gone', async () => {
    await approve('--all');
    rmSync(join(dir, RECEIPT));
    edit(FAQ, 'I forgot my password', 'I lost my password');
    await approve(ID);
    expect(Object.keys(lock())).toEqual([ID]);
  });

  it('stops at a lock a newer Helpwright wrote, and reads the beta’s', async () => {
    await approve(ID);
    const now = read(LOCK);
    writeFileSync(join(dir, LOCK), now.replace('"schema_version": 1', '"schema_version": 2'));
    const e = await json('approve');
    expect(codes(e)).toEqual(['newer_format']);
    expect(e.errors[0]?.message).toBe(
      '.helpwright/content.lock was written by a newer helpwright (format 2; this one reads up to 1).',
    );
    writeFileSync(join(dir, LOCK), now.replace('"schema_version": 1', '"schema_version": 0'));
    expect((await states())[ID]).toBe('approved');
  });

  it('stops at a lock it cannot read', async () => {
    for (const bad of ['{', '{"schema_version":0}', '<<<<<<< HEAD\n']) {
      writeFileSync(join(dir, LOCK), bad);
      for (const argv of [['approve'], ['validate'], ['validate', '--fix'], ['export']]) {
        const e = await json(...argv);
        expect([e.code, codes(e)]).toEqual([ExitCode.error, ['lock_unreadable']]);
      }
      expect(read(LOCK)).toBe(bad);
    }
  });
});

describe('after approval', () => {
  beforeEach(async () => {
    await approve('--all');
  });

  it('an edit is an error, and --fix makes the file a draft again', async () => {
    const approved = read(FAQ);
    edit(FAQ, 'You see', 'Then you see');
    expect(await states()).toMatchObject({ [ID]: 'edited', 'faq.a_receipt': 'approved' });
    const e = await json('validate');
    expect(e.errors.map((x) => x.message)).toEqual([
      `${FAQ}: its status is approved, but no person approved it as it is now`,
    ]);
    const fixed = await runIn(dir, ['validate', '--fix']);
    expect(fixed.code).toBe(0);
    expect(fixed.stdout).toContain(`Fixed 1 files (drafts again: ${FAQ})`);
    expect(read(FAQ)).toContain('status: draft');
    expect(await states()).toMatchObject({ [ID]: 'draft', 'faq.a_receipt': 'approved' });
    // Exactly the text a person approved is approved.
    writeFileSync(join(dir, FAQ), approved);
    expect((await states())[ID]).toBe('approved');
  });

  it('a status an agent wrote itself is an error: no lock, or another FAQ’s', async () => {
    rmSync(join(dir, LOCK));
    expect(codes(await json('validate'))).toEqual(['status', 'status']);
    expect(await states()).toEqual({ [ID]: 'edited', 'faq.a_receipt': 'edited' });
    expect(codes(await json('export'))).toEqual(['approval_pending']);
  });

  it('a changed, reworded or removed fact it cites needs a new look; one only its section cites does not', async () => {
    const change = async (f: (a: Artifacts) => void) => {
      rescan(f);
      return (await list()).waiting.map((w) => [w.id, w.state, w.reasons]);
    };
    const hash = (id: string, key: 'meaning' | 'text') => (a: Artifacts) => {
      const n = a.nodes.find((x) => x.id === id);
      if (n) n.hash = { ...n.hash, [key]: '00000000' };
    };
    expect(await change(() => undefined)).toEqual([]);
    expect(await change(hash('action.login.forgot_password', 'meaning'))).toEqual([
      [ID, 'changed', ['action.login.forgot_password changed']],
    ]);
    // Only the section cites it: helpwright diff asks to read the FAQ, approval stands.
    expect(await change(hash('screen.forgot_password', 'meaning'))).toEqual([]);
    expect(await change(hash('action.settings.scan', 'text'))).toEqual([
      ['faq.a_receipt', 'changed', ['the text of action.settings.scan changed']],
    ]);
    const gone = await change((a) => {
      a.nodes = a.nodes.filter((n) => n.id !== 'message.reset_email_sent');
      a.edges = a.edges.filter((e) => ![e.from, e.to].includes('message.reset_email_sent'));
      a.derived.flows = [];
    });
    expect(gone).toEqual([]);
    const cited = await change((a) => {
      a.nodes = a.nodes.filter((n) => n.id !== 'action.login.forgot_password');
      a.edges = a.edges.filter((e) => ![e.from, e.to].includes('action.login.forgot_password'));
      a.derived.flows = [];
      a.derived.paths.screens = a.derived.paths.screens.filter(
        (p) => p.screen !== 'screen.forgot_password',
      );
    });
    expect(cited).toEqual([[ID, 'changed', ['action.login.forgot_password is gone']]]);
    expect(await change(hash('action.login.submit', 'meaning'))).toEqual([]);
  });

  it('a FAQ that cites nothing rests on its whole section, and validate says so', async () => {
    const uncited = receipt
      .replace('grounded_in: [action.settings.scan]', 'grounded_in: []')
      .replace('**扫描收据** [ref:action.settings.scan] reads a receipt.', 'It reads a receipt.');
    writeFileSync(join(dir, RECEIPT), uncited);
    const v = await json('validate');
    expect(v.errors).toEqual([]);
    const uncitedWarnings = v.warnings.filter((w) => w.code === 'faq_uncited');
    expect(uncitedWarnings.map((w) => w.message.startsWith(RECEIPT))).toEqual([true]);
    await approve('a_receipt');
    expect(lock()['faq.a_receipt']?.facts.map((f) => f.ref)).toEqual([
      'action.settings.scan',
      'screen.settings',
    ]);
    rescan((a) => {
      const n = a.nodes.find((x) => x.id === 'screen.settings');
      if (n) n.hash = { ...n.hash, meaning: '00000000' };
    });
    expect((await states())['faq.a_receipt']).toBe('changed');
  });

  it('a new look approves it as it is now', async () => {
    const changed = (a: Artifacts) => {
      const n = a.nodes.find((x) => x.id === 'action.login.forgot_password');
      if (n) n.hash = { ...n.hash, meaning: '00000000' };
    };
    rescan(changed);
    const r = await runIn(dir, ['approve', ID], yes);
    expect(r.stderr).toContain('approved, but the app changed since');
    expect(r.stderr).toContain(
      'check: since you approved it, action.login.forgot_password changed',
    );
    expect(lock()[ID]?.facts.find((f) => f.ref === 'action.login.forgot_password')?.meaning).toBe(
      '00000000',
    );
    expect((await states())[ID]).toBe('approved');
  });

  it('code that moved is the same, code that changed is not', async () => {
    edit('lib/reset.dart', 'void sent', '// one\n// two\nvoid sent');
    expect((await states())[ID]).toBe('approved');
    edit('lib/reset.dart', 'Later text', 'Another text'); // far from the cited line
    // Not its code lines, but the function they are in: someone reads it.
    expect((await states())[ID]).toBe('check');
    edit('lib/reset.dart', "show('Link valid for 1 hour')", "show('Link valid for 2 hours')"); // near
    expect((await list()).waiting[0]?.reasons).toEqual(['the code at lib/reset.dart:1-8 changed']);
    rmSync(join(dir, 'lib/reset.dart'));
    expect((await list()).waiting[0]?.reasons).toEqual(['lib/reset.dart is gone']);
  });
});

describe('sameCode', () => {
  const lines = ['a();', '  b();', '}', 'c();', '}'];
  const cited = (line: number, end: number) => ({
    ...{ file: 'x', line, end },
    hash: linesHash(lines, line, end),
  });
  it('finds lines where they were, indented, or at the one place they moved to', () => {
    expect(sameCode(lines, cited(2, 3))).toBe(true);
    expect(sameCode(['a();', 'b();', '    }'], cited(2, 3))).toBe(true);
    expect(sameCode(['x();', ...lines], cited(2, 3))).toBe(true);
    expect(sameCode(lines, cited(3, 3))).toBe(true);
  });
  it('is not sure when they are in two places, and not fooled by a part or the end', () => {
    expect(sameCode(['x();', ...lines], cited(3, 3))).toBe(false);
    expect(sameCode(['a();', 'b();'], cited(2, 3))).toBe(false);
    expect(sameCode([], cited(1, 1))).toBe(false);
    expect(sameCode(['a();', 'b2();', '}'], cited(2, 3))).toBe(false);
  });
});

describe('the docs version', () => {
  const version = () => {
    const l = ContentLock.parse(JSON.parse(read(LOCK)));
    return [l.app_version, l.docs_revision];
  };
  const pubspec = (v: string) => {
    writeFileSync(join(dir, 'pubspec.yaml'), `name: shoply\nversion: ${v}\n`);
  };
  const bump = (v: string) => {
    pubspec(v);
    rescan((a) => (a.manifest.app.version = v));
  };

  it('goes up when what is approved changes, not when the same text is approved again', async () => {
    await approve(ID);
    expect(version()).toEqual(['2.4.0', 1]);
    await approve('a_receipt');
    expect(version()).toEqual(['2.4.0', 2]);
    edit(FAQ, 'status: approved', 'status: draft');
    await approve(ID);
    expect(version()).toEqual(['2.4.0', 2]);
    edit(FAQ, 'You see', 'Then you see');
    edit(FAQ, 'status: approved', 'status: draft');
    await approve(ID);
    expect(version()).toEqual(['2.4.0', 3]);
    rmSync(join(dir, RECEIPT));
    expect((await approve('--all')).stdout).toContain('Docs version: 2.4.0 r4');
  });

  it('a new app version after approval: export refuses, approve --all stamps it, the FAQs stay approved', async () => {
    pubspec('2.4.0+12');
    await approve('--all');
    const faqs = [read(FAQ), read(RECEIPT)];
    bump('2.5.0+1');
    const refused = await json('export');
    expect(codes(refused)).toEqual(['docs_version']);
    expect(refused.errors[0]?.message).toBe(
      'The approved docs are 2.4.0 r1, but the app is 2.5.0 now.',
    );
    expect((await runIn(dir, ['approve'])).stdout).toContain(
      'Docs version: 2.4.0 r1 (the app is 2.5.0 now: helpwright approve --all stamps the approved docs as 2.5.0 r1)',
    );
    expect((await runIn(dir, ['approve', '--all'], () => Promise.resolve('no'))).stdout).toBe(
      'Nothing stamped.\n',
    );
    expect(version()).toEqual(['2.4.0', 1]);
    const asked: string[] = [];
    const r = await runIn(dir, ['approve', '--all'], (q) => {
      asked.push(q);
      return yes();
    });
    expect(asked).toEqual(['Record the approved docs as 2.5.0 r1 (were 2.4.0 r1)? Type yes: ']);
    expect(r.stdout).toContain('Stamped the approved docs. Docs version: 2.5.0 r1.');
    expect(version()).toEqual(['2.5.0', 1]);
    expect([read(FAQ), read(RECEIPT)]).toEqual(faqs);
    expect(await states()).toEqual({ [ID]: 'approved', 'faq.a_receipt': 'approved' });
    expect((await json('export')).code).toBe(0);
    expect(FaqExport.parse(JSON.parse(read(OUT)))).toMatchObject({
      app_version: '2.5.0',
      docs_revision: 1,
    });
    expect((await approve('--all')).stdout).toBe('Already approved, nothing to do.\n');
  });

  it('a new app version before approval: the approval starts it at r1', async () => {
    await approve(ID);
    bump('3.0.0');
    await approve('a_receipt');
    expect(version()).toEqual(['3.0.0', 1]);
  });

  it('a new build number alone needs nothing', async () => {
    await approve('--all');
    pubspec('2.4.0+13');
    expect((await json('export')).code).toBe(0);
    expect((await approve('--all')).stdout).toBe('Already approved, nothing to do.\n');
  });

  it('nothing is stamped or shipped while the scan read another app version', async () => {
    await approve(ID);
    const before = read(LOCK);
    pubspec('2.5.0');
    const e = await json('export');
    expect(codes(e)).toEqual(['scan_outdated']);
    expect(e.errors[0]?.message).toBe(
      "The app's version is now 2.5.0, but the last scan read 2.4.0.",
    );
    expect(codes(await json('approve', '--all'))).toEqual(['scan_outdated']);
    expect(read(LOCK)).toBe(before);
    expect(existsSync(join(dir, OUT))).toBe(false);
    expect((await runIn(dir, ['approve'])).stdout).toContain(
      "Docs version: 2.4.0 r1 (the app's version is now 2.5.0: run helpwright scan first)",
    );
  });

  it('a lock from before docs versions: export asks for a stamp, approve --all gives r1', async () => {
    await approve('--all');
    const full = ContentLock.parse(JSON.parse(read(LOCK)));
    delete full.app_version;
    delete full.docs_revision;
    writeFileSync(join(dir, LOCK), lockText(toLock(full)));
    expect(read(LOCK)).not.toContain('docs_revision');
    const e = await json('export');
    expect(codes(e)).toEqual(['docs_version']);
    expect(e.errors[0]?.message).toContain('have no version yet');
    expect((await approve('--all')).stdout).toContain('Docs version: 2.4.0 r1');
    expect((await json('export')).code).toBe(0);
  });

  it('an app with no version: the revision alone', async () => {
    rescan((a) => (a.manifest.app.version = null));
    await approve('--all');
    expect(version()).toEqual([null, 1]);
    expect((await runIn(dir, ['export'])).stdout).toContain('(en, docs r1)');
    expect(FaqExport.parse(JSON.parse(read(OUT))).app_version).toBeNull();
    expect(read(FAQ_MD).split('\n\n')[1]).toBe('Docs version r1');
  });
});

describe('helpwright export with FAQs', () => {
  it('writes nothing, not even the KB, while a FAQ waits for approval', async () => {
    const e = await json('export');
    expect([e.code, codes(e)]).toEqual([ExitCode.error, ['approval_pending']]);
    expect(e.errors[0]?.message).toBe(
      `2 FAQs aren't ready, so nothing is exported (the export would leave them out):\n  faq.a_receipt: draft\n  ${ID}: draft`,
    );
    expect(e.errors[0]?.fix).toContain('helpwright approve');
    expect(existsSync(join(dir, OUT))).toBe(false);
    expect(existsSync(join(dir, KB_MD))).toBe(false);
  });

  it('writes the KB and the approved FAQs as users read them', async () => {
    await approve('--all');
    const e = await json('export');
    expect(e.code).toBe(0);
    const document = FaqExport.parse(JSON.parse(read(OUT)));
    expect(document).toEqual({
      schema_version: 1,
      app: example().manifest.app.name,
      app_version: '2.4.0',
      docs_revision: 1,
      locale: 'en',
      generated_from: null,
      faqs: [
        {
          id: 'faq.a_receipt',
          kind: 'meaning',
          question: 'What does scanning a receipt do?',
          questions: ['What does scanning a receipt do?', 'What is it for?'],
          answer_markdown:
            "**扫描收据** reads a receipt. If you can't sign in, see [How do I reset my password?](faq.reset_your_password).",
          related: [ID],
        },
        {
          id: ID,
          kind: 'how_to',
          question: 'How do I reset my password?',
          questions: ['How do I reset my password?', 'I forgot my password'],
          answer_markdown:
            '1. On the sign-in screen, tap **Forgot password?**.\n\nYou see "Link valid for 1 hour".',
          related: [],
        },
      ],
    });
    expect(e.data).toMatchObject({ faq: { file: OUT, written: true, export: document } });
    expect((e.data as { kb: { written: string[] } }).kb.written).toEqual([KB_MD, KB_DOCX]);
    expect(existsSync(join(dir, KB_DOCX))).toBe(true);
    expect((e.data as { faq: { support: unknown } }).faq.support).toEqual({
      files: [FAQ_MD, FAQ_DOCX],
      written: [FAQ_MD, FAQ_DOCX],
    });
    // The same answers for support tools, grouped by kind, links between FAQs to their heading.
    expect(read(FAQ_MD)).toBe(
      [
        '# shoply FAQ',
        'Docs version 2.4.0 r1',
        '---',
        '## Contents',
        [
          '- **How to:** [How do I reset my password?](#how-do-i-reset-my-password)',
          '- **Good to know:** [What does scanning a receipt do?](#what-does-scanning-a-receipt-do)',
        ].join('\n'),
        '---',
        '## How do I reset my password?',
        '1. On the sign-in screen, tap **Forgot password?**.',
        'You see "Link valid for 1 hour".',
        '### Also asked as',
        '- I forgot my password',
        '---',
        '## What does scanning a receipt do?',
        "**扫描收据** reads a receipt. If you can't sign in, see [How do I reset my password?](#how-do-i-reset-my-password).",
        '### Also asked as',
        '- What is it for?\n',
      ].join('\n\n'),
    );
    const word = unzip(readFileSync(join(dir, FAQ_DOCX))).get('word/document.xml') ?? '';
    expect(word).toContain('w:hyperlink w:anchor="_faq1"');
    expect(word).toMatch(/w:bookmarkStart w:id="\d+" w:name="_faq1"/);
    expect(word).not.toMatch(/\[ref:|\*\*/);
    expect(read(OUT)).not.toMatch(/\[ref:|\[code:|\.md\)/);
    expect(e.warnings.map((w) => w.code)).toEqual(['not_committed']);
  });

  it('never ships a value only the app fills in, even in a FAQ approved before that was an error', async () => {
    await approve('--all');
    edit(FAQ, 'Link valid for 1 hour', 'Link valid for {hours} hour');
    const full = ContentLock.parse(JSON.parse(read(LOCK)));
    const entry = full.faqs[ID];
    if (!entry) throw new Error('not approved');
    entry.file = fileHash(read(FAQ));
    writeFileSync(join(dir, LOCK), lockText(toLock(full)));
    expect((await states())[ID]).toBe('approved');
    const e = await json('export');
    expect(codes(e)).toEqual(['approval_pending']);
    expect(e.errors[0]?.message).toContain(
      `${ID}: approved (1 error; users would read {hours} as is)`,
    );
    expect(existsSync(join(dir, OUT))).toBe(false);
  });

  it('is the same file for the same inputs', async () => {
    await approve('--all');
    await runIn(dir, ['export']);
    const first = read(OUT);
    expect((await runIn(dir, ['export'])).stdout).toBe(
      [
        'For the app:',
        `  No change in ${OUT}: 2 FAQs (en, docs 2.4.0 r1)`,
        'For support tools (upload the .docx files to Intercom Fin, Freshdesk Freddy, Gorgias or HubSpot; the .md files suit HubSpot, file syncs and any AI tool):',
        `  No change in ${KB_MD} and ${KB_DOCX}: 6 sections (en)`,
        `  No change in ${FAQ_MD} and ${FAQ_DOCX}: 2 FAQs`,
        '  Left out of the KB for users: 1 "Unknown" note',
        '    kb.limitations: its Unknowns',
        '',
      ].join('\n'),
    );
    expect(read(OUT)).toBe(first);
  });

  it('refuses while one is a draft, edited or changed', async () => {
    await approve('a_receipt');
    const r = await json('export');
    expect(codes(r)).toEqual(['approval_pending']);
    expect(r.errors[0]?.message).toBe(
      `1 FAQ isn't ready, so nothing is exported (the export would leave it out):\n  ${ID}: draft`,
    );
    await approve(ID);
    edit(RECEIPT, 'reads a receipt', 'reads one');
    rescan((a) => {
      const n = a.nodes.find((x) => x.id === 'action.login.forgot_password');
      if (n) n.hash = { ...n.hash, text: '00000000' };
    });
    const e = await json('export');
    expect(codes(e)).toEqual(['approval_pending']);
    expect(e.errors[0]?.message).toContain('faq.a_receipt: edited');
    expect(e.errors[0]?.message).toContain(
      `${ID}: changed (the text of action.login.forgot_password changed)`,
    );
  });

  it('--app-out: a file anywhere, in new folders; not a folder', async () => {
    await approve('--all');
    expect((await json('export', '--app-out', 'assets/helpwright/help.json')).data).toMatchObject({
      faq: { file: 'assets/helpwright/help.json' },
    });
    expect(existsSync(join(dir, 'assets/helpwright/help.json'))).toBe(true);
    for (const out of ['assets/helpwright', 'assets/new/', '']) {
      const e = await json('export', '--app-out', out);
      expect(codes(e)).toEqual(['bad_out']);
      expect(e.errors[0]?.fix).toContain('faq.json');
    }
  });

  it('takes no arguments', async () => {
    for (const args of [['faq'], ['kb'], ['pdf'], ['faq', 'x']])
      expect(codes(await json('export', ...args))).toEqual(['usage']);
  });

  describe('generated_from', () => {
    const git = (...args: string[]) =>
      execFileSync(
        'git',
        [
          '-c',
          'user.name=t',
          '-c',
          'user.email=t@example.com',
          '-c',
          'commit.gpgsign=false',
          ...args,
        ],
        { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
      ).trim();
    const from = async () => {
      await runIn(dir, ['export', '--app-out', 'assets/faq.json']);
      return FaqExport.parse(JSON.parse(read('assets/faq.json'))).generated_from;
    };

    it('is the commit of what the FAQs are made from, and committing the output does not change it', async () => {
      await approve('--all');
      git('init', '-q');
      expect(await from()).toBe(null);
      git('add', '.');
      git('commit', '-qm', 'one');
      const commit = git('rev-parse', 'HEAD');
      expect(await from()).toBe(commit);
      git('add', '.');
      git('commit', '-qm', 'the export');
      expect(git('rev-parse', 'HEAD')).not.toBe(commit);
      expect(await from()).toBe(commit);
      // Something else in the KB folder is not an input; the lock is.
      writeFileSync(join(dir, '.helpwright/kb/_report.md'), '# Report\n');
      expect(await from()).toBe(commit);
      writeFileSync(join(dir, LOCK), `${read(LOCK)}\n`);
      expect(await from()).toBe(null);
    });

    it('is null in a project another repository ignores', async () => {
      await approve('--all');
      git('init', '-q');
      writeFileSync(join(dir, '.gitignore'), '.helpwright/\n');
      git('add', '.');
      git('commit', '-qm', 'one');
      expect(await from()).toBe(null);
    });
  });
});

describe('an answer for users', () => {
  const render = (body: string, faqs: Record<string, string> = {}) =>
    renderAnswer(
      parseMarkdown(
        '.helpwright/content/faq/x.md',
        `---\nid: faq.x\n---\n\n## Answer\n\n${body}\n`,
      ),
      (path) => faqs[path] ?? null,
    );
  const text = (body: string) => render(body).markdown;
  const KB = '[Sign in](../../kb/tasks/sign_in.md)';
  const OTHER = { '.helpwright/content/faq/other.md': 'faq.other' };

  it.each([
    ['Tap **Save** [ref:a.b].', 'Tap **Save**.'],
    ['Tap **Save** [ref:a.b] [code:lib/a.dart:3-4], then wait.', 'Tap **Save**, then wait.'],
    ['Tap **Save** [ref:a.b], [ref:a.c].', 'Tap **Save**.'],
    ['Pick one ([ref:a.b]), then go.', 'Pick one, then go.'],
    ['Pick one (at the top [ref:a.b]).', 'Pick one (at the top).'],
    ['[ref:a.b] The list.', 'The list.'],
    ['1. [ref:a.b] The list.', '1. The list.'],
    ['Tap **Save**\n[ref:a.b]. Wait.', 'Tap **Save**. Wait.'],
    ['One.\n\n[ref:a.b] Two.', 'One.\n\nTwo.'],
    ['1. One [ref:a.b]\n2. Two [ref:a.c]\n\nDone.', '1. One\n2. Two\n\nDone.'],
    ['- One\n  [ref:a.b] more', '- One more'],
  ])('%j has no citations', (body, expected) => {
    expect(text(body)).toBe(expected);
    expect(withoutCitations('no citation (here)')).toBe('no citation (here)');
  });

  it.each([
    [`You see "Saved". More is in ${KB}.`, 'You see "Saved".'],
    [`It says "Too large. Shrink it." See ${KB}.`, 'It says "Too large. Shrink it."'],
    [
      `It says "Too large. Shrink it." or nothing. See ${KB}.`,
      'It says "Too large. Shrink it." or nothing.',
    ],
    [`**All done.** See ${KB}.`, '**All done.**'],
    [`It is 1.5 miles, e.g. Two. See ${KB}.`, 'It is 1.5 miles, e.g. Two.'],
    [`A 5" screen. See ${KB}.`, 'A 5" screen.'],
    [`点击。详见${KB}。`, '点击。'],
    [`See ${KB}. Then wait.`, 'Then wait.'],
    [`One.\n\nSee ${KB}.`, 'One.'],
    [`One.\nSee\n${KB}.`, 'One.'],
    [`1. One.\n2. Two. See ${KB}.\n\nDone.`, '1. One.\n2. Two.\n\nDone.'],
    [`It opens later (see ${KB}).`, 'It opens later.'],
    [`It opens later (${KB}), or (maybe) not.`, 'It opens later, or (maybe) not.'],
    [`See ${KB} and [x](../../kb/a.md#b).`, ''],
    ['See [the site](https://example.com/a.md).', 'See [the site](https://example.com/a.md).'],
    ['Write to [us](mailto:a@example.com).', 'Write to [us](mailto:a@example.com).'],
    ['### When\n\n- a\n- b', '### When\n\n- a\n- b'],
  ])('%j has nothing that leads to the KB', (body, expected) => {
    expect(text(body)).toBe(expected);
  });

  it('keeps links to FAQs the user has, as ids', () => {
    const body = 'Done. Next, see [that](other.md#answer) or [this](gone.md).';
    expect(render(body, OTHER).markdown).toBe('Done.');
    expect(render('Done. See [that](other.md#answer).', OTHER).markdown).toBe(
      'Done. See [that](faq.other).',
    );
    expect(text('Done. See [that](other.md).')).toBe('Done.');
  });

  it('says which step or words would be lost', () => {
    expect(render(`1. Open it as in ${KB}.\n2. Tap.`)).toEqual({
      markdown: '2. Tap.',
      dropped: [`Open it as in ${KB}.`],
      lost: [`Open it as in ${KB}.`],
    });
    expect(render(`Tap. Export first: ${KB}.`).dropped).toEqual([`Export first: ${KB}.`]);
  });

  it('splits sentences without changing them', () => {
    for (const s of ['', 'One', 'One. Two? Three!', 'A.  B', '"A." B', '一。二', 'a. b'])
      expect(sentences(s).join('')).toBe(s);
    expect(sentences('One. Two? Three!')).toEqual(['One. ', 'Two? ', 'Three!']);
  });

  it('tells a sentence that only points from one that says something', () => {
    for (const s of [
      `See ${KB}.`,
      `See also ${KB} and ${KB}.`,
      `More is in ${KB}.`,
      `The amounts and the lock switch are in ${KB}.`,
      `The steps are explained in ${KB}.`,
      `For the limits, see ${KB}.`,
      `(see ${KB})`,
      `(${KB})`,
    ])
      expect(onlyPoints(s), s).toBe(true);
    for (const s of [
      `Export first if you want a copy: ${KB}.`,
      `It is kept for a month, as ${KB} says.`,
      `It is free; more is in ${KB}.`,
      `**Save** is in ${KB}.`,
      `"Saved" is in ${KB}.`,
    ])
      expect(onlyPoints(s), s).toBe(false);
  });

  it('finds words only a developer knows', () => {
    const words = (s: string) => developerWords(s, new Set(['HomeScreen', 'onTap']));
    expect(words('Open HomeScreen, run `x`, call save(), see lib/a.dart or user_id.')).toEqual([
      '`x`',
      'HomeScreen',
      'save()',
      'lib/a.dart',
      'user_id',
    ]);
    expect(words('It says "Failed: {reason}".')).toEqual([]);
    expect(placeholders('Older than {days} days, {days} or {n}; not "{}" twice: {}')).toEqual([
      '{days}',
      '{n}',
      '{}',
    ]);
    expect(
      words('On iPhone, **HomeScreen** or "user_id", [onTap](faq.x_y) and https://a.com/b_c.'),
    ).toEqual(['onTap']);
  });
});

describe('what validate says about the answer users get', () => {
  const faq = async (from: string, to: string) => {
    edit(FAQ, from, to);
    const e = await json('validate');
    return [...e.errors, ...e.warnings]
      .filter((x) => ['faq_link', 'developer_words', 'placeholder'].includes(x.code))
      .map((x) => x.message.replace(`${FAQ}: `, ''));
  };
  const more = 'More is in [Reset your password](../../kb/tasks/reset_your_password.md).';
  beforeEach(() => {
    rmSync(join(dir, RECEIPT));
  });

  it('a step that is only a link', async () => {
    expect(await faq('\nYou see', `2. ${more}\n\nYou see`)).toEqual([
      expect.stringMatching(/^users would miss the step "More is in/),
    ]);
  });

  it('no answer at all', async () => {
    expect(await faq(/1\. On[\s\S]*/ as never, `${more}\n`)).toEqual([
      expect.stringMatching(/^users would get no answer/),
    ]);
  });

  it('a fact in the sentence that is left out', async () => {
    expect(await faq('More is in', 'It works once, as said in')).toEqual([
      expect.stringMatching(/^users won't get "It works once, as said in /),
    ]);
  });

  it('a value only the app fills in, in the answer or a question, is an error', async () => {
    expect(await faq('You see "Link', 'It takes {n} minutes. You see "Link')).toEqual([
      "users would read {n} as is: the app fills that in, a FAQ can't",
    ]);
    expect(codes(await json('validate'))).toContain('placeholder');
    expect(await faq('I forgot my password', 'I forgot my {thing}')).toEqual([
      "users would read {thing}, {n} as is: the app fills that in, a FAQ can't",
    ]);
  });

  it('developer words in the answer or a question, but not the app’s own name', async () => {
    expect(await faq('You see "Link', 'It runs send_link(). You see "Link')).toEqual([
      'users would read send_link()',
    ]);
    rescan((a) => {
      const n = a.nodes.find((x) => x.id === 'screen.login');
      if (n?.kind === 'screen') n.source = { ...n.source, symbol: 'ShopLy.build' };
    });
    expect(await faq('It runs send_link().', 'ShopLy runs.')).toEqual(['users would read ShopLy']);
    rescan((a) => {
      const n = a.nodes.find((x) => x.id === 'screen.login');
      if (n?.kind === 'screen') n.source = { ...n.source, symbol: 'ShopLy.build' };
      const s = a.nodes.find((x) => x.kind === 'string');
      if (s?.kind === 'string') s.values = { en: 'Welcome to ShopLy!' };
    });
    expect((await json('validate')).warnings.map((w) => w.code)).not.toContain('developer_words');
  });
});

it('the example lock is written as Helpwright writes it', () => {
  const file = join(import.meta.dirname, '../../../schemas/v1/examples/content.lock');
  const text = readFileSync(file, 'utf8');
  expect(lockText(toLock(ContentLock.parse(JSON.parse(text))))).toBe(text);
  const none = { faqs: {}, fingerprints: {} };
  expect(lockText(none)).toBe('{\n  "schema_version": 1,\n  "faqs": {}\n}\n');
  expect(ContentLock.parse(JSON.parse(lockText(none))).faqs).toEqual({});
});
