import { newBlock } from '@ssb/blocks';
import type { PublishedPost } from '@ssb/content';
import { createPage, defaultTokens, type Site } from '@ssb/schema';
import { HtmlValidate } from 'html-validate';
import { describe, expect, it } from 'vitest';

import { newestFirst } from './blog.js';
import { buildSite } from './build.js';

const home = createPage({
  id: 'home',
  title: 'Начало',
  children: [
    newBlock('navigation', {
      id: 'menu',
      props: { brand: 'Учителка', links: 'Начало | /\nБлог | /blog/' },
    }),
    newBlock('section', {
      id: 'hero',
      children: [newBlock('heading', { id: 'title', props: { text: 'Здравейте', level: 1 } })],
    }),
    newBlock('footer', { id: 'end', props: { text: '© Мария Петрова' } }),
  ],
});

const site = (pages = [home], language = 'bg'): Site => ({
  pages,
  tokens: defaultTokens,
  settings: { name: 'Историята на Пловдив', language },
});

const stadium: PublishedPost = {
  slug: 'rimskiyat-stadion',
  title: 'Римският стадион',
  excerpt: 'Как разказах на шестокласниците за състезанията.',
  categories: ['Пловдив', 'Античност'],
  publishedAt: '2026-09-12T12:00:00.000Z',
  body: {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Под главната улица.' }] },
      { type: 'image', attrs: { src: '/media/stadion.jpg', alt: 'Стадионът' } },
      { type: 'paragraph', content: [{ type: 'text', text: '<script>alert(1)</script>' }] },
    ],
  },
};

const museum: PublishedPost = {
  slug: 'muzeyat-na-tyutyuna',
  title: 'Музеят на тютюна',
  excerpt: '',
  categories: [],
  publishedAt: '2026-10-01T08:00:00.000Z',
  body: {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Сбирка.' }] }],
  },
};

const text = (value: string | Uint8Array | undefined) =>
  typeof value === 'string' ? value : new TextDecoder().decode(value);

const validator = new HtmlValidate({
  extends: ['html-validate:recommended'],
  rules: { 'heading-level': 'off', 'doctype-style': ['error', { style: 'lowercase' }] },
});

describe('the blog of a published site', () => {
  it('makes a page for each post with the site’s menu, footer, date and safe text', async () => {
    const built = await buildSite(site(), {
      posts: [stadium, museum],
      siteUrl: 'https://plovdiv.example.bg',
      readMedia: async (name) => (name === 'stadion.jpg' ? new Uint8Array([1, 2, 3]) : null),
    });
    const html = text(built.files.get('blog/rimskiyat-stadion/index.html'));
    expect(html).toContain('<h1');
    expect(html).toContain('Римският стадион</h1>');
    expect(html).toContain('Учителка'); // the menu
    expect(html).toContain('© Мария Петрова'); // the footer
    expect(html).toContain('<p>Под главната улица.</p>');
    expect(html).toContain('<time datetime="2026-09-12T12:00:00.000Z">12 септември 2026 г.</time>');
    expect(html).toContain('Пловдив, Античност');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('ssb-blog-'); // the placeholder is gone
    expect(html).toContain('<meta name="description" content="Как разказах');
    expect(html).toContain(
      '<link rel="canonical" href="https://plovdiv.example.bg/blog/rimskiyat-stadion/">',
    );
    // The post's picture is copied with the site.
    expect(built.files.get('media/stadion.jpg')).toEqual(new Uint8Array([1, 2, 3]));
    expect(built.warnings).toEqual([]);
  });

  it('lists the posts at /blog/, the newest first, and adds every address to the sitemap', async () => {
    const built = await buildSite(site(), { posts: [stadium, museum], siteUrl: 'https://p.bg' });
    const list = text(built.files.get('blog/index.html'));
    expect(list).toContain('Блог</h1>');
    const newer = list.indexOf('href="/blog/muzeyat-na-tyutyuna/"');
    const older = list.indexOf('href="/blog/rimskiyat-stadion/"');
    expect(newer).toBeGreaterThan(-1);
    expect(older).toBeGreaterThan(newer);
    expect(list).toContain('<p>Как разказах на шестокласниците за състезанията.</p>');

    const sitemap = text(built.files.get('sitemap.xml'));
    expect(sitemap).toContain('<loc>https://p.bg/blog/</loc>');
    expect(sitemap).toContain('<loc>https://p.bg/blog/rimskiyat-stadion/</loc>');
  });

  it('ends every page, the blog pages too, with the trusted bodyEnd HTML', async () => {
    const bodyEnd = '<script>window.counted = true;</script>';
    const built = await buildSite(site(), { posts: [stadium], bodyEnd });
    const pages = [...built.files.keys()].filter((path) => path.endsWith('.html'));
    expect(pages).toEqual(
      expect.arrayContaining([
        'index.html',
        'blog/index.html',
        'blog/rimskiyat-stadion/index.html',
      ]),
    );
    for (const path of pages) {
      expect(text(built.files.get(path))).toMatch(
        /<script>window\.counted = true;<\/script>\n<\/body>/,
      );
    }
    const plain = await buildSite(site(), { posts: [stadium] });
    expect(text(plain.files.get('index.html'))).not.toContain('window.counted');
  });

  it('writes valid HTML, in English for an English site', async () => {
    const built = await buildSite(site([home], 'en'), { posts: [stadium] });
    for (const path of ['blog/index.html', 'blog/rimskiyat-stadion/index.html']) {
      const html = text(built.files.get(path));
      const report = await validator.validateString(html);
      const problems = report.results.flatMap((result) =>
        result.messages.map((message) => `${message.ruleId}: ${message.message}`),
      );
      expect(problems, path).toEqual([]);
    }
    expect(text(built.files.get('blog/index.html'))).toContain('Blog</h1>');
    expect(text(built.files.get('blog/rimskiyat-stadion/index.html'))).toContain('Published on');
  });

  it('makes no blog without posts, and keeps a page of its own at /blog/', async () => {
    const none = await buildSite(site());
    expect([...none.files.keys()].some((path) => path.startsWith('blog/'))).toBe(false);

    const ownBlogPage = createPage({ id: 'b', slug: 'blog', title: 'Моят блог' });
    const built = await buildSite(site([home, ownBlogPage]), { posts: [stadium] });
    expect(text(built.files.get('blog/index.html'))).toContain('Моят блог');
    expect(built.files.has('blog/rimskiyat-stadion/index.html')).toBe(true);
    expect(built.warnings).toContain(
      'A page has the address /blog/, so the list of posts was left out',
    );
  });

  it('works for a site without a menu or footer', async () => {
    const bare = createPage({ id: 'home', title: 'Начало' });
    const built = await buildSite(site([bare]), { posts: [museum] });
    expect(text(built.files.get('blog/muzeyat-na-tyutyuna/index.html'))).toContain(
      '<p>Сбирка.</p>',
    );
  });
});

describe('newestFirst', () => {
  it('orders posts by the time they went online, the newest first', () => {
    expect(newestFirst([stadium, museum]).map((post) => post.slug)).toEqual([
      museum.slug,
      stadium.slug,
    ]);
  });
});
