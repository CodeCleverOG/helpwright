/** A small KB and FAQs over the contract's example artifacts that follow every rule. */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { Artifacts } from '@helpwright/core';
import { artifactFiles, writeFiles } from '../src/artifacts/files.ts';
import { createHash } from 'node:crypto';
import { COMMANDS } from '../src/commands.ts';
import { approveCommand, diffCommand, exportCommand } from '../src/kb-commands.ts';
import type { FileCode, OpenCode } from '../src/kb/code.ts';
import { run, type Io } from '../src/main.ts';

/**
 * Code fingerprints without Flutter, for a small subset of Dart: `class X` at the start of a line
 * is `X`, a method two spaces in (`  void m(`) is `X.m`, a top-level function `f(`; each runs to the
 * next one (a file with none is `<file>#file`). The fingerprint is of the text with blank lines and
 * `//` comments left out and spaces trimmed.
 */
export function fakeFingerprint(file: string, content: string): FileCode {
  if (content.includes('<<syntax error>>')) return { file, error: 'line 1: broken' };
  const lines = content.split('\n');
  if (lines.at(-1) === '') lines.pop();
  const starts: { name: string; line: number }[] = [];
  let container = '';
  lines.forEach((l, i) => {
    const cls = /^class\s+(\w+)/.exec(l);
    const member = /^ {2}(?! )(?:[\w<>?]+\s+)?(\w+)\s*\(/.exec(l);
    const fn = /^(?:[\w<>?]+\s+)?(\w+)\s*\(/.exec(l);
    if (cls?.[1]) {
      container = cls[1];
      starts.push({ name: container, line: i + 1 });
    } else if (member?.[1] && container)
      starts.push({ name: `${container}.${member[1]}`, line: i + 1 });
    else if (fn?.[1]) {
      container = '';
      starts.push({ name: fn[1], line: i + 1 });
    }
  });
  const blocks = starts.length ? starts : [{ name: 'file', line: 1 }];
  const print = (from: number, to: number) =>
    createHash('sha256')
      .update(
        lines
          .slice(from - 1, to)
          .map((l) => l.replace(/\/\/.*$/, '').trim())
          .filter(Boolean)
          .join(' '),
      )
      .digest('hex')
      .slice(0, 16);
  return {
    file,
    decls: blocks.map((b, i) => {
      const end = Math.max(b.line, (blocks[i + 1]?.line ?? lines.length + 1) - 1);
      return {
        symbol: `${file}#${b.name}`,
        kind: 'function',
        line: b.line,
        end,
        fingerprint: print(b.line, end),
      };
    }),
  };
}

/** The app's Dart files under `lib/`, relative to it. */
function libFiles(dir: string, rel = 'lib'): string[] {
  if (!existsSync(join(dir, rel))) return [];
  return readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? libFiles(dir, `${rel}/${e.name}`)
      : e.name.endsWith('.dart')
        ? [`${rel}/${e.name}`]
        : [],
  );
}

export const fakeCode: OpenCode = (ctx, appRoot) =>
  Promise.resolve({
    files: () => Promise.resolve(libFiles(join(ctx.cwd, appRoot)).sort()),
    fingerprint: (files) => Promise.resolve(files.map((f) => fakeFingerprint(f.file, f.content))),
    close: () => Promise.resolve(),
  });

/** The commands, with the code read by {@link fakeCode}. */
export const testCommands = (openCode: OpenCode = fakeCode) =>
  COMMANDS.map((c) =>
    c.name === 'approve'
      ? approveCommand(openCode)
      : c.name === 'export'
        ? exportCommand(openCode)
        : c.name === 'diff'
          ? diffCommand(openCode)
          : c,
  );

const examplePath = join(import.meta.dirname, '../../../schemas/v1/examples/artifacts.json');
export function example(change: (a: Artifacts) => void = () => undefined): Artifacts {
  const artifacts = Artifacts.parse(JSON.parse(readFileSync(examplePath, 'utf8')));
  artifacts.nodes = artifacts.nodes.filter((n) => n.kind !== 'policy');
  change(artifacts);
  return artifacts;
}

interface Section {
  id: string;
  title: string;
  questions?: string[];
  refs?: string[];
  body: string;
}
const section = ({ id, title, questions = [], refs = [], body }: Section) => `---
id: ${id}
type: ${id.split('.')[1] ?? ''}
title: ${title}
summary: About this.
questions: [${questions.map((q) => JSON.stringify(q)).join(', ')}]
grounded_in: [${refs.join(', ')}]
open_questions: []
status: draft
---

${body}`;

export const TASK = '.helpwright/kb/tasks/reset_your_password.md';
export const FAQ = '.helpwright/content/faq/reset_your_password.md';
export const REPORT = '.helpwright/kb/_report.md';

/** A KB and a FAQ that follow every rule, plus the code they cite. */
export function goodFiles(): Record<string, string> {
  return {
    '.helpwright/kb/overview.md': section({
      id: 'kb.overview',
      title: 'Overview',
      body: '## What the app is for\n\nShopping.\n\n## Main areas\n\n- Your account ([Sign in](screens/login.md)).\n',
    }),
    '.helpwright/kb/navigation.md': section({
      id: 'kb.navigation',
      title: 'Moving around',
      refs: ['screen.login', 'nav_section.settings'],
      body: '## Where the app opens\n\nOn the sign-in screen [ref:screen.login].\n\n## Moving between parts\n\nThe **Settings** tab [ref:nav_section.settings].\n\n## Going back\n\nUse the back button.\n',
    }),
    '.helpwright/kb/limitations.md': section({
      id: 'kb.limitations',
      title: 'Limitations',
      refs: ['permission.ios.camera'],
      body: '## Left out on purpose\n\nThe camera [ref:permission.ios.camera].\n\n## Unknowns\n\nNone.\n\n## Not reachable\n\nNone.\n',
    }),
    '.helpwright/kb/screens/login.md': section({
      id: 'kb.screen.login',
      title: 'Sign in',
      refs: [
        'screen.login',
        'action.login.forgot_password',
        'action.login.submit',
        'message.login.invalid_credentials',
        'validation.login.email_required',
      ],
      body: `## What it's for

Signing in [ref:screen.login].

## How to get here

Open the app.

## What's on it

- **Forgot password?** [ref:action.login.forgot_password]
- **Sign in** [ref:action.login.submit]. If it fails you see "Wrong email or password" [ref:message.login.invalid_credentials].
- With no email you see "Enter your email" [ref:validation.login.email_required].

## Where it leads

To [Reset your password](../tasks/reset_your_password.md).
`,
    }),
    [TASK]: section({
      id: 'kb.task.reset_your_password',
      title: 'Reset your password',
      questions: ['How do I reset my password?'],
      refs: [
        'action.login.forgot_password',
        'screen.forgot_password',
        'field.forgot_password.email',
        'action.forgot_password.send',
        'message.reset_email_sent',
      ],
      body: `## Goal

A new password.

## Steps

1. On the sign-in screen, tap **Forgot password?** [ref:action.login.forgot_password].
2. On **Reset password** [ref:screen.forgot_password], fill **Email** [ref:field.forgot_password.email] and tap **Send link** [ref:action.forgot_password.send].

## Result

You see "Check your inbox, {email}" [ref:message.reset_email_sent] and then "Link valid for 1 hour" [code:lib/reset.dart:3].

## If it doesn't work

- Try again.
`,
    }),
    '.helpwright/kb/settings/receipts.md': section({
      id: 'kb.setting.receipts',
      title: 'Scan receipts',
      questions: ['How do I scan a receipt?'],
      refs: ['screen.settings', 'action.settings.scan'],
      body: '## What it changes\n\nReceipts.\n\n## Where to find it\n\nOn the settings screen [ref:screen.settings], **扫描收据** [ref:action.settings.scan].\n\n## Options\n\nNone.\n',
    }),
    [FAQ]: `---
id: faq.reset_your_password
type: faq
kind: how_to
title: How do I reset my password?
questions:
  - How do I reset my password?
  - I forgot my password
from: kb.task.reset_your_password
grounded_in: [action.login.forgot_password]
status: draft
---

## Answer

1. On the sign-in screen, tap **Forgot password?** [ref:action.login.forgot_password].

You see "Link valid for 1 hour" [code:lib/reset.dart:3]. More is in [Reset your password](../../kb/tasks/reset_your_password.md).
`,
    [REPORT]:
      '# Helpwright run report\n\n## FAQs you skipped\n\n- kb.setting.receipts: the camera opens by itself.\n\n## For the reviewer\n\nNothing.\n',
    'lib/reset.dart': `void sent() {
  // Link valid for 2 hours
  show('Link valid '
      'for \${hours ?? 1} hour'.replaceAll('x', '1'));
  show('Link valid for 1 hour');
${'\n'.repeat(20)}  show('Later text');
}
`,
  };
}

/** Puts the artifacts and the files in a project folder. */
export function writeProject(dir: string, files: Record<string, string>, artifacts = example()) {
  writeFiles(join(dir, '.helpwright/artifacts'), artifactFiles(artifacts));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
}

/** Runs the CLI there; `ask` is the person at the terminal, if any. */
export async function runIn(dir: string, argv: string[], ask?: Io['ask'], openCode?: OpenCode) {
  let stdout = '';
  let stderr = '';
  const code = await run(
    argv,
    {
      stdout: { write: (s: string) => (stdout += s) },
      stderr: { write: (s: string) => (stderr += s) },
      env: {},
      cwd: dir,
      ...(ask ? { ask } : {}),
    },
    testCommands(openCode),
  );
  return { code, stdout, stderr };
}

/** A zip's files, by name. */
export function unzip(data: Buffer): Map<string, string> {
  const files = new Map<string, string>();
  let at = 0;
  while (data.readUInt32LE(at) === 0x04034b50) {
    const size = data.readUInt32LE(at + 18);
    const nameLength = data.readUInt16LE(at + 26);
    const extra = data.readUInt16LE(at + 28);
    const name = data.toString('utf8', at + 30, at + 30 + nameLength);
    const start = at + 30 + nameLength + extra;
    files.set(name, inflateRawSync(data.subarray(start, start + size)).toString('utf8'));
    at = start + size;
  }
  return files;
}
