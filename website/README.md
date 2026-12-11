# Helpwright website

The public website for **Helpwright**: a landing page and the documentation. Built with [Astro](https://astro.build) and [Starlight](https://starlight.astro.build), served as static files from GitHub Pages.

No third-party requests: fonts are self-hosted, and there are no analytics, cookies, CDNs or embeds.

## Develop

You need Node 26 (pinned in `.node-version`) and pnpm 10 or later, which switches itself to the version pinned in `package.json`.

```bash
pnpm install
pnpm dev            # http://localhost:4321/helpwright/
pnpm build          # static site into dist/, then a link check of every page
pnpm preview        # serve dist/
pnpm check          # astro check + build (with link validation) + content guard
```

## Where things are

| Path | What |
|---|---|
| `src/site.config.ts` | **The one config file**: name, tagline, version, site URL and base, public repository, licence |
| `src/pages/index.astro` | The landing page |
| `src/content/docs/docs/` | The documentation (Markdown/MDX), served under `/docs/` |
| `src/components/` | Shared components (install command, code window, header, footer, …) |
| `src/styles/tokens.css` | Colours, fonts and type scale, shared by the landing and the docs |
| `assets/og.svg` | The social image's source (generated) |
| `scripts/` | Sync from Helpwright, asset rendering, content guard, link check |

## Changing the name, repository, licence or URL

All in `src/site.config.ts`:

- **Repository** (`repo: 'owner/name'`): install commands use it, the "coming soon" note disappears and GitHub links appear.
- **Licence** (`license`): shown in the footer.
- **URL** (`site`, `base`): for a custom domain, set `base: '/'` and add `public/CNAME`.
- **Name** (`name`): then find/replace the name in `src/content/`, and run `pnpm assets` to redraw the social image.

## Deploy

The site lives in the `website/` folder of the Helpwright repository. A push to `main` that changes it runs the repository's `.github/workflows/pages.yml`, which builds the site and publishes it to GitHub Pages (repository settings → Pages → Source: GitHub Actions).

## Keeping the site in sync with Helpwright (maintainers)

Facts on the site come from Helpwright's own repository: its README, CHANGELOG, the CLI's `--help`, the installers and the `faq.json` schema.

When Helpwright's README or CLI changes:

1. From the site's folder inside Helpwright's repository (or with `HELPWRIGHT_REPO=<path to Helpwright>`), run `pnpm sync`. It copies the changelog and the `faq.json` example and schema. Commit what it writes: the GitHub build can't reach Helpwright's repository.
2. Re-read the docs pages that cover what changed, and compare commands and options with `helpwright <command> --help`.
3. Update `version` in `src/site.config.ts`, then `pnpm assets` (social image) if it changed.
4. Run `pnpm check`.

When the name, repository or licence are decided, change `src/site.config.ts` as above and rebuild.

## Licences

Fonts (Inter, Newsreader, JetBrains Mono) are under the SIL Open Font License 1.1: see `src/assets/fonts/`.
