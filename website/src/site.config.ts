/**
 * Everything about the site that may change lives here, and only here.
 * - The product name (Helpwright): `name` (+ a find/replace in src/content/).
 * - The public repository: `repo` ('owner/name'). Empty = install commands show <repo>,
 *   a "Public release coming soon" note appears, and GitHub links are hidden.
 * - The licence: `license`. Empty = nothing shown.
 * - Where the site is served: `site` + `base` (custom domain → base '/' + public/CNAME).
 */
export const siteConfig = {
  name: 'Helpwright',
  tagline: 'A technical writer that lives in your code.',
  description:
    'Helpwright turns your app’s code into a complete user manual, writes the FAQs from it, and keeps both up to date when the code changes.',
  version: '0.1.0',
  stage: 'beta',
  site: 'https://codecleverog.github.io',
  base: '/helpwright',
  repo: 'CodeCleverOG/helpwright',
  license: 'Apache-2.0',
} as const;

export const repoUrl: string | null = siteConfig.repo ? `https://github.com/${siteConfig.repo}` : null;
export const installSh = `https://raw.githubusercontent.com/${siteConfig.repo || '<repo>'}/main/install.sh`;
export const installPs1 = `https://raw.githubusercontent.com/${siteConfig.repo || '<repo>'}/main/install.ps1`;

/** `/helpwright` + path, with exactly one slash between. */
export function withBase(path = ''): string {
  const base = siteConfig.base.replace(/\/$/, '');
  return `${base}/${path.replace(/^\//, '')}`;
}
/** The absolute URL of a path on the site. */
export function absoluteUrl(path = ''): string {
  return `${siteConfig.site}${withBase(path)}`;
}
