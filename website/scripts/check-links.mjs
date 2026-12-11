#!/usr/bin/env node
// Crawls dist/: every href/src on the site that points inside the base must exist in the build,
// and every #anchor on a page of the site must exist on that page. (Docs links are also checked
// at build time by starlight-links-validator; this covers the custom pages too.)
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const cfg = readFileSync(join(root, 'src/site.config.ts'), 'utf8');
const base = (cfg.match(/base: '([^']*)'/)?.[1] ?? '/').replace(/\/$/, '');

const pages = [];
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (n.endsWith('.html')) pages.push(p);
  }
};
walk(dist);

const idsOf = new Map();
const ids = (file) => {
  if (!idsOf.has(file)) {
    const html = readFileSync(file, 'utf8');
    idsOf.set(file, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  }
  return idsOf.get(file);
};
const toFile = (path) => {
  const rel = decodeURIComponent(path.slice(base.length)) || '/';
  const candidates = rel.endsWith('/') ? [join(dist, rel, 'index.html')] : [join(dist, rel), join(dist, rel, 'index.html'), join(dist, `${rel}.html`)];
  return candidates.find((c) => existsSync(c) && statSync(c).isFile());
};

let bad = 0;
for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const url = m[1].replace(/&amp;/g, '&');
    if (/^(https?:|mailto:|data:|javascript:)/.test(url)) continue;
    let [path, hash] = url.split('#');
    if (!path) {
      if (hash && !ids(page).has(decodeURIComponent(hash)) && hash !== '_top') {
        bad++;
        console.error(`${relative(dist, page)}: missing anchor #${hash}`);
      }
      continue;
    }
    if (!path.startsWith('/')) continue; // relative links in docs: checked by starlight-links-validator
    if (!path.startsWith(`${base}/`) && path !== base) {
      bad++;
      console.error(`${relative(dist, page)}: link outside the base: ${url}`);
      continue;
    }
    const target = toFile(path.split('?')[0]);
    if (!target) {
      bad++;
      console.error(`${relative(dist, page)}: broken link ${url}`);
    } else if (hash && target.endsWith('.html') && hash !== '_top' && !ids(target).has(decodeURIComponent(hash))) {
      bad++;
      console.error(`${relative(dist, page)}: missing anchor ${url}`);
    }
  }
}
if (bad) {
  console.error(`check-links: ${bad} problem(s).`);
  process.exit(1);
}
console.log(`check-links: ok (${pages.length} pages).`);
