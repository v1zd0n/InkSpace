import { createBlock, createPage, defaultTokens } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { newBlock, registry } from './index.js';
import { renderDocument, renderPage } from './render.js';
import { documentProblems, pageWith, renderSite } from './testing.js';

const page = pageWith(
  newBlock('section', {
    id: 'hero',
    children: [
      newBlock('heading', { id: 'title', props: { text: 'Моята история', level: 1 } }),
      newBlock('text', { id: 'intro', props: { text: 'Здравейте!' } }),
    ],
  }),
  newBlock('footer', { id: 'foot', props: { text: '© 2026 Мария' } }),
);

describe('renderPage', () => {
  it('puts the skip link first, the content in <main> and the footer after it', () => {
    const html = renderPage(page, { registry });
    expect(html.startsWith('<a class="skip-link" href="#main">Към основното съдържание</a>')).toBe(
      true,
    );
    expect(html).toMatch(/<main id="main" tabindex="-1" class="t-page b-root">.*<\/main><footer/);
  });

  it('marks every block for the live preview only in editor mode', () => {
    const editor = renderPage(page, { registry, mode: 'editor' });
    for (const id of ['root', 'hero', 'title', 'intro', 'foot']) {
      expect(editor).toContain(`data-block-id="${id}"`);
    }
    expect(renderPage(page, { registry })).not.toContain('data-block');
  });

  it('uses the texts of the site language', () => {
    expect(renderPage(page, { registry, language: 'en' })).toContain('Skip to main content');
  });

  it('skips unknown and broken blocks without showing their data', () => {
    const broken = pageWith(
      newBlock('section', {
        id: 'hero',
        children: [
          createBlock('carousel', { id: 'x', props: { secret: '-->' } }),
          createBlock('heading', { id: 'h', props: { text: '--><script>', level: 9 } }),
        ],
      }),
    );
    const html = renderPage(broken, { registry });
    expect(html).toContain('<!-- unknown block type --><!-- block with invalid settings -->');
    expect(html).not.toContain('<script>');
  });
});

describe('renderDocument', () => {
  it('produces a valid, complete HTML document', async () => {
    const html = renderSite(page);
    expect(html.startsWith('<!doctype html>\n<html lang="bg">')).toBe(true);
    expect(await documentProblems(html)).toEqual([]);
  });

  it('uses the SEO fields and falls back to "page · site" for the title', () => {
    const plain = renderSite(page);
    expect(plain).toContain('<title>Начало · Сайтът на Мария</title>');
    expect(plain).not.toContain('name="description"');

    const seo = renderSite({
      ...page,
      seo: {
        title: 'Мария – учител',
        description: 'Уроци по история',
        image: '/og.jpg',
        noindex: true,
      },
    });
    expect(seo).toContain('<title>Мария – учител</title>');
    expect(seo).toContain('<meta name="description" content="Уроци по история">');
    expect(seo).toContain('<meta property="og:image" content="/og.jpg">');
    expect(seo).toContain('<meta name="robots" content="noindex">');
  });

  it('escapes the title and the description', () => {
    const html = renderSite({ ...page, title: '</title><script>', seo: { description: '"><x>' } });
    expect(html).toContain('<title>&lt;/title&gt;&lt;script&gt; · Сайтът на Мария</title>');
    expect(html).toContain('content="&quot;&gt;&lt;x&gt;"');
  });

  it('includes the CSS and the trusted extras the editor adds', () => {
    const html = renderDocument(page, {
      registry,
      tokens: defaultTokens,
      settings: { name: 'Сайт', language: 'bg' },
      mode: 'editor',
      head: '<script>/* preview bridge */</script>',
      bodyEnd: '<div id="overlay"></div>',
    });
    expect(html).toContain('<style>\n:root {');
    expect(html).toContain('<script>/* preview bridge */</script>\n</head>');
    expect(html).toContain('<div id="overlay"></div>\n</body>');
  });

  it('gives the same HTML in the editor and when published, apart from the editor attributes', () => {
    const settings = { name: 'Сайт', language: 'bg' };
    const published = renderDocument(page, { registry, tokens: defaultTokens, settings });
    const preview = renderDocument(page, {
      registry,
      tokens: defaultTokens,
      settings,
      mode: 'editor',
    });
    expect(preview.replace(/ data-block-(id|type)="[^"]*"/g, '')).toBe(published);
  });

  it('renders an empty page', async () => {
    const empty = createPage({ id: 'empty', title: 'Празна' });
    expect(await documentProblems(renderSite(empty))).toEqual([]);
  });
});
