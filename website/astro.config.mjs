// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
import starlightLlmsTxt from 'starlight-llms-txt';
import { siteConfig, repoUrl, absoluteUrl } from './src/site.config.ts';

const ogImage = absoluteUrl('og.png');

export default defineConfig({
  site: siteConfig.site,
  base: siteConfig.base,
  trailingSlash: 'always',
  integrations: [
    starlight({
      title: siteConfig.name,
      description: siteConfig.description,
      logo: {
        light: './src/assets/mark-light.svg',
        dark: './src/assets/mark-dark.svg',
        alt: '',
        replacesTitle: false,
      },
      favicon: '/favicon.svg',
      social: repoUrl ? [{ icon: 'github', label: 'GitHub', href: repoUrl }] : [],
      customCss: ['./src/styles/fonts.css', './src/styles/tokens.css', './src/styles/docs.css'],
      disable404Route: true,
      lastUpdated: false,
      pagination: true,
      tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
      credits: false,
      expressiveCode: {
        themes: ['github-dark', 'github-light'],
        styleOverrides: {
          borderRadius: '6px',
          borderColor: 'var(--rule)',
          codeFontFamily: 'var(--font-mono)',
          uiFontFamily: 'var(--font-body)',
          codeBackground: 'var(--code-bg)',
          frames: {
            editorTabBarBackground: 'var(--paper-raised)',
            editorActiveTabBackground: 'var(--code-bg)',
            terminalTitlebarBackground: 'var(--paper-raised)',
            terminalBackground: 'var(--code-bg)',
            frameBoxShadowCssValue: 'none',
          },
        },
      },
      components: {
        Head: './src/components/starlight/Head.astro',
        Footer: './src/components/starlight/Footer.astro',
      },
      head: [
        { tag: 'meta', attrs: { property: 'og:image', content: ogImage } },
        { tag: 'meta', attrs: { name: 'twitter:image', content: ogImage } },
        { tag: 'meta', attrs: { name: 'theme-color', content: '#F7F4EC', media: '(prefers-color-scheme: light)' } },
        { tag: 'meta', attrs: { name: 'theme-color', content: '#14130F', media: '(prefers-color-scheme: dark)' } },
        { tag: 'link', attrs: { rel: 'icon', href: `${siteConfig.base}/favicon.ico`, sizes: '32x32' } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: `${siteConfig.base}/apple-touch-icon.png` } },
      ],
      sidebar: [
        {
          label: 'Getting started',
          items: [
            { label: 'Introduction', slug: 'docs' },
            'docs/getting-started/quickstart',
            'docs/getting-started/installation',
            'docs/getting-started/first-knowledge-base',
            'docs/getting-started/approve-and-export',
          ],
        },
        {
          label: 'Concepts',
          items: [
            'docs/concepts/how-it-works',
            'docs/concepts/app-graph',
            'docs/concepts/knowledge-base',
            'docs/concepts/faqs',
            'docs/concepts/approval',
            'docs/concepts/updates',
          ],
        },
        {
          label: 'Guides',
          items: ['docs/guides/support-tools', 'docs/guides/flutter-app', 'docs/guides/your-agent'],
        },
        {
          label: 'Reference',
          items: [
            'docs/reference/cli',
            'docs/reference/helpwright-folder',
            'docs/reference/export-formats',
            'docs/reference/stacks',
            'docs/reference/beta-results',
          ],
        },
        {
          label: 'Help',
          items: ['docs/help/troubleshooting', 'docs/help/faq', 'docs/help/roadmap', 'docs/changelog'],
        },
      ],
      plugins: [
        starlightLinksValidator({ errorOnRelativeLinks: false }),
        starlightLlmsTxt({
          projectName: siteConfig.name,
          description: siteConfig.description,
          details:
            'Helpwright is in beta (version ' +
            siteConfig.version +
            '), for Flutter apps. It runs on your machine with your own AI agent (Claude Code, Cursor or Codex): no API key, no account, no server, no telemetry.',
        }),
      ],
    }),
  ],
});
