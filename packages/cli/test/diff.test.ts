/**
 * `helpwright approve` saves a code baseline in `content.lock`; `helpwright diff` lists what a
 * change made stale. A real git repository in a temp folder, the code read by `fakeCode`.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContentLock, DiffReport, type Artifacts, type ArtifactNode } from '@helpwright/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { artifactFiles, writeFiles } from '../src/artifacts/files.ts';
import { compareCode } from '../src/kb/diff.ts';
import { lineMap } from '../src/kb/git.ts';
import { ExitCode, type Envelope } from '../src/output.ts';
import { tempDir } from './fake-project.ts';
import {
  FAQ,
  TASK,
  example,
  fakeFingerprint,
  goodFiles,
  runIn,
  writeProject,
} from './kb-fixture.ts';

const LOCK = '.helpwright/content.lock';
const ID = 'faq.reset_your_password';
const FORGOT = 'lib/features/auth/forgot_password_screen.dart';
const LOGIN = 'lib/features/auth/login_screen.dart';
const UTILS = 'lib/utils.dart';
const SETTINGS = 'lib/features/settings/settings_screen.dart';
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

**扫描收据** [ref:action.settings.scan] reads a receipt. More is in [Scan receipts](../../kb/settings/receipts.md).
`;

/** The code the example artifacts point at. */
const code: Record<string, string> = {
  [FORGOT]: `class ForgotPasswordScreen {
  Object build() {
    return field('email');
  }
  void _send() {
    show('Check your inbox');
  }
}
`,
  [LOGIN]: `class LoginScreen {
  Object build() {
    return button('Sign in');
  }
}
`,
  [SETTINGS]: `class SettingsScreen {
  Object build() {
    return button('scan');
  }
}
`,
  [RECEIPT]: receipt,
  [UTILS]: `void toast(String text) {
  print(text);
}
`,
};

let dir: string;
const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const commit = (message: string) => {
  git('add', '-A');
  git('commit', '-q', '-m', message);
};
const read = (path: string) => readFileSync(join(dir, path), 'utf8');
const write = (path: string, text: string) => {
  writeFileSync(join(dir, path), text);
};
const edit = (path: string, from: string, to: string) => {
  const before = read(path);
  expect(before).toContain(from);
  write(path, before.replace(from, to));
};
const rescan = (change: (a: Artifacts) => void) =>
  writeFiles(join(dir, '.helpwright/artifacts'), artifactFiles(withReach(change)));
const yes = () => Promise.resolve('yes');

/** The example artifacts, with Send reaching `_send` and the toast helper. */
function withReach(change: (a: Artifacts) => void = () => undefined): Artifacts {
  return example((a) => {
    const send = a.nodes.find((n) => n.id === 'action.forgot_password.send');
    if (send?.kind === 'action')
      send.reaches = [
        { file: FORGOT, line: 5, symbol: 'ForgotPasswordScreen._send' },
        { file: UTILS, line: 1, symbol: 'toast' },
      ].sort((x, y) => (x.file < y.file ? -1 : 1));
    change(a);
  });
}

async function diff(...args: string[]) {
  const r = await runIn(dir, ['diff', ...args, '--json']);
  const envelope = JSON.parse(r.stdout) as Envelope;
  return { code: r.code, report: DiffReport.parse(envelope.data), envelope };
}
const files = (items: { file: string }[]) => items.map((i) => i.file);

/** The FAQ, also citing Send link (whose code is `_send` and the toast helper). */
const faqWithSend = () =>
  (goodFiles()[FAQ] ?? '')
    .replace(
      'grounded_in: [action.login.forgot_password]',
      'grounded_in: [action.login.forgot_password, action.forgot_password.send]',
    )
    .replace(
      '[ref:action.login.forgot_password].\n',
      '[ref:action.login.forgot_password].\n2. Tap **Send link** [ref:action.forgot_password.send].\n',
    );

beforeEach(async () => {
  dir = tempDir();
  writeProject(dir, { ...goodFiles(), [FAQ]: faqWithSend(), ...code }, withReach());
  git('init', '-q');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
  commit('app and docs');
  const r = await runIn(dir, ['approve', '--all'], yes);
  expect(r.code, r.stdout + r.stderr).toBe(0);
  commit('approved');
});
afterEach(() => {
  rmSync(dir, { recursive: true });
});

describe('the baseline in content.lock', () => {
  it('saves the commit, each FAQ’s code and its fingerprints', () => {
    const lock = ContentLock.parse(JSON.parse(read(LOCK)));
    expect(lock.commit).toBe(git('rev-parse', 'HEAD~1').trim());
    // Only what the FAQ cites: its two actions (their code, what Send reaches) and its code line.
    expect(lock.faqs[ID]?.code_deps).toEqual([
      `${FORGOT}#ForgotPasswordScreen._send`,
      `${FORGOT}#ForgotPasswordScreen.build`,
      `${LOGIN}#LoginScreen.build`,
      'lib/reset.dart#sent',
      `${UTILS}#toast`,
    ]);
    expect(Object.keys(lock.fingerprints ?? {}).sort()).toEqual(
      [...new Set(Object.values(lock.faqs).flatMap((f) => f.code_deps ?? []))].sort(),
    );
  });

  it('is the same file when approved again from the same state', async () => {
    const again = async () => {
      edit(FAQ, 'status: approved', 'status: draft');
      await runIn(dir, ['approve', '--all'], yes);
      return read(LOCK);
    };
    const first = await again();
    expect(ContentLock.parse(JSON.parse(first)).commit).toBe(git('rev-parse', 'HEAD').trim());
    expect(await again()).toBe(first);
  });

  it('warns when the app has changes that are not committed', async () => {
    edit(UTILS, 'print(text);', 'print(text); // later');
    edit(FAQ, 'status: approved', 'status: draft');
    const r = await runIn(dir, ['approve', ID, '--json'], yes);
    expect((JSON.parse(r.stdout) as Envelope).warnings.map((w) => w.code)).toEqual([
      'uncommitted_code',
    ]);
  });

  it('keeps the commit while another approved FAQ rests on code that changed', async () => {
    const old = ContentLock.parse(JSON.parse(read(LOCK))).commit;
    edit(UTILS, 'print(text);', 'log(text);');
    commit('toast logs');
    edit(RECEIPT, 'status: approved', 'status: draft');
    const r = await runIn(dir, ['approve', 'faq.a_receipt', '--json'], yes);
    const codes = (JSON.parse(r.stdout) as Envelope).warnings.map((w) => w.code);
    expect(codes).toContain('baseline_kept');
    const lock = ContentLock.parse(JSON.parse(read(LOCK)));
    expect(lock.commit).toBe(old);
    // The FAQ that wasn't approved again keeps its fingerprint as approved.
    expect((await diff()).report.check.map((c) => c.id)).toContain(ID);
  });

  it('approve --all records the baseline of FAQs approved before it was kept', async () => {
    const lock = JSON.parse(read(LOCK)) as Record<string, unknown> & {
      faqs: Record<string, Record<string, unknown>>;
    };
    delete lock.commit;
    delete lock.fingerprints;
    for (const f of Object.values(lock.faqs)) delete f.code_deps;
    write(LOCK, JSON.stringify(lock));
    const asked: string[] = [];
    const r = await runIn(dir, ['approve', '--all'], (q) => {
      asked.push(q);
      return yes();
    });
    expect(asked).toEqual([]);
    expect(r.stdout).toContain('Recorded the code baseline of 2 FAQs');
    const now = ContentLock.parse(JSON.parse(read(LOCK)));
    expect(now.commit).toBe(git('rev-parse', 'HEAD').trim());
    expect(now.faqs[ID]?.code_deps?.length).toBeGreaterThan(0);
  });

  it('a lock from before code baselines is still read; diff falls back to it', async () => {
    const lock = JSON.parse(read(LOCK)) as Record<string, unknown>;
    delete lock.commit;
    delete lock.fingerprints;
    write(LOCK, JSON.stringify(lock));
    const { code, report } = await diff();
    expect(report.base).toEqual({ commit: null, from: null, fallback: true });
    expect(code).toBe(ExitCode.ok);
  });
});

describe('helpwright diff', () => {
  it('lists nothing when nothing changed', async () => {
    const r = await runIn(dir, ['diff']);
    expect(r.code).toBe(ExitCode.ok);
    expect(r.stdout).toContain('Nothing to update.');
  });

  it('says when the app version moved past the approved docs', async () => {
    expect((await diff()).report.notes).toEqual([]);
    rescan((a) => (a.manifest.app.version = '2.5.0+1'));
    const { report, code } = await diff();
    expect(report.notes).toEqual([
      'The approved docs are 2.4.0 r1; the app is 2.5.0 now. Approving stamps them with it.',
    ]);
    expect(code).toBe(ExitCode.ok);
  });

  it('formatting, comments and blank lines list nothing', async () => {
    edit(UTILS, 'print(text);', '  print(text);   // say it');
    edit(FORGOT, '  void _send() {\n', '\n  // Sends the link.\n  void _send() {\n');
    commit('format');
    const { code, report } = await diff();
    expect(report.counts.code).toEqual({ added: 0, removed: 0, changed: 0 });
    expect(code).toBe(ExitCode.ok);
  });

  it('code behind a FAQ changed: check, with the git diff to read', async () => {
    edit(FORGOT, "show('Check your inbox');", "show('Check your inbox');\n    save();");
    const { code, report } = await diff();
    expect(code).toBe(ExitCode.stale);
    expect(files(report.check)).toEqual([FAQ, TASK]);
    const faq = report.check.find((c) => c.id === ID);
    expect(faq?.code).toEqual([
      { symbol: `${FORGOT}#ForgotPasswordScreen._send`, change: 'changed', lines: [5, 9] },
    ]);
    expect(faq?.read).toEqual([
      `git diff ${git('rev-parse', 'HEAD~1').trim().slice(0, 12)} -- ${FORGOT}`,
    ]);
    expect(report.stale).toEqual([]);
  });

  it('a cited line in a function that changed elsewhere is to check', async () => {
    // A section citing the toast helper's line; the helper gains a line after it.
    const LIMITS = '.helpwright/kb/limitations.md';
    write(LIMITS, `${read(LIMITS).trimEnd()} It shows a message [code:${UTILS}:2].\n`);
    edit(UTILS, '  print(text);\n', '  print(text);\n  log(text);\n');
    const { report } = await diff();
    const item = report.check.find((c) => c.file === LIMITS);
    expect(item?.code).toEqual([{ symbol: `${UTILS}#toast`, change: 'changed', lines: [1, 4] }]);
  });

  it('a stale FAQ keeps the code behind it that changed too', async () => {
    edit(FORGOT, "show('Check your inbox');", "show('Check your inbox');\n    save();");
    rescan((a) => {
      const send = a.nodes.find((n) => n.id === 'action.forgot_password.send');
      if (send) send.hash = { ...send.hash, text: '00000000' };
    });
    const { report } = await diff();
    const faq = report.stale.find((s) => s.id === ID);
    expect(faq?.reasons).toEqual(['the text of action.forgot_password.send changed (text only)']);
    expect(faq?.code).toEqual([
      { symbol: `${FORGOT}#ForgotPasswordScreen._send`, change: 'changed', lines: [5, 9] },
    ]);
    expect(faq?.read).toEqual([
      `git diff ${git('rev-parse', 'HEAD~1').trim().slice(0, 12)} -- ${FORGOT}`,
    ]);
    expect(report.check.find((c) => c.id === ID)).toBeUndefined();
  });

  it('a cited fact removed, changed or with a new text: stale, and its FAQs', async () => {
    rescan((a) => {
      const sent = a.nodes.find((n) => n.id === 'message.reset_email_sent');
      if (sent) sent.hash = { ...sent.hash, text: '00000000' };
      const screen = a.nodes.find((n) => n.id === 'screen.forgot_password');
      if (screen) screen.hash = { ...screen.hash, meaning: '00000000' };
    });
    const { report } = await diff();
    const task = report.stale.find((s) => s.file === TASK);
    expect(task?.reasons).toEqual([
      'screen.forgot_password changed',
      'the text of message.reset_email_sent changed (text only)',
    ]);
    // The FAQ cites neither: it is to check, not stale.
    expect(report.stale.find((s) => s.id === ID)).toBeUndefined();
    expect(report.check.find((c) => c.id === ID)?.reasons).toEqual([
      'its section kb.task.reset_your_password is stale: after rewriting it, read whether this answer still holds',
    ]);
    // And it stays approved: nothing it says itself changed.
    const list = await runIn(dir, ['approve', '--json']);
    expect((JSON.parse(list.stdout) as { data: { approved: string[] } }).data.approved).toContain(
      ID,
    );
    expect(report.counts.facts).toEqual({ added: 0, removed: 0, meaning: 1, text: 1 });
  });

  it('a new fact no section cites is new, not documented yet', async () => {
    rescan((a) => {
      const scan = a.nodes.find((n) => n.id === 'action.settings.scan') as ArtifactNode;
      a.nodes.push({ ...scan, id: 'action.settings.export' });
      a.edges.push({ from: 'screen.settings', type: 'contains', to: 'action.settings.export' });
    });
    const { report } = await diff();
    expect(report.new).toEqual([{ id: 'action.settings.export', screen: 'screen.settings' }]);
  });

  it('reads what was approved where the lock was committed, when .helpwright/ came after approving', async () => {
    // As people do it: the app's code is committed, the FAQs approved, then .helpwright/ committed.
    rmSync(dir, { recursive: true });
    dir = tempDir();
    writeProject(dir, { ...goodFiles(), [FAQ]: faqWithSend(), ...code }, withReach());
    git('init', '-q');
    git('config', 'user.email', 'test@example.com');
    git('config', 'user.name', 'Test');
    git('config', 'commit.gpgsign', 'false');
    git('add', '-A', '--', '.', ':!.helpwright');
    git('commit', '-q', '-m', 'app');
    const approved = await runIn(dir, ['approve', '--all'], yes);
    expect(approved.code, approved.stdout + approved.stderr).toBe(0);
    const at = git('rev-parse', 'HEAD').trim();
    expect((JSON.parse(read(LOCK)) as { commit: string }).commit).toBe(at);
    commit('docs approved');
    rescan((a) => {
      const scan = a.nodes.find((n) => n.id === 'action.settings.scan') as ArtifactNode;
      a.nodes.push({ ...scan, id: 'action.settings.export' });
      a.edges.push({ from: 'screen.settings', type: 'contains', to: 'action.settings.export' });
    });
    const { report } = await diff();
    expect(report.notes).toEqual([]);
    expect(report.new).toEqual([{ id: 'action.settings.export', screen: 'screen.settings' }]);
    expect(report.stale).toEqual([]);
  });

  it('reads what was approved, not older artifacts at the approval commit', async () => {
    // A rescan with a newer Helpwright, approved before it was committed: the approval commit still
    // holds the old artifacts, the next commit the approved ones.
    rescan((a) => {
      const send = a.nodes.find((n) => n.id === 'action.forgot_password.send');
      if (send) send.hash = { ...send.hash, text: '00000000' };
    });
    edit(FAQ, 'status: approved', 'status: draft');
    const r = await runIn(dir, ['approve', '--all'], yes);
    expect(r.code, r.stdout + r.stderr).toBe(0);
    commit('rescanned and approved');
    const { report } = await diff();
    expect(report.stale).toEqual([]);
    expect(report.counts.facts).toEqual({ added: 0, removed: 0, meaning: 0, text: 0 });
  });

  it('right after approving, before .helpwright/ is committed, nothing is listed', async () => {
    rescan((a) => {
      const send = a.nodes.find((n) => n.id === 'action.forgot_password.send');
      if (send) send.hash = { ...send.hash, text: '00000000' };
    });
    edit(FAQ, 'status: approved', 'status: draft');
    const r = await runIn(dir, ['approve', '--all'], yes);
    expect(r.code, r.stdout + r.stderr).toBe(0);
    const { code, report } = await diff();
    expect(report.stale).toEqual([]);
    expect(report.check).toEqual([]);
    expect(code).toBe(ExitCode.ok);
    expect(report.notes.join('\n')).toContain('not committed yet');
  });

  it('a helper more than 10 actions reach is one shared item', async () => {
    rescan((a) => {
      const scan = a.nodes.find((n) => n.id === 'action.settings.scan') as ArtifactNode;
      for (let i = 0; i < 11; i++) {
        a.nodes.push({
          ...scan,
          id: `action.settings.extra_${i}`,
          reaches: [{ file: UTILS, line: 1, symbol: 'toast' }],
        } as ArtifactNode);
        a.edges.push({
          from: 'screen.settings',
          type: 'contains',
          to: `action.settings.extra_${i}`,
        });
      }
    });
    commit('more actions');
    edit(UTILS, 'print(text);', 'log(text);');
    const { report } = await diff();
    expect(report.shared).toEqual([
      {
        symbol: `${UTILS}#toast`,
        change: 'changed',
        lines: [1, 3],
        actions: 12,
        screens: ['screen.forgot_password', 'screen.settings'],
      },
    ]);
    // Not a check item for every FAQ that rests on it: the shared item says it once.
    expect(report.check).toEqual([]);
    // approve lists it once; approve --all records it once someone has looked.
    const list = await runIn(dir, ['approve']);
    expect(list.stdout).toContain(`Shared code changed since approval (${UTILS}#toast)`);
    expect(list.stdout).not.toContain('(approved, but code behind it changed since)');
    commit('toast logs');
    const r = await runIn(dir, ['approve', '--all'], yes);
    expect(r.stdout).toContain('Recorded the new code of 1 shared function.');
    commit('looked at it');
    expect((await diff()).report.shared).toEqual([]);
  });

  it('code no fact or screen leads to is unlinked; a file that does not parse is not read', async () => {
    write('lib/model.dart', 'class Model {\n  int count() => 1;\n}\n');
    write('lib/broken.dart', '<<syntax error>>');
    const { report } = await diff();
    expect(report.unlinked.map((u) => u.symbol)).toEqual([
      'lib/model.dart#Model',
      'lib/model.dart#Model.count',
    ]);
    expect(report.not_read).toEqual([{ file: 'lib/broken.dart', why: 'line 1: broken' }]);
  });

  it('a cited line that only moved is listed, and validate --fix renumbers it', async () => {
    edit('lib/reset.dart', 'void sent() {\n', '// one\n// two\nvoid sent() {\n');
    commit('comments on top');
    const { code, report } = await diff();
    expect(report.moved).toEqual([
      { doc: FAQ, file: 'lib/reset.dart', line: 3, to: 5 },
      { doc: TASK, file: 'lib/reset.dart', line: 3, to: 5 },
    ]);
    expect(code).toBe(ExitCode.ok);
    const r = await runIn(dir, ['validate', '--fix']);
    expect(r.stdout).toContain('Renumbered moved code citations in 2 files');
    expect(read(FAQ)).toContain('[code:lib/reset.dart:5]');
    expect(read(TASK)).toContain('[code:lib/reset.dart:5]');
    // Still approved: renumbering isn't an edit of what it says.
    const list = await runIn(dir, ['approve', '--json']);
    expect((JSON.parse(list.stdout) as { data: { approved: string[] } }).data.approved).toContain(
      ID,
    );
  });

  it('a cited line in code that was only reformatted is moved, not stale', async () => {
    edit('lib/reset.dart', "  show('Link valid '\n", "\n      show('Link valid '\n");
    commit('reformatted');
    const { code, report } = await diff();
    expect(report.stale).toEqual([]);
    expect(report.moved).toEqual([
      { doc: FAQ, file: 'lib/reset.dart', line: 3, to: 4 },
      { doc: TASK, file: 'lib/reset.dart', line: 3, to: 4 },
    ]);
    expect(code).toBe(ExitCode.ok);
    // Still approved, and exported: its code has the tokens it was approved with.
    const list = await runIn(dir, ['approve', '--json']);
    expect((JSON.parse(list.stdout) as { data: { approved: string[] } }).data.approved).toContain(
      ID,
    );
    const out = await runIn(dir, ['export', '--json']);
    expect(out.code).toBe(ExitCode.ok);
    const { faq } = (
      JSON.parse(out.stdout) as { data: { faq: { export: { faqs: { id: string }[] } } } }
    ).data;
    expect(faq.export.faqs.map((f) => f.id)).toContain(ID);
  });

  it('a removed function, through the artifacts at the base', async () => {
    edit(FORGOT, "  void _send() {\n    show('Check your inbox');\n  }\n", '');
    const { report } = await diff();
    expect(report.counts.code.removed).toBe(1);
    expect(files(report.check)).toContain(FAQ);
  });

  it('no trusted base: compares with the lock and says what it cannot see', async () => {
    const lock = JSON.parse(read(LOCK)) as { commit: string };
    lock.commit = '0'.repeat(40);
    write(LOCK, JSON.stringify(lock));
    edit(FORGOT, "show('Check your inbox');", "show('Check your mail');");
    const { report } = await diff();
    expect(report.base.fallback).toBe(true);
    expect(report.notes[0]).toContain('is not a commit git has here');
    expect(report.notes[1]).toContain('Without a base it cannot see');
    expect(report.check.find((c) => c.id === ID)?.code.map((c) => c.symbol)).toEqual([
      `${FORGOT}#ForgotPasswordScreen._send`,
    ]);
  });

  it('an app in a folder the repository ignores has no git base', async () => {
    write('.gitignore', 'app/\n');
    commit('ignore app');
    const app = join(dir, 'app');
    execFileSync('mkdir', ['-p', app]);
    execFileSync('cp', ['-R', join(dir, '.helpwright'), join(dir, 'lib'), app]);
    const r = await runIn(app, ['diff', '--json']);
    const report = DiffReport.parse((JSON.parse(r.stdout) as Envelope).data);
    expect(report.base.fallback).toBe(true);
  });

  it('an unknown --base is an error', async () => {
    const r = await runIn(dir, ['diff', '--base', 'nope']);
    expect(r.code).toBe(ExitCode.error);
    expect(r.stdout + r.stderr).toContain('--base nope is not a commit');
  });

  it('the same state gives the same output', async () => {
    edit(FORGOT, "show('Check your inbox');", "show('Check your mail');");
    write('lib/model.dart', 'class Model {}\n');
    const first = await runIn(dir, ['diff', '--json']);
    const second = await runIn(dir, ['diff', '--json']);
    expect(second.stdout).toBe(first.stdout);
  });

  it('approving again empties the list', async () => {
    edit(FORGOT, "show('Check your inbox');", "show('Check your mail');");
    commit('new words');
    expect((await diff()).code).toBe(ExitCode.stale);
    const r = await runIn(dir, ['approve', '--all'], yes);
    expect(r.code).toBe(0);
    commit('approved again');
    const { code, report } = await diff();
    expect(report.check.filter((c) => c.kind === 'faq')).toEqual([]);
    // The KB sections have no approval: they stay listed until the base moves past them.
    expect(code).toBe(report.check.length ? ExitCode.stale : ExitCode.ok);
  });
});

describe('pieces', () => {
  it('compareCode: equal fingerprints, approved ones and moves drop out', () => {
    const a = fakeFingerprint('lib/a.dart', 'void f() {\n  x();\n}\nvoid g() {}\n');
    const b = fakeFingerprint('lib/a.dart', 'void g() {}\nvoid f() {\n  y();\n}\n');
    const moved = fakeFingerprint('lib/b.dart', 'void g() {}\n');
    const { changes } = compareCode([a], [b], {});
    expect(changes.map((c) => `${c.symbol} ${c.change}`)).toEqual(['lib/a.dart#f changed']);
    const fp = 'decls' in b ? b.decls.find((d) => d.symbol.endsWith('#f'))?.fingerprint : '';
    expect(compareCode([a], [b], { 'lib/a.dart#f': fp ?? '' }).changes).toEqual([]);
    const gone = fakeFingerprint('lib/a.dart', 'void f() {\n  x();\n}\n');
    expect(compareCode([a], [gone, moved], {}).changes).toEqual([]);
  });

  it('lineMap: lines after a hunk shift, lines in it are changed', () => {
    dir = tempDir();
    git('init', '-q');
    git('config', 'user.email', 't@example.com');
    git('config', 'user.name', 'T');
    write('a.txt', 'one\ntwo\nthree\nfour\n');
    commit('a');
    write('a.txt', 'zero\none\nTWO\nthree\nfour\n');
    const map = lineMap(dir, 'HEAD', 'a.txt');
    expect([1, 2, 3, 4].map((l) => map?.(l))).toEqual([2, null, 4, 5]);
  });
});
