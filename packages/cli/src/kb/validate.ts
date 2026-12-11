/**
 * `helpwright validate`: checks the KB and the FAQs against the formats in `skills/helpwright/`, the
 * artifacts and the app's code. Deterministic and read-only. An **error** is something wrong that
 * the writer can fix; a **warning** is something a person (or the writer) should look at.
 */
import { existsSync } from 'node:fs';
import { join, posix } from 'node:path';
import {
  FAQ_HEADINGS,
  FaqFrontmatter,
  KB_TYPES,
  KbFrontmatter,
  TOOL_NAME,
  kbFile,
  unescapeMarkdown,
  validate as check,
  type Artifacts,
  type Citation,
  type Heading,
  type KbType,
} from '@helpwright/core';
import type * as z from 'zod';
import { similarIds } from '../artifacts/inspect.ts';
import type { ErrorItem } from '../output.ts';
import { isApproved, type LockedFaqs } from './approval.ts';
import {
  FAQ_DIR,
  KB_DIR,
  LINK,
  REPEATED_CITATION,
  REPORT_FILE,
  groundedIds,
  lineAt,
  linkedFile,
  type Document,
} from './documents.ts';
import { developerWords, onlyPoints, placeholders, renderAnswer } from './render.ts';
import type { SourceFiles } from './source.ts';
import { FactTexts, NEAR_LINES, findInCode, matchesText, quotesPart } from './texts.ts';

export interface ValidateInput {
  projectDir: string;
  artifacts: Artifacts;
  kb: readonly Document[];
  faqs: readonly Document[];
  /** Ids the report explains as left out (`leftOut`). */
  leftOut: ReadonlySet<string>;
  /** The report's list of sections that get no FAQ, each bullet as compared (`skippedQuestions`). */
  skipped: readonly string[];
  /** What a person approved. */
  lock: LockedFaqs;
  source: SourceFiles;
}

/** A problem, and the file it is in. */
export interface Finding extends ErrorItem {
  file: string;
}

/** How much of what the manual must cover is in it, and of what the FAQs must answer in them. */
export interface Coverage {
  kind: 'screens' | 'flows' | 'errors' | 'permissions' | 'topics';
  total: number;
  covered: number;
  left_out: number;
}

export interface ValidateReport {
  sections: number;
  faqs: number;
  citations: { ref: number; code: number };
  coverage: Coverage[];
  errors: Finding[];
  warnings: Finding[];
}

const KB_KEYS = Object.keys(KbFrontmatter.shape);
const FAQ_KEYS = Object.keys(FaqFrontmatter.shape);
const FIX = `${TOOL_NAME} validate --fix`;
/** "Unknown: what it shows", "Unknown whether …" and "Unknown.", not a text the app shows. */
export const UNKNOWN =
  /(?<!["“*\p{L}])Unknown(?=[:.]| (?:what|whether|how|where|which|when|who|why|if|the|exactly)\b)/u;
/**
 * Sections users always have FAQs about: a task (how to do it), troubleshooting (a way of
 * getting stuck) and a permission (why it asks, what if they say no). Other questions are chosen
 * by what users ask, not counted.
 */
const MUST_ASK: ReadonlySet<KbType> = new Set(['task', 'troubleshooting', 'permission']);

export function validateContent(input: ValidateInput): ValidateReport {
  const { artifacts, kb, faqs, projectDir, source } = input;
  const errors: Finding[] = [];
  const warnings: Finding[] = [];
  const nodes = new Map(artifacts.nodes.map((n) => [n.id, n]));
  const ids = new Set(nodes.keys());
  const flows = new Set(artifacts.derived.flows.map((f) => f.id));
  const texts = new FactTexts(artifacts);
  const count = { ref: 0, code: 0 };
  // Names only code has: not a plain word (`Login`), nor a name the app shows (its own, a product's).
  const shown = new Set(
    artifacts.nodes.flatMap((n) =>
      n.kind === 'string' ? Object.values(n.values).flatMap((v) => v.match(/\w+/g) ?? []) : [],
    ),
  );
  const symbols = new Set(
    artifacts.nodes.flatMap((n) =>
      ('source' in n ? (n.source.symbol ?? '') : '')
        .split('.')
        .filter((x) => /[a-z][A-Z]/.test(x) && !shown.has(x)),
    ),
  );

  type Where = Document | { path: string };
  const add =
    (list: Finding[]) =>
    (code: string, at: Where, index: number | null, message: string, fix: string) => {
      const line = index === null || !('body' in at) ? '' : `:${lineAt(at, index)}`;
      list.push({ code, message: `${at.path}${line}: ${message}`, fix, file: at.path });
    };
  const error = add(errors);
  const warn = add(warnings);

  /** Frontmatter: valid YAML, the right keys in order, valid values. Null when it isn't. */
  function frontmatter<S extends z.ZodType>(
    doc: Document,
    schema: S,
    keys: readonly string[],
    format: string,
  ): z.output<S> | null {
    if (doc.problem !== null) {
      error(
        'frontmatter',
        doc,
        null,
        doc.problem,
        `Write the frontmatter as ${format} says. Quote a value that contains ": " or starts with a special character.`,
      );
      return null;
    }
    const r = check(schema, doc.meta);
    if (!r.ok) {
      for (const i of r.issues)
        error(
          'frontmatter',
          doc,
          null,
          `${i.path}: ${i.message}`,
          `Use exactly these keys, in this order: ${keys.join(', ')} (${format}).`,
        );
      return null;
    }
    const expected = keys.filter((k) => doc.keys.includes(k));
    if (expected.join() !== doc.keys.join())
      error(
        'frontmatter',
        doc,
        null,
        `its keys are in the order ${doc.keys.join(', ')}`,
        `Put them in this order: ${expected.join(', ')}.`,
      );
    return r.value;
  }

  function headings(doc: Document, expected: readonly Heading[], format: string) {
    const first = /\S/.exec(doc.body);
    const found = [...doc.body.matchAll(/^##[ \t]+(.+?)[ \t]*$/gm)];
    const names = found.map((m) => m[1] ?? '');
    const allowed = expected.map((h) => h.title);
    const want = expected.filter((h) => !h.optional || names.includes(h.title)).map((h) => h.title);
    if (names.join('\n') !== want.join('\n')) {
      const extra = names.filter((n) => !allowed.includes(n));
      const missing = want.filter((n) => !names.includes(n));
      const what = [
        extra.length
          ? `has ${extra.map((x) => `"## ${x}"`).join(', ')}, which its type doesn't have`
          : '',
        missing.length ? `lacks ${missing.map((x) => `"## ${x}"`).join(', ')}` : '',
      ].filter(Boolean);
      error(
        'headings',
        doc,
        null,
        what.length
          ? what.join(' and ')
          : `its headings are repeated or out of order (${names.join(', ')})`,
        `Use exactly these headings, in this order: ${want.map((x) => `## ${x}`).join(', ')} (${format}). Use ### under them for more structure.`,
      );
    } else if (first && first.index !== found[0]?.index) {
      error(
        'headings',
        doc,
        first.index,
        'has text before its first heading',
        `Move it under "## ${want[0] ?? ''}".`,
      );
    }
    found.forEach((m, i) => {
      const end = found[i + 1]?.index ?? doc.body.length;
      if (!/\S/.test(doc.body.slice(m.index + m[0].length, end)))
        error(
          'headings',
          doc,
          m.index,
          `nothing is written under "## ${m[1] ?? ''}"`,
          'Write what it says, or that there is nothing ("None.").',
        );
    });
  }

  /** The words written right before a ref are its fact's: in bold exactly, in quotes maybe a part. */
  function refText(doc: Document, c: Citation & { kind: 'ref' }, text: string) {
    const known = texts.of(c.id);
    if (!known.length) {
      warn(
        'ui_text',
        doc,
        c.index,
        `"${text}" is written as the text of ${c.id}, which has no text in the artifacts`,
        'If the app shows these words, cite where the code has them ([code:…]). If it is an icon or data, describe it without bold or quotes.',
      );
      return;
    }
    if (texts.onlyCandidate(c.id, text)) {
      warn(
        'candidate',
        doc,
        c.index,
        `"${text}" may be the label of ${c.id}: the scan couldn't read it`,
        'Find the label in the code and cite its line too ([code:…]). A person checks it when approving.',
      );
      return;
    }
    if (known.some((t) => matchesText(text, t) || (c.quoted && quotesPart(text, t)))) return;
    const same = texts.with(text, c.id).slice(0, 3).join(', ');
    const one = known.length === 1 ? JSON.stringify(known[0]) : 'one of its texts';
    const listed = known.slice(0, 3).map((t) => JSON.stringify(t));
    if (known.length > 3) listed.push('…');
    error(
      'ui_text',
      doc,
      c.index,
      `"${text}" is not the text of ${c.id}: ${listed.join(', ')}`,
      `Write ${one} exactly, or cite ${same ? `the fact that has these words (${same}) right after them` : 'the fact or code line that has these words'}.`,
    );
  }

  /** The fact whose text this is and that Helpwright found at these lines; what users see comes first. */
  const factAt = (text: string, file: string, from: number, to: number) =>
    texts.with(text).find((id) => {
      const at = nodes.get(id)?.source;
      return at?.file === file && at.line >= from - NEAR_LINES && at.line <= to + NEAR_LINES;
    });

  /** Citations: written right, pointing at facts and lines that exist, next to the right words. */
  function citations(doc: Document, grounded: readonly string[] | null) {
    for (const m of doc.malformed)
      error(
        'citation',
        doc,
        m.index,
        `${m.raw} is not a citation`,
        'Write one fact or place per citation: [ref:<artifact id>], [code:<file>:<line>] or [code:<file>:<line>-<line>].',
      );
    for (const m of doc.body.matchAll(REPEATED_CITATION))
      error('citation', doc, m.index, `${m[1] ?? ''} is written twice in a row`, `Run ${FIX}.`);
    const notThere: string[] = [];
    const known = new Map<string, string>();
    for (const c of doc.citations) {
      count[c.kind]++;
      if (c.kind === 'ref') {
        const node = nodes.get(c.id);
        if (!node) {
          if (flows.has(c.id)) continue;
          const like = similarIds(artifacts, c.id, 3);
          error(
            'unknown_ref',
            doc,
            c.index,
            `no fact "${c.id}" in the artifacts`,
            like.length
              ? `Cite the fact you mean, for example ${like.join(', ')}. If the artifacts don't have it, cite the code line instead.`
              : `Find the fact with ${TOOL_NAME} show --screens, or cite the code line instead.`,
          );
          continue;
        }
        if (c.text !== null) refText(doc, c, c.text);
        continue;
      }
      const file = source.get(c.file);
      if (!file) {
        error(
          'code_line',
          doc,
          c.index,
          `there is no file ${c.file}`,
          'Cite the path from the app root (the folder with pubspec.yaml).',
        );
      } else if (c.end > file.lines.length) {
        error(
          'code_line',
          doc,
          c.index,
          `${c.file} has ${file.lines.length} lines, not ${c.end}`,
          'Cite the line that says this.',
        );
      } else if (c.text !== null) {
        const found = findInCode(file.texts, c.text, c.line, c.end);
        if (found.at === 'line')
          error(
            'code_text',
            doc,
            c.index,
            `"${c.text}" is not within ${NEAR_LINES} lines of ${c.file}:${c.line}`,
            `It is at ${c.file}:${found.line}: cite that line if it's the one you mean.`,
          );
        else if (found.at === 'none') notThere.push(`"${c.text}" (${c.file}:${c.line})`);
        else {
          const fact = factAt(c.text, c.file, c.line, c.end);
          if (fact !== undefined) known.set(c.text, fact);
        }
      }
    }
    // A FAQ takes its citations from its section, which is where this is put right.
    if (known.size && !doc.path.startsWith(`${FAQ_DIR}/`))
      warn(
        'known_fact',
        doc,
        null,
        `texts cited to the code that the artifacts have: ${[...known].map(([t, id]) => `"${t}" (${id})`).join(', ')}`,
        'Cite the fact ([ref:…]): then a change of the text is found by the fact, not by a line number.',
      );
    if (notThere.length)
      warn(
        'code_text',
        doc,
        null,
        `words the cited files don't have: ${notThere.join(', ')}`,
        'Check each one. If a translation file holds it, cite the fact that has this text ([ref:…]), or the line of that file.',
      );
    if (!grounded) return;
    const listed = new Set(grounded);
    const cited = groundedIds(doc, ids);
    const unlisted = [...cited].filter((id) => !listed.has(id));
    const unused = grounded.filter((id) => !cited.has(id));
    if (unlisted.length)
      error(
        'grounded_in',
        doc,
        null,
        `grounded_in lacks ${unlisted.join(', ')}`,
        `Run ${FIX}: it lists what the body cites.`,
      );
    if (unused.length)
      error(
        'grounded_in',
        doc,
        null,
        `grounded_in lists ${unused.join(', ')}, which the body never cites`,
        `Cite each one with [ref:…] where the body states it, then run ${FIX}: it drops the rest.`,
      );
  }

  /** The KB and FAQ files a document links to; broken links are errors. */
  function links(doc: Document): Set<string> {
    const targets = new Set<string>();
    for (const m of doc.body.matchAll(LINK)) {
      const target = m[1] ?? '';
      const path = linkedFile(doc.path, target);
      if (path === null) continue;
      const file = target.replace(/#.*$/, '');
      targets.add(path);
      if (existsSync(join(projectDir, path))) continue;
      const id = /^(kb|faq)\.[a-z_]+(?:\.\S+)?$/.test(file);
      error(
        'link',
        doc,
        m.index,
        `links to ${target}, which is ${id ? 'an id, not a file' : 'not there'}`,
        `Link to the file, relative to this one${id && file.startsWith('kb.') ? ` (${posix.relative(posix.dirname(doc.path), `${KB_DIR}/${kbFile(file)}`)})` : ''}.`,
      );
    }
    return targets;
  }

  /** Bold text the artifacts know, with no citation anywhere in the section: nothing ties it to the app. */
  function uncited(doc: Document) {
    const cited = new Set(doc.citations.map((c) => c.text));
    const loose = new Map<string, string>();
    for (const m of doc.body.matchAll(/\*\*((?:(?!\*\*)[^\n])+)\*\*/g)) {
      const text = unescapeMarkdown(m[1] ?? '');
      const [id] = texts.with(text);
      if (id !== undefined && !cited.has(text)) loose.set(text, id);
    }
    if (!loose.size) return;
    warn(
      'uncited_text',
      doc,
      null,
      `UI text with no citation in this section: ${[...loose].map(([text, id]) => `"${text}" (for example ${id})`).join(', ')}`,
      'Cite each one where it first appears, with the fact it is on that screen.',
    );
  }

  // ── KB sections ──
  const byPath = new Map(kb.map((d) => [d.path, d]));
  const grounded = new Set<string>();
  const topics: { doc: Document; id: string; type: KbType }[] = [];
  for (const doc of kb) {
    const rel = doc.path.slice(KB_DIR.length + 1);
    const meta = frontmatter(doc, KbFrontmatter, KB_KEYS, 'kb-format.md');
    if (meta) {
      if (kbFile(meta.id) !== rel)
        error(
          'layout',
          doc,
          null,
          `its id is ${meta.id}`,
          `Move it to ${KB_DIR}/${kbFile(meta.id)}, or fix the id: the file name is the id's last part, in its type's folder.`,
        );
      headings(doc, KB_TYPES[meta.type].headings, 'kb-format.md');
      approved(doc, meta.status);
      if (MUST_ASK.has(meta.type)) topics.push({ doc, id: meta.id, type: meta.type });
      const unknown = UNKNOWN.exec(doc.body);
      if (unknown && !meta.open_questions.length && meta.type !== 'limitations')
        error(
          'open_questions',
          doc,
          unknown.index,
          'says something is unknown, but open_questions is empty',
          'Read the code that decides it and write the answer. If that does not settle it, list the question in open_questions.',
        );
    }
    citations(doc, meta?.grounded_in ?? null);
    for (const id of groundedIds(doc, ids)) grounded.add(id);
    links(doc);
    uncited(doc);
  }
  for (const type of Object.keys(KB_TYPES) as KbType[]) {
    const file = `${KB_DIR}/${type}.md`;
    if (KB_TYPES[type].folder === null && !kb.some((d) => d.path === file))
      error(
        'layout',
        { path: file },
        null,
        'is missing',
        `Every KB has one ${type} section: write it (kb-format.md).`,
      );
  }

  // ── FAQs ──
  const taken = new Set<string>();
  for (const doc of faqs) {
    const rel = doc.path.slice(FAQ_DIR.length + 1);
    const meta = frontmatter(doc, FaqFrontmatter, FAQ_KEYS, 'faq-format.md');
    headings(doc, FAQ_HEADINGS, 'faq-format.md');
    citations(doc, meta?.grounded_in ?? null);
    const linked = links(doc);
    asExported(doc, meta?.questions ?? []);
    if (!doc.citations.length)
      warn(
        'faq_uncited',
        doc,
        null,
        'cites no fact and no code line, so its approval rests on its whole section: any change there asks for a new look',
        'Cite what the answer says: each UI text with its [ref:…], a rule with its [code:…].',
      );
    if (!meta) continue;
    taken.add(meta.from);
    approved(doc, meta.status);
    if (`${meta.id.slice('faq.'.length)}.md` !== rel)
      error(
        'layout',
        doc,
        null,
        `its id is ${meta.id}`,
        `Name the file ${FAQ_DIR}/${meta.id.slice('faq.'.length)}.md, or fix the id.`,
      );
    const from = byPath.get(`${KB_DIR}/${kbFile(meta.from)}`);
    if (!from) {
      error(
        'faq_from',
        doc,
        null,
        `from: there is no section ${meta.from}`,
        `Name the one KB section that owns the answer (its id, in its file under ${KB_DIR}/).`,
      );
      continue;
    }
    if (!linked.has(from.path))
      error(
        'faq_from',
        doc,
        null,
        `doesn't link to its section ${from.path}`,
        `Link it after a sentence that says what is there: [title](${posix.relative(posix.dirname(doc.path), from.path)}).`,
      );
    // Everything the answer states is in its section: the same facts, the same code, the same words.
    const inSection = (c: Citation) =>
      from.citations.some((x) =>
        c.kind === 'ref'
          ? x.kind === 'ref' && x.id === c.id
          : x.kind === 'code' && x.file === c.file && x.line <= c.line && c.end <= x.end,
      );
    const strays = new Set<string>();
    for (const c of doc.citations) {
      if (inSection(c) || strays.has(c.raw)) continue;
      strays.add(c.raw);
      error(
        'faq_from',
        doc,
        c.index,
        `${c.raw} is not in its section ${from.path}`,
        'State the fact in that section first (with this citation), or drop it here. If another section owns it, take the FAQ from that one.',
      );
    }
    const section = unescapeMarkdown(from.body).replace(/\s+/g, ' ');
    const seen = new Set<string>();
    for (const m of doc.body.matchAll(/\*\*((?:(?!\*\*)[^\n])+)\*\*/g)) {
      const text = unescapeMarkdown(m[1] ?? '').replace(/\s+/g, ' ');
      if (section.includes(text) || seen.has(text)) continue;
      seen.add(text);
      error(
        'faq_from',
        doc,
        m.index,
        `"${text}" is not in its section ${from.path}`,
        'Use only UI text the section has: add it there first (cited), or write it as the section does.',
      );
    }
  }

  // ── Coverage ──
  const { derived } = artifacts;
  const coverage: Coverage[] = [];
  const cover = (
    kind: Coverage['kind'],
    items: readonly { id: string; by?: readonly string[]; what: string; textless?: boolean }[],
  ) => {
    const c: Coverage = { kind, total: items.length, covered: 0, left_out: 0 };
    for (const { id, by = [], what, textless } of items) {
      if ([id, ...by].some((x) => grounded.has(x))) c.covered++;
      else if (input.leftOut.has(id)) c.left_out++;
      else
        (textless ? warn : error)(
          'coverage',
          { path: KB_DIR },
          null,
          `${what} ${id} is in no section`,
          `Cover it in the section it belongs to and cite it with [ref:${by[0] ?? id}], or list it with why under "## Left out of the manual" in ${REPORT_FILE}.`,
        );
    }
    coverage.push(c);
  };
  const named = (id: string) => {
    const t = texts.of(id)[0];
    return t === undefined ? '' : ` ${JSON.stringify(t)}`;
  };
  cover(
    'screens',
    artifacts.nodes.flatMap((n) =>
      n.kind === 'screen' && (n.type === 'page' || n.type === 'tab')
        ? [{ id: n.id, what: `the ${n.type}${named(n.id)}` }]
        : [],
    ),
  );
  cover(
    'flows',
    // A flow is what its last tap completes: citing that action covers it.
    derived.flows.map((f) => ({
      id: f.id,
      by: f.steps.filter((s) => s.startsWith('action.')).slice(-1),
      what: 'the flow',
    })),
  );
  cover(
    'errors',
    derived.errors.map((e) => ({
      id: e.message,
      what: `the error${named(e.message)}`,
      textless: !texts.of(e.message).length,
    })),
  );
  cover(
    'permissions',
    artifacts.nodes.flatMap((n) =>
      n.kind === 'permission' ? [{ id: n.id, what: `the permission ${n.name}` }] : [],
    ),
  );

  // Only once FAQs are asked for: every task, troubleshooting and permission section has a FAQ
  // taken from it, or the report says why not.
  if (faqs.length) {
    const c: Coverage = { kind: 'topics', total: 0, covered: 0, left_out: 0 };
    for (const { doc, id, type } of topics) {
      c.total++;
      if (taken.has(id)) c.covered++;
      else if (input.skipped.some((s) => s.includes(id))) c.left_out++;
      else
        warn(
          'faq_coverage',
          doc,
          null,
          `no FAQ is taken from this ${type}`,
          `Write the FAQ its users would look for, or list ${id} with why under "## FAQs you skipped" in ${REPORT_FILE}.`,
        );
    }
    coverage.push(c);
  }

  function approved(doc: Document, status: string) {
    if (status === 'draft' || isApproved(doc, input.lock)) return;
    error(
      'status',
      doc,
      null,
      doc.path.startsWith(`${FAQ_DIR}/`)
        ? 'its status is approved, but no person approved it as it is now'
        : `its status is ${status}`,
      `Run ${FIX}: it makes it a draft. Only a person approves FAQs (${TOOL_NAME} approve).`,
    );
  }

  /** What users would get of a FAQ: every step, and nothing only developers understand. */
  function asExported(doc: Document, questions: readonly string[]) {
    const { markdown, dropped, lost } = renderAnswer(doc, () => null);
    for (const item of lost)
      error(
        'faq_link',
        doc,
        null,
        `users would miss the step "${item}": links to other files are left out of what they get`,
        'Write the step without the link, and link in a sentence after the list.',
      );
    if (!markdown && !lost.length && dropped.length)
      error(
        'faq_link',
        doc,
        null,
        'users would get no answer: links to other files are left out of what they get',
        'Write the answer here; the link only says where the long version is.',
      );
    const said = dropped.filter((s) => !lost.includes(s) && !onlyPoints(s));
    if (said.length && markdown)
      warn(
        'faq_link',
        doc,
        null,
        `users won't get ${said.map((s) => JSON.stringify(s)).join(', ')}: a sentence with a link is left out`,
        'Say what users need in a sentence of its own, then link ("More is in [title](file).").',
      );
    const holes = placeholders([...questions, markdown].join('\n'));
    if (holes.length)
      error(
        'placeholder',
        doc,
        null,
        `users would read ${holes.join(', ')} as is: the app fills that in, a FAQ can't`,
        `When the code always puts the same value there, write it ("older than 14 days"); else write … and say what goes there (You see "Saved as …" with the file's name).`,
      );
    const words = developerWords([...questions, markdown].join('\n'), symbols);
    if (words.length)
      warn(
        'developer_words',
        doc,
        null,
        `users would read ${words.join(', ')}`,
        'Write it in the words the app shows. Where the app puts a value into a text, write … and say what it is.',
      );
  }

  return { sections: kb.length, faqs: faqs.length, citations: count, coverage, errors, warnings };
}
