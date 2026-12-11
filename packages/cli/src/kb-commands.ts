/**
 * The commands on what the agent wrote: `helpwright validate` checks it, `helpwright approve`
 * records what a person approved, `helpwright export` builds what users and support tools read.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { TOOL_NAME, type Artifacts, type DiffReport } from '@helpwright/core';
import type { Command, CommandContext } from './commands.ts';
import { ARTIFACTS_DIR, HELPWRIGHT_DIR, readConfig } from './config.ts';
import { appArg, appOption, findArtifacts, pickApp } from './inspect-commands.ts';
import {
  LOCK_FILE,
  docsVersion,
  fileHash,
  lockEntry,
  lockText,
  nextVersion,
  readFullLock,
  sharedCode,
  versionName,
  type Lock,
} from './kb/approval.ts';
import { codeChecks, codeNow, lockedFiles, withBaseline } from './kb/baseline.ts';
import { helperCode, keyFile, type Code, type OpenCode } from './kb/code.ts';
import {
  KB_DIR,
  leftOut,
  parseMarkdown,
  readFaqs,
  readKb,
  skippedQuestions,
} from './kb/documents.ts';
import { anything, diff } from './kb/diff.ts';
import { commitDay, contentCommit, exportFaqs } from './kb/export.ts';
import { exportKb } from './kb/kb-export.ts';
import { exportFaqDocs } from './kb/faq-docs.ts';
import { trustedCommit } from './kb/git.ts';
import { fixContent, withStatus } from './kb/fix.ts';
import { reviewFaqs, reviewText, type FaqReview } from './kb/review.ts';
import { SourceFiles } from './kb/source.ts';
import { validateContent, type ValidateInput, type ValidateReport } from './kb/validate.ts';
import { appDisplayName } from './dart/app-name.ts';
import { readPubspec } from './dart/pubspec.ts';
import { ExitCode, HelpwrightError, usageError, type WarningItem } from './output.ts';

/** Everything on disk these commands work on, read once. */
function load(projectDir: string, artifacts: Artifacts): ValidateInput {
  const kb = readKb(projectDir);
  if (!kb.length) {
    throw new HelpwrightError(
      'no_kb',
      `There is no KB in ${KB_DIR}/.`,
      `Ask your agent to write the user manual with the ${TOOL_NAME} skill.`,
    );
  }
  return {
    projectDir,
    artifacts,
    kb,
    faqs: readFaqs(projectDir),
    leftOut: leftOut(projectDir),
    skipped: skippedQuestions(projectDir),
    lock: readFullLock(projectDir).faqs,
    source: new SourceFiles(join(projectDir, artifacts.manifest.app.root)),
  };
}

/** The FAQs, or how to get some. */
function withFaqs(input: ValidateInput): ValidateInput {
  if (input.faqs.length) return input;
  throw new HelpwrightError(
    'no_faqs',
    'There are no FAQs.',
    `Ask your agent to write the FAQs with the ${TOOL_NAME} skill.`,
  );
}

const artifactsFor = (ctx: CommandContext, command: string) =>
  pickApp(findArtifacts(ctx.cwd), appArg(ctx), command).artifacts;

/**
 * The app version docs are for now (no build number): the last scan's, or what `pubspec.yaml` says
 * when the scan is older than it (`outdated`).
 */
function appVersionNow(
  projectDir: string,
  artifacts: Artifacts,
): { version: string | null; outdated: string | null } {
  const scanned = versionName(artifacts.manifest.app.version);
  const dir = join(projectDir, artifacts.manifest.app.root);
  if (!existsSync(join(dir, 'pubspec.yaml'))) return { version: scanned, outdated: null };
  const now = versionName(readPubspec(dir).version);
  return { version: scanned, outdated: now === scanned ? null : (now ?? 'no version') };
}

/** Refuses to stamp or ship a docs version when the scan read an older app version. */
function scanCurrent(projectDir: string, artifacts: Artifacts): string | null {
  const { version, outdated } = appVersionNow(projectDir, artifacts);
  if (outdated === null) return version;
  throw new HelpwrightError(
    'scan_outdated',
    `The app's version is now ${outdated}, but the last scan read ${version ?? 'no version'}.`,
    `Run: ${TOOL_NAME} scan`,
  );
}

// ── validate ─────────────────────────────────────────────────────────────────────────────────

type Fixed = ReturnType<typeof fixContent>;

function summary(r: ValidateReport, fixed: Fixed | null): string {
  const of = (faq: boolean) =>
    r.coverage
      .filter((c) => c.total && (c.kind === 'topics') === faq)
      .map(
        (c) => `${c.kind} ${c.covered}/${c.total}${c.left_out ? ` (${c.left_out} left out)` : ''}`,
      )
      .join(', ');
  const asked = of(true);
  const again = fixed?.reopened.length ? ` (drafts again: ${fixed.reopened.join(', ')})` : '';
  const moved = fixed?.renumbered.length
    ? `\nRenumbered moved code citations in ${fixed.renumbered.length} files`
    : '';
  return [
    ...(fixed ? [`Fixed ${fixed.fixed.length} files${again}${moved}`] : []),
    `${r.sections} KB sections, ${r.faqs} FAQs, ${r.citations.ref} facts and ${r.citations.code} code lines cited`,
    `In the manual: ${of(false) || 'nothing to cover'}`,
    ...(asked ? [`In the FAQs: ${asked}`] : []),
    r.errors.length
      ? `${r.errors.length} errors, ${r.warnings.length} warnings`
      : `No errors, ${r.warnings.length} warnings`,
  ].join('\n');
}

export const validateCommand: Command = {
  name: 'validate',
  summary:
    'Check the KB and the FAQs against the format, the artifacts and the code; --fix: first write what Helpwright can (grounded_in, repeated citations, the status of edited files)',
  usage: `${TOOL_NAME} validate [--fix] [--app <name>]`,
  options: { ...appOption, fix: { type: 'boolean' } },
  run(ctx) {
    if (ctx.args.length) throw usageError('validate takes no arguments.', 'validate');
    const artifacts = artifactsFor(ctx, 'validate');
    let input = load(ctx.cwd, artifacts);
    const fixed =
      ctx.options.fix === true
        ? fixContent(ctx.cwd, artifacts, input.lock, readFullLock(ctx.cwd))
        : null;
    if (fixed?.fixed.length) input = load(ctx.cwd, artifacts);
    const report = validateContent(input);
    const { errors, warnings, ...counts } = report;
    return {
      data: fixed ? { ...fixed, ...counts } : counts,
      text: summary(report, fixed),
      errors,
      warnings,
      exitCode: errors.length ? ExitCode.validationFailed : ExitCode.ok,
    };
  },
};

// ── approve ──────────────────────────────────────────────────────────────────────────────────

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const faqsCount = (n: number) => (n === 1 ? '1 FAQ' : `${n} FAQs`);

/** The FAQs the arguments name, each one as reviewed. */
function chosen(ctx: CommandContext, reviews: readonly FaqReview[]): FaqReview[] {
  if (ctx.options.all === true) return reviews.filter((r) => r.state !== 'approved');
  const ids = new Set(ctx.args.map((a) => (a.startsWith('faq.') ? a : `faq.${a}`)));
  return [...ids].map((id) => {
    const found = reviews.find((r) => r.id === id);
    if (!found)
      throw new HelpwrightError(
        'unknown_faq',
        `There is no FAQ ${id}.`,
        `Run: ${TOOL_NAME} approve`,
      );
    return found;
  });
}

/**
 * Whether approving `ready` changes what is approved: the text of an approved FAQ, a FAQ approved
 * or one gone. Approving again a text already approved doesn't.
 */
function approvalChanges(input: ValidateInput, lock: Lock, ready: readonly FaqReview[]): boolean {
  const present = new Set(input.faqs.map((d) => (d.meta as { id?: unknown } | null)?.id));
  const before = Object.fromEntries(Object.entries(lock.faqs).map(([id, f]) => [id, f.file]));
  const after = Object.fromEntries(Object.entries(before).filter(([id]) => present.has(id)));
  for (const r of ready) after[r.id] = fileHash(withStatus(r.doc.source, 'approved'));
  const text = (m: Record<string, string>) => JSON.stringify(Object.entries(m).sort());
  return text(before) !== text(after);
}

/** Writes the approval: the files first, so a lock never says more than they do. */
async function approve(
  input: ValidateInput,
  faqs: readonly FaqReview[],
  code: Code,
  version: { appVersion: string | null; docsRevision: number },
  acknowledgeShared = false,
): Promise<WarningItem[]> {
  const { projectDir, artifacts, source } = input;
  for (const f of faqs)
    if (readFileSync(join(projectDir, f.doc.path), 'utf8') !== f.doc.source)
      throw new HelpwrightError(
        'changed_meanwhile',
        `${f.doc.path} was changed while you were reading it. Nothing was approved.`,
        `Run the command again.`,
      );
  const present = new Map(
    input.faqs.flatMap((d) => {
      const id = (d.meta as { id?: unknown } | null)?.id;
      return typeof id === 'string' ? [[id, d] as const] : [];
    }),
  );
  const approved = faqs.map((f) => {
    const text = withStatus(f.doc.source, 'approved');
    const faq = parseMarkdown(f.doc.path, text);
    const section = input.kb.find((d) => d.path === f.section);
    return { id: f.id, faq, section, entry: lockEntry(faq, section, artifacts, source) };
  });
  // The baseline is worked out before anything is written: reading the code may fail.
  const { lock, warnings } = await withBaseline({
    projectDir,
    artifacts,
    source,
    old: readFullLock(projectDir),
    present,
    approved,
    code,
    acknowledgeShared,
  });
  for (const a of approved) writeFileSync(join(projectDir, a.faq.path), a.faq.source);
  writeFileSync(join(projectDir, LOCK_FILE), lockText({ ...lock, ...version }));
  return warnings;
}

/**
 * Approved FAQs whose code changed since become `check`; without the code, a warning.
 * Shared code that changed is returned on its own: it isn't a reason to re-read every FAQ.
 */
async function withCodeChecks(
  ctx: CommandContext,
  input: ValidateInput,
  reviews: FaqReview[],
  openCode: OpenCode,
): Promise<{ warnings: WarningItem[]; shared: string[]; reformatted: Set<string> }> {
  const lock: Lock = readFullLock(input.projectDir);
  const files = lockedFiles(lock);
  const reformatted = new Set<string>();
  if (!files.length) return { warnings: [], shared: [], reformatted };
  const code = await openCode(ctx, input.artifacts.manifest.app.root);
  try {
    const now = await codeNow(
      code,
      join(input.projectDir, input.artifacts.manifest.app.root),
      files,
    );
    const checks = codeChecks(lock, now, sharedCode(input.artifacts));
    // Cited lines whose text changed only by reformatting: the declarations the FAQ rests on in
    // those files have the tokens they were approved with, so it is still as approved.
    const window = /^the code at (.+):\d+-\d+ changed$/;
    for (const r of reviews) {
      if (r.state !== 'changed') continue;
      const inFiles = r.reasons.map((x) => window.exec(x)?.[1]);
      const deps = lock.faqs[r.id]?.code_deps ?? [];
      const same = inFiles.every(
        (f) =>
          f !== undefined &&
          deps.some((k) => keyFile(k) === f) &&
          deps
            .filter((k) => keyFile(k) === f)
            .every(
              (k) =>
                lock.fingerprints[k] !== undefined && now.prints.get(k) === lock.fingerprints[k],
            ),
      );
      if (!same) continue;
      r.state = 'approved';
      r.reasons = [];
      r.check = r.check.filter((c) => !c.startsWith('since you approved it, the code at'));
      reformatted.add(r.id);
    }
    for (const r of reviews) {
      const changed = r.state === 'approved' ? checks.faqs.get(r.id) : undefined;
      if (!changed) continue;
      r.state = 'check';
      r.reasons = changed.map((k) => `the code behind it changed: ${k}`);
      r.check.push(...r.reasons.map((x) => `since you approved it, ${x}`));
    }
    return { warnings: [], shared: checks.shared, reformatted };
  } catch (err) {
    const why = err instanceof Error ? (err.message.split('\n')[0] ?? '') : String(err);
    return {
      warnings: [
        {
          code: 'code_not_checked',
          message: `The code behind the approved FAQs was not compared with what was approved (${why}).`,
          fix: `Run ${TOOL_NAME} scan to see what is wrong.`,
        },
      ],
      shared: [],
      reformatted,
    };
  } finally {
    await code.close();
  }
}

export const approveCommand = (openCode: OpenCode = helperCode): Command => ({
  name: 'approve',
  summary:
    'List the FAQs that wait for approval, with what to check; with ids or --all: approve them (asks for a typed yes; --yes when the person already said yes, such as to their agent)',
  usage: `${TOOL_NAME} approve [<id>... | --all] [--yes] [--app <name>]`,
  options: { ...appOption, all: { type: 'boolean' }, yes: { type: 'boolean' } },
  async run(ctx) {
    const all = ctx.options.all === true;
    const yes = ctx.options.yes === true;
    if (all && ctx.args.length)
      throw usageError('approve takes FAQ ids or --all, not both.', 'approve');
    if (yes && !all && !ctx.args.length)
      throw usageError('--yes approves what you name: add FAQ ids or --all.', 'approve');
    const input = withFaqs(load(ctx.cwd, artifactsFor(ctx, 'approve')));
    const reviews = reviewFaqs(input, validateContent(input));
    const { warnings: codeWarnings, shared } = await withCodeChecks(ctx, input, reviews, openCode);
    const waiting = reviews.filter((r) => r.state !== 'approved');
    const approvedIds = (rs: readonly FaqReview[]) =>
      rs.filter((r) => r.state === 'approved').map((r) => r.id);
    const entries = (rs: readonly FaqReview[]) =>
      rs.map(({ id, doc, title, state, reasons, check, errors, answer }) => ({
        id,
        file: doc.path,
        title,
        state,
        reasons,
        check,
        answer,
        errors: errors.map(({ code, message, fix }) => ({ code, message, fix })),
      }));

    const lock = readFullLock(input.projectDir);
    const current = docsVersion(lock);

    if (!all && !ctx.args.length) {
      const ready = waiting.filter((r) => !r.errors.length).length;
      const { version, outdated } = appVersionNow(input.projectDir, input.artifacts);
      const restamp =
        outdated === null &&
        approvedIds(reviews).length > 0 &&
        (lock.docsRevision === undefined || (lock.appVersion ?? null) !== version);
      const lines = [
        ...waiting.map((r) => `${reviewText(r, false)}\n`),
        `${approvedIds(reviews).length} of ${faqsCount(reviews.length)} approved, ${waiting.length} waiting (${waiting.length - ready} with errors)`,
        `Docs version: ${current ?? 'none yet'}${outdated !== null ? ` (the app's version is now ${outdated}: run ${TOOL_NAME} scan first)` : restamp ? ` (the app is ${version ?? 'without a version'} now: ${TOOL_NAME} approve --all stamps the approved docs as ${docsVersion({ ...lock, ...nextVersion(lock, version, false) }) ?? ''})` : ''}`,
        ...(shared.length
          ? [
              `Shared code changed since approval (${shared.join(', ')}): ${TOOL_NAME} diff lists it once; ${TOOL_NAME} approve --all records it once you have looked.`,
            ]
          : []),
        ...(ready ? [`To approve them, in a terminal: ${TOOL_NAME} approve <id>... | --all`] : []),
      ];
      return {
        data: {
          waiting: entries(waiting),
          approved: approvedIds(reviews),
          docs_version: current,
        },
        text: lines.join('\n'),
        warnings: codeWarnings,
      };
    }

    // --yes is the person's yes given elsewhere (to their agent in chat): the question is skipped.
    const ask = yes ? () => Promise.resolve('yes') : ctx.ask;
    if (!ask)
      throw new HelpwrightError(
        'not_interactive',
        `${TOOL_NAME} approve asks for a typed yes, and there is no terminal to ask in.`,
        `Run it in a terminal, or add --yes once the person has said to approve: ${TOOL_NAME} approve ${all ? '--all' : ctx.args.join(' ')} --yes`,
      );
    const picked = chosen(ctx, reviews);
    const blocked = picked.filter((r) => r.errors.length);
    if (blocked.length && !all)
      throw HelpwrightError.of(
        blocked.flatMap((r) => r.errors) as [FaqReview['errors'][0]],
        ExitCode.validationFailed,
      );
    const ready = picked.filter((r) => r.state !== 'approved' && !r.errors.length);
    const errors = blocked.flatMap((r) => r.errors);
    const exitCode = errors.length ? ExitCode.validationFailed : ExitCode.ok;
    const none = (text: string) => ({
      data: { approved: [], blocked: blocked.map((r) => r.id) },
      text,
      errors,
      exitCode,
    });
    // A lock from before code baselines has none: --all records it for the approved FAQs too,
    // with what they were approved on (their state says it is all as approved).
    const unbased =
      all && lock.commit === undefined
        ? reviews.filter((r) => r.state === 'approved' && !lock.faqs[r.id]?.code_deps)
        : [];
    const acknowledge = all && shared.length > 0;
    const appVersion = scanCurrent(input.projectDir, input.artifacts);
    const version = nextVersion(lock, appVersion, approvalChanges(input, lock, ready));
    const next = docsVersion({ ...lock, ...version }) ?? '';
    const stamp =
      approvedIds(reviews).length > 0 &&
      (lock.docsRevision !== version.docsRevision || (lock.appVersion ?? null) !== appVersion);
    if (!ready.length && !unbased.length && !acknowledge && !stamp)
      return none(blocked.length ? 'No FAQ can be approved.' : 'Already approved, nothing to do.');
    if (ready.length) {
      for (const r of ready) ctx.stderr.write(`${reviewText(r, true)}\n\n`);
      const answer = await ask(`Approve ${faqsCount(ready.length)} as docs ${next}? Type yes: `);
      if (answer.trim().toLowerCase() !== 'yes') return none('Nothing approved.');
    } else if (stamp) {
      const answer = await ask(
        `Record the approved docs as ${next} (were ${current ?? 'without a version'})? Type yes: `,
      );
      if (answer.trim().toLowerCase() !== 'yes') return none('Nothing stamped.');
    }
    const code = await openCode(ctx, input.artifacts.manifest.app.root);
    let warnings: WarningItem[];
    try {
      warnings = await approve(input, [...ready, ...unbased], code, version, all);
    } finally {
      await code.close();
    }
    const based = [
      ...(unbased.length
        ? [
            `Recorded the code baseline of ${faqsCount(unbased.length)} approved before it was kept.`,
          ]
        : []),
      ...(acknowledge
        ? [`Recorded the new code of ${plural(shared.length, 'shared function')}.`]
        : []),
    ]
      .map((x) => ` ${x}`)
      .join('');
    return {
      data: {
        approved: ready.map((r) => r.id),
        blocked: blocked.map((r) => r.id),
        baseline: unbased.map((r) => r.id),
        docs_version: next,
      },
      text: `${ready.length ? `Approved ${faqsCount(ready.length)}.` : stamp ? 'Stamped the approved docs.' : 'Nothing new to approve.'}${based} Docs version: ${next}. Tell your agent, or run: ${TOOL_NAME} export`,
      errors,
      warnings: [...codeWarnings, ...warnings],
      exitCode,
    };
  },
});

// ── diff ─────────────────────────────────────────────────────────────────────────────────────

function diffText(r: DiffReport): string {
  const { code, facts, files } = r.counts;
  const what = [
    code.changed && `${code.changed} changed`,
    code.added && `${code.added} added`,
    code.removed && `${code.removed} removed`,
  ].filter(Boolean);
  const factWords = [
    facts.added && `${facts.added} added`,
    facts.removed && `${facts.removed} removed`,
    facts.meaning && `${facts.meaning} changed`,
    facts.text && `${facts.text} text only`,
  ].filter(Boolean);
  const base = r.base.commit
    ? `Compared with ${r.base.commit.slice(0, 12)}${r.base.from === 'lock' ? ' (the approved commit)' : ''}: ${plural(files, 'file')} changed`
    : 'Compared with what content.lock says was approved (no base commit)';
  const head = [
    `${base}; declarations: ${what.join(', ') || 'none changed'}; facts: ${factWords.join(', ') || 'none changed'}`,
    ...r.notes.map((n) => `Note: ${n}`),
  ];
  const lines = (c: DiffReport['unlinked'][number]) =>
    `${c.symbol} ${c.change} (lines ${c.lines[0]}-${c.lines[1]})`;
  const group = (title: string, items: string[]) =>
    items.length ? ['', `${title}:`, ...items.map((i) => `  ${i}`)] : [];
  const body = [
    ...group(
      'Stale: rewrite',
      r.stale.flatMap((s) => [
        `${s.file} (${s.id}): ${[...s.reasons, ...s.code.map(lines)].join('; ')}`,
        ...s.read.map((x) => `  ${x}`),
      ]),
    ),
    ...group(
      'Check: read the change, edit only if what users see or do changed',
      r.check.flatMap((c) => [
        `${c.file} (${c.id}): ${[...c.code.map(lines), ...c.reasons].join('; ')}`,
        ...c.read.map((x) => `  ${x}`),
      ]),
    ),
    ...group(
      'New, not documented yet',
      r.new.map((n) => (n.screen && n.screen !== n.id ? `${n.id} (on ${n.screen})` : n.id)),
    ),
    ...group(
      'Shared code changed: look once',
      r.shared.map(
        (s) =>
          `${lines(s)}: reached by ${s.actions} actions on ${plural(s.screens.length, 'screen')}`,
      ),
    ),
    ...group('Unlinked code: no fact or screen leads to it, look once', r.unlinked.map(lines)),
    ...group(
      `Moved citations: ${TOOL_NAME} validate --fix renumbers them`,
      r.moved.map(
        (m) =>
          `${m.doc}: ${m.file}:${m.line} → ${m.to ?? '? (the code was reformatted: find the line by hand)'}`,
      ),
    ),
    ...group(
      "Not read: doesn't parse",
      r.not_read.map((n) => `${n.file}: ${n.why}`),
    ),
  ];
  return [...head, ...(body.length ? body : ['', 'Nothing to update.'])].join('\n');
}

export const diffCommand = (openCode: OpenCode = helperCode): Command => ({
  name: 'diff',
  summary:
    'After helpwright scan: list the KB sections and FAQs a code change made stale, those to check, and what is new',
  usage: `${TOOL_NAME} diff [--base <ref>] [--app <name>]`,
  options: { ...appOption, base: { type: 'string' } },
  async run(ctx) {
    if (ctx.args.length) throw usageError('diff takes no arguments.', 'diff');
    const found = pickApp(findArtifacts(ctx.cwd), appArg(ctx), 'diff');
    const input = load(ctx.cwd, found.artifacts);
    const base = typeof ctx.options.base === 'string' ? ctx.options.base : undefined;
    if (base !== undefined && !trustedCommit(ctx.cwd, base))
      throw new HelpwrightError(
        'bad_base',
        `--base ${base} is not a commit git has here.`,
        `Name a commit or branch: ${TOOL_NAME} diff --base main`,
      );
    const code = await openCode(ctx, found.artifacts.manifest.app.root);
    let report: DiffReport;
    try {
      report = await diff({
        projectDir: ctx.cwd,
        artifactsDir: found.dir,
        artifacts: found.artifacts,
        kb: input.kb,
        faqs: input.faqs,
        lock: readFullLock(ctx.cwd),
        leftOut: input.leftOut,
        source: input.source,
        base,
        exclude: readConfig(ctx.cwd)?.exclude?.paths ?? [],
        code,
      });
    } finally {
      await code.close();
    }
    const lock = readFullLock(ctx.cwd);
    const approvedAs = docsVersion(lock);
    const appVersion = versionName(found.artifacts.manifest.app.version);
    if (approvedAs !== null && (lock.appVersion ?? null) !== appVersion)
      report.notes.push(
        `The approved docs are ${approvedAs}; the app is ${appVersion ?? 'without a version'} now. Approving stamps them with it.`,
      );
    return {
      data: report,
      text: diffText(report),
      exitCode: anything(report) ? ExitCode.stale : ExitCode.ok,
    };
  },
});

// ── export ───────────────────────────────────────────────────────────────────────────────────

/** For support platforms and AI tools: the KB and the FAQs as Markdown and Word. */
const SUPPORT_DIR = `${HELPWRIGHT_DIR}/export/support`;
/** For the app: the FAQs as JSON. */
const APP_FILE = `${HELPWRIGHT_DIR}/export/faq.json`;
/** How many of a list `helpwright export` names before "and n more". */
const SHOWN = 20;

const listed = (lines: readonly string[]) => [
  ...lines.slice(0, SHOWN),
  ...(lines.length > SHOWN ? [`  and ${lines.length - SHOWN} more`] : []),
];

interface Planned {
  path: string;
  data: Buffer;
}

/** The KB as `kb.md` and `kb.docx`, not written yet; refused while validate finds KB errors. */
function planKb(
  ctx: CommandContext,
  input: ValidateInput,
  report: ValidateReport,
  dir: string,
  app: string,
  appVersion: string | null,
) {
  // The KB has no approval yet: a KB that passes validate stands in for one.
  const errors = report.errors.filter((e) => e.file.startsWith(`${KB_DIR}/`));
  if (errors.length)
    throw new HelpwrightError(
      'kb_invalid',
      `The KB has ${plural(errors.length, 'error')}, so nothing is exported:\n${listed(
        errors.map((e) => `  ${e.message}`),
      ).join('\n')}`,
      `Ask your agent to fix them (${TOOL_NAME} validate lists them all), then export again.`,
    );
  const { artifacts } = input;
  const commit = contentCommit(ctx.cwd, [ARTIFACTS_DIR, KB_DIR]);
  const result = exportKb(input.kb, {
    app,
    version: appVersion,
    date: commit === null ? null : commitDay(ctx.cwd, commit),
    locale: artifacts.manifest.default_locale,
  });
  const files: Planned[] = [
    { path: join(dir, 'kb.md'), data: Buffer.from(result.markdown, 'utf8') },
    { path: join(dir, 'kb.docx'), data: result.docx },
  ];
  return { files, result, committed: commit !== null };
}

/**
 * The approved FAQs as JSON, not written yet. Refused while a FAQ waits for approval (the export
 * would leave it out) or the approved docs carry another app version.
 */
async function planFaqs(
  ctx: CommandContext,
  input: ValidateInput,
  report: ValidateReport,
  out: { file: string; dir: string; app: string },
  appVersion: string | null,
  openCode: OpenCode,
) {
  const commit = contentCommit(ctx.cwd);
  // Approved FAQs whose code changed since ship until approved again, with a warning: a change
  // to a helper many screens share must not empty the export. Code only reformatted
  // since is still as approved.
  const reviews = reviewFaqs(input, report);
  const { warnings, reformatted } = await withCodeChecks(ctx, input, reviews, openCode);
  const lock = readFullLock(ctx.cwd);
  if (
    Object.keys(lock.faqs).length &&
    (lock.docsRevision === undefined || (lock.appVersion ?? null) !== appVersion)
  )
    throw new HelpwrightError(
      'docs_version',
      lock.docsRevision === undefined
        ? `The approved docs have no version yet, so nothing says which app version they are for (${appVersion ?? 'no version'}).`
        : `The approved docs are ${docsVersion(lock) ?? ''}, but the app is ${appVersion ?? 'without a version'} now.`,
      `A person stamps them with the app's version, in a terminal: ${TOOL_NAME} approve --all`,
    );
  const { document, skipped } = exportFaqs(input, commit, lock, reformatted);
  if (skipped.length) {
    const errorsOf = new Map(reviews.map((r) => [r.id, r.errors.length]));
    const lines = skipped.map((s) => {
      const errors = errorsOf.get(s.id) ?? 0;
      const why = [...(errors ? [plural(errors, 'error')] : []), ...s.reasons];
      return `  ${s.id}: ${s.state}${why.length ? ` (${why.join('; ')})` : ''}`;
    });
    throw new HelpwrightError(
      'approval_pending',
      `${faqsCount(skipped.length)} ${skipped.length === 1 ? "isn't" : "aren't"} ready, so nothing is exported (the export would leave ${skipped.length === 1 ? 'it' : 'them'} out):\n${listed(lines).join('\n')}`,
      `Ask your agent to fix any errors, then a person approves them in a terminal (${TOOL_NAME} approve), then export again.`,
    );
  }
  // Every FAQ is approved here, so there is a document.
  const exported = document as NonNullable<typeof document>;
  const check = reviews.filter((r) => r.state === 'check');
  const version = docsVersion(lock) ?? '';
  const docs = exportFaqDocs(exported, { app: out.app, version });
  return {
    file: { path: out.file, data: Buffer.from(`${JSON.stringify(exported, null, 2)}\n`, 'utf8') },
    support: [
      { path: join(out.dir, 'faq.md'), data: Buffer.from(docs.markdown, 'utf8') },
      { path: join(out.dir, 'faq.docx'), data: docs.docx },
    ],
    document: exported,
    version,
    committed: commit !== null,
    warnings: [
      ...warnings,
      ...(check.length
        ? [
            {
              code: 'code_changed',
              message: `Exported, but the code behind them changed since they were approved: ${check.map((r) => `${r.id} (${r.reasons.map((x) => x.replace('the code behind it changed: ', '')).join(', ')})`).join('; ')}.`,
              fix: `Ask your agent to update the docs (${TOOL_NAME} diff), then approve them again.`,
            },
          ]
        : []),
    ],
  };
}

/** `--support-out` / `--app-out`, or the defaults; refused when a folder is a file or the reverse. */
function exportPaths(ctx: CommandContext): { supportDir: string; appFile: string } {
  const option = (name: string, fallback: string) => {
    const value = ctx.options[name];
    return typeof value === 'string' ? value : fallback;
  };
  const supportOut = option('support-out', SUPPORT_DIR);
  const appOut = option('app-out', APP_FILE);
  const supportDir = resolve(ctx.cwd, supportOut);
  const appFile = resolve(ctx.cwd, appOut);
  if (!supportOut || (existsSync(supportDir) && !statSync(supportDir).isDirectory()))
    throw new HelpwrightError(
      'bad_out',
      `--support-out "${supportOut}" is a file, not a folder.`,
      `Run: ${TOOL_NAME} export --support-out ${join(dirname(supportOut || '.'), 'support')}`,
    );
  if (!appOut || appOut.endsWith('/') || (existsSync(appFile) && statSync(appFile).isDirectory()))
    throw new HelpwrightError(
      'bad_out',
      `--app-out "${appOut}" is not a file.`,
      `Run: ${TOOL_NAME} export --app-out ${join(appOut || '.', 'faq.json')}`,
    );
  return { supportDir, appFile };
}

/** Writes what changed; the paths it wrote. */
function writePlanned(files: readonly Planned[]): Set<string> {
  const changed = files.filter((f) => !existsSync(f.path) || !readFileSync(f.path).equals(f.data));
  for (const f of changed) {
    mkdirSync(dirname(f.path), { recursive: true });
    writeFileSync(f.path, f.data);
  }
  return new Set(changed.map((f) => f.path));
}

/**
 * `helpwright export`: for support platforms and AI tools, the KB and (when there are FAQs) the approved
 * FAQs as Markdown and Word; for the app, the approved FAQs as JSON. Everything is checked before
 * anything is written.
 */
export const exportCommand = (openCode: OpenCode = helperCode): Command => ({
  name: 'export',
  summary:
    'Write the KB and the approved FAQs as .md and .docx for support tools, and the FAQs as JSON for the app (refused while a FAQ waits for approval)',
  usage: `${TOOL_NAME} export [--support-out <folder>] [--app-out <file>] [--app <name>]`,
  options: { ...appOption, 'support-out': { type: 'string' }, 'app-out': { type: 'string' } },
  async run(ctx) {
    if (ctx.args.length)
      throw usageError(
        'export takes no arguments: it writes the KB and the approved FAQs together.',
        'export',
      );
    const { supportDir, appFile } = exportPaths(ctx);
    const artifacts = artifactsFor(ctx, 'export');
    const input = load(ctx.cwd, artifacts);
    const appVersion = scanCurrent(ctx.cwd, artifacts);
    const report = validateContent(input);
    const app = appDisplayName(
      join(ctx.cwd, artifacts.manifest.app.root),
      artifacts.manifest.app.name,
    );
    const kb = planKb(ctx, input, report, supportDir, app, appVersion);
    const faq = input.faqs.length
      ? await planFaqs(
          ctx,
          input,
          report,
          { file: appFile, dir: supportDir, app },
          appVersion,
          openCode,
        )
      : null;
    const written = writePlanned([...kb.files, ...(faq ? [faq.file, ...faq.support] : [])]);

    const shown = (p: string) => {
      const rel = relative(ctx.cwd, p);
      return rel && !rel.startsWith('..') ? rel : p;
    };
    const line = (files: readonly Planned[], what: string) =>
      `  ${files.some((f) => written.has(f.path)) ? 'Wrote' : 'No change in'} ${files.map((f) => shown(f.path)).join(' and ')}: ${what}`;
    const locale = artifacts.manifest.default_locale;
    const { result } = kb;
    const faqs = faq ? faqsCount(faq.document.faqs.length) : '';
    const text = [
      ...(faq
        ? [
            'For the app:',
            line([faq.file], `${faqs} (${faq.document.locale}, docs ${faq.version})`),
          ]
        : []),
      'For support tools (upload the .docx files to Intercom Fin, Freshdesk Freddy, Gorgias or HubSpot; the .md files suit HubSpot, file syncs and any AI tool):',
      line(kb.files, `${plural(result.sections.length, 'section')} (${locale})`),
      ...(faq ? [line(faq.support, faqs)] : []),
      ...(result.dropped.length
        ? [
            `  Left out of the KB for users: ${plural(result.dropped.length, '"Unknown" note')}`,
            ...listed(result.dropped.map((d) => `    ${d.id}: ${d.text}`)),
          ]
        : []),
      ...(faq ? [] : ['No FAQs yet: only the KB is exported.']),
    ];
    const notCommitted = !kb.committed || (faq !== null && !faq.committed);
    const paths = (files: readonly Planned[]) => files.map((f) => shown(f.path));
    const writtenOf = (files: readonly Planned[]) =>
      paths(files.filter((f) => written.has(f.path)));
    return {
      data: {
        kb: {
          files: paths(kb.files),
          written: writtenOf(kb.files),
          sections: result.sections,
          left_out: result.dropped,
        },
        faq: faq
          ? {
              file: shown(faq.file.path),
              written: written.has(faq.file.path),
              support: { files: paths(faq.support), written: writtenOf(faq.support) },
              export: faq.document,
            }
          : null,
      },
      text: text.join('\n'),
      warnings: [
        ...(notCommitted
          ? [
              {
                code: 'not_committed',
                message: `${HELPWRIGHT_DIR}/ is not committed to git as it is, so the exports carry no commit${faq ? ' (generated_from is null)' : ''} and no date.`,
                fix: `Commit ${HELPWRIGHT_DIR}/, then export again.`,
              },
            ]
          : []),
        ...(faq?.warnings ?? []),
      ],
    };
  },
});
