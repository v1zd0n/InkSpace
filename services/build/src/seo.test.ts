import { newBlock } from '@ssb/blocks';
import { createPage, defaultTokens, type Page, type Site } from '@ssb/schema';
import { HtmlValidate } from 'html-validate';
import { describe, expect, it } from 'vitest';

import { buildSite } from './build.js';
import { notFoundPage, pageUrl, robotsTxt, seoHead, sitemapXml } from './seo.js';

const siteUrl = 'https://pekarna.example.bg';

const home = createPage({
  id: 'home',
  title: 'Начало',
  seo: {
    title: 'Пекарна „Слънце“ – хляб с квас',
    description: 'Хляб с квас, печен всяка сутрин в Казанлък.',
    image: '/media/11111111-1111-4111-8111-111111111111.jpg',
  },
  children: [
    newBlock('section', {
      id: 'hero',
      children: [newBlock('heading', { id: 'title', props: { text: 'Хляб' } })],
    }),
  ],
});
const about = createPage({ id: 'about', slug: 'za-nas', title: 'За нас & </script>' });
const hidden = createPage({
  id: 'draft',
  slug: 'chernova',
  title: 'Чернова',
  seo: { noindex: true },
});

const site = (pages: Page[] = [home, about, hidden]): Site => ({
  pages,
  tokens: defaultTokens,
  settings: { name: 'Пекарна „Слънце“', language: 'bg' },
});

const text = (value: string | Uint8Array | undefined) =>
  typeof value === 'string' ? value : new TextDecoder().decode(value);

const validator = new HtmlValidate({
  extends: ['html-validate:recommended'],
  rules: { 'heading-level': 'off', 'doctype-style': ['error', { style: 'lowercase' }] },
});

describe('pageUrl', () => {
  it('gives the full address of a page, with a slash after folders', () => {
    expect(pageUrl(siteUrl, '')).toBe('https://pekarna.example.bg/');
    expect(pageUrl(`${siteUrl}/`, 'za-nas')).toBe('https://pekarna.example.bg/za-nas/');
  });
});

describe('sitemapXml', () => {
  it('lists every page that search engines may show', () => {
    const xml = sitemapXml(site(), siteUrl);
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>/);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain('<loc>https://pekarna.example.bg/</loc>');
    expect(xml).toContain('<loc>https://pekarna.example.bg/za-nas/</loc>');
    expect(xml).not.toContain('chernova');
  });

  it('escapes the address', () => {
    expect(sitemapXml(site([home]), 'https://a.example/?x=1&y=2')).toContain('&amp;');
  });
});

describe('robotsTxt', () => {
  it('allows everything and names the sitemap', () => {
    expect(robotsTxt(siteUrl)).toBe(
      'User-agent: *\nAllow: /\n\nSitemap: https://pekarna.example.bg/sitemap.xml\n',
    );
  });

  it('has no sitemap line without an address', () => {
    expect(robotsTxt()).toBe('User-agent: *\nAllow: /\n');
  });
});

describe('seoHead', () => {
  it('adds the address, Open Graph details and the card for sharing', () => {
    const head = seoHead(home, site(), siteUrl);
    expect(head).toContain('<link rel="canonical" href="https://pekarna.example.bg/">');
    expect(head).toContain('<meta property="og:url" content="https://pekarna.example.bg/">');
    expect(head).toContain('<meta property="og:type" content="website">');
    expect(head).toContain('<meta property="og:site_name" content="Пекарна „Слънце“">');
    expect(head).toContain('<meta property="og:locale" content="bg_BG">');
    expect(head).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(head).toContain(
      '<meta name="twitter:image" content="https://pekarna.example.bg/media/11111111-1111-4111-8111-111111111111.jpg">',
    );
  });

  it('describes the page as structured data (JSON-LD) that cannot close its script', () => {
    const head = seoHead(about, site(), siteUrl);
    const json = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(head)?.[1] ?? '';
    expect(json).not.toContain('</script');
    expect(JSON.parse(json)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'За нас & </script> · Пекарна „Слънце“',
      url: 'https://pekarna.example.bg/za-nas/',
      inLanguage: 'bg',
      isPartOf: {
        '@type': 'WebSite',
        name: 'Пекарна „Слънце“',
        url: 'https://pekarna.example.bg/',
      },
    });
  });

  it('works without an address, with only what needs none', () => {
    const head = seoHead(home, site());
    expect(head).not.toContain('canonical');
    expect(head).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(head).toContain('application/ld+json');
  });
});

describe('notFoundPage', () => {
  it('is a page search engines skip, with a way back home, in the language of the site', () => {
    const page = notFoundPage('bg');
    expect(page.seo.noindex).toBe(true);
    expect(JSON.stringify(page)).toContain('Страницата не е намерена');
    expect(JSON.stringify(notFoundPage('en'))).toContain('Page not found');
  });
});

describe('buildSite with SEO', () => {
  it('writes sitemap.xml, robots.txt and 404.html next to the pages', async () => {
    const built = await buildSite(site(), { siteUrl });
    expect(text(built.files.get('sitemap.xml'))).toContain(
      '<loc>https://pekarna.example.bg/</loc>',
    );
    expect(text(built.files.get('robots.txt'))).toContain(
      'Sitemap: https://pekarna.example.bg/sitemap.xml',
    );
    const notFound = text(built.files.get('404.html'));
    expect(notFound).toContain('<meta name="robots" content="noindex">');
    expect(notFound).toContain('href="/"');
  });

  it('leaves out the sitemap when the address of the site is not known yet', async () => {
    const built = await buildSite(site());
    expect(built.files.has('sitemap.xml')).toBe(false);
    expect(built.files.has('robots.txt')).toBe(true);
    expect(built.files.has('404.html')).toBe(true);
  });

  it('puts the SEO tags in every page and keeps the HTML valid', async () => {
    const built = await buildSite(site(), { siteUrl });
    for (const path of ['index.html', 'za-nas/index.html', '404.html']) {
      const html = text(built.files.get(path));
      expect(html, path).toContain('application/ld+json');
      const report = await validator.validateString(html);
      const problems = report.results.flatMap((result) =>
        result.messages.map((message) => `${message.ruleId}: ${message.message}`),
      );
      expect(problems, path).toEqual([]);
    }
  });
});
