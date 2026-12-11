#!/usr/bin/env node
// Content guard: fails if anything internal appears in the site's sources or its build.
// The private patterns (plan ids, internal pointers, test-app names) are read at run time from the
// Helpwright repository's own test, so they are never written into this public repository.
// Without the Helpwright repository (CI), only the local word list runs, and the private part is skipped.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const helpwright = resolve(root, process.env.HELPWRIGHT_REPO ?? '..');
const testFile = join(helpwright, 'packages/cli/test/public-files.test.ts');

const patterns = [];
if (existsSync(testFile)) {
  const src = readFileSync(testFile, 'utf8');
  const parts = {};
  for (const name of ['ID', 'POINTER', 'TEST_APPS']) {
    const m = src.match(new RegExp(`const ${name} = String\\.raw\`([^\`]*)\``));
    if (!m) {
      console.error(`check:content: could not read ${name} from the Helpwright repository's test file.`);
      process.exit(1);
    }
    parts[name] = m[1];
  }
  patterns.push({
    label: 'internal id / pointer / test app',
    re: new RegExp(String.raw`(?<![\w.])(?:${parts.ID}|${parts.POINTER}|${parts.TEST_APPS})(?!\w)`, 'i'),
  });
} else {
  console.log('check:content: skipped the private patterns: Helpwright repo not found.');
}
// Local words (public-safe to list here).
const words = ['PLAN.md', 'CLAUDE.md', 'AGENTS.md', 'corpus', '/Users/', 'TODO', 'lorem'];
for (const w of words) {
  patterns.push({ label: w, re: new RegExp(`(?<![\\w])${w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![\\w])`, 'i') });
}

// The one place the GitHub user appears on purpose: the site URL in the config (and, in the build,
// the absolute URLs made from it: canonical links, sitemap, og:image). Only that exact URL is allowed.
const cfg = readFileSync(join(root, 'src/site.config.ts'), 'utf8');
const siteUrl = cfg.match(/^\s*site: '([^']+)',\s*$/m)?.[1];
const clean = (line) => {
  let l = line;
  if (siteUrl) l = l.split(siteUrl).join('');
  // SVG path data ("M1.082 …") is drawing commands, not text.
  return l.replace(/\sd="[^"]*"/g, '');
};

const TEXT = new Set(['.astro', '.ts', '.mjs', '.js', '.md', '.mdx', '.css', '.html', '.json', '.txt', '.xml', '.svg', '.yml', '.yaml']);
const SKIP = new Set(['node_modules', '.astro', 'fonts', '_astro']);
const files = [];
const walk = (dir) => {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) walk(p);
    else if (TEXT.has(extname(name))) files.push(p);
  }
};
for (const d of ['src', 'public', 'assets', 'dist']) walk(join(root, d));
// Built JS/CSS in dist/_astro are bundles of the sources and fonts: scan them too, but not the font files.
walk(join(root, 'dist/_astro'));

let problems = 0;
for (const file of files) {
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    const text = clean(line);
    for (const { label, re } of patterns) {
      const m = text.match(re);
      if (m) {
        problems++;
        console.error(`${relative(root, file)}:${i + 1}: "${m[0]}" (${label})`);
      }
    }
  });
}
if (problems) {
  console.error(`check:content: ${problems} problem(s). Nothing internal may be published.`);
  process.exit(1);
}
console.log(`check:content: ok (${files.length} files).`);
