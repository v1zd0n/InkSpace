import { describe, expect, it } from 'vitest';

import { helpArticles } from '../help/articles';
import { paths } from '../paths';
import {
  disallowedPrefixes,
  isDisallowed,
  previewImage,
  publicOrigin,
  robotsTxt,
  sitemapPaths,
  sitemapXml,
  withSeoHead,
} from './files';

const html = `<!doctype html>
<html lang="bg">
  <head>
    <title>InkSpace</title>
    <meta
      name="description"
      content="old"
    />
  </head>
  <body></body>
</html>`;

const texts = {
  name: 'InkSpace',
  title: 'InkSpace – достъпен конструктор на сайтове',
  description: 'Нарисувайте сайта си & получете "истински" сайт <без код>.',
  imageAlt: 'Бюро с моливи',
};

describe('sitemapPaths', () => {
  it('lists the public pages and every help article, none of them disallowed', () => {
    const list = sitemapPaths();
    expect(list.slice(0, 2)).toEqual(['/', '/help']);
    for (const article of helpArticles) expect(list).toContain(`/help/${article.id}`);
    expect(list).toContain('/accessibility');
    expect(list).toContain('/privacy');
    expect(list).toContain('/terms');
    expect(new Set(list).size).toBe(list.length);
    expect(list.filter(isDisallowed)).toEqual([]);
  });
});

describe('isDisallowed', () => {
  // Every address of the studio is either a public page or kept away from search engines.
  const publicPages = new Set<string>([
    ...sitemapPaths(),
    paths.helpArticle('x'),
    paths.login,
    paths.register,
  ]);

  it('covers every address behind the login and every one-time link', () => {
    const all = Object.values(paths).map((path) =>
      typeof path === 'function' ? (path as (...args: string[]) => string)('x', 'y') : path,
    );
    const open = all.filter((path) => !publicPages.has(path) && !isDisallowed(path));
    expect(open).toEqual([]);
  });

  it('keeps the API and the pictures out, but not the public pages', () => {
    expect(isDisallowed('/api/projects')).toBe(true);
    expect(isDisallowed('/media/a.png')).toBe(true);
    expect(isDisallowed('/p/demo-blog/edit')).toBe(true);
    expect(isDisallowed('/help/publish')).toBe(false);
    expect(isDisallowed('/')).toBe(false);
  });
});

describe('publicOrigin', () => {
  it('gives the origin without a trailing slash', () => {
    expect(publicOrigin('https://inkspace.app/')).toBe('https://inkspace.app');
    expect(publicOrigin(' https://inkspace.app ')).toBe('https://inkspace.app');
    expect(publicOrigin('http://studio.localhost:5173/x')).toBe('http://studio.localhost:5173');
  });

  it('is null for a missing, empty or wrong address', () => {
    expect(publicOrigin(undefined)).toBeNull();
    expect(publicOrigin('')).toBeNull();
    expect(publicOrigin('https://')).toBeNull();
    expect(publicOrigin('inkspace.app')).toBeNull();
    expect(publicOrigin('ftp://inkspace.app')).toBeNull();
  });
});

describe('robotsTxt', () => {
  it('allows the site, disallows the private parts and names the sitemap', () => {
    const text = robotsTxt('https://inkspace.app');
    expect(text.startsWith('User-agent: *\nAllow: /\n')).toBe(true);
    for (const prefix of disallowedPrefixes) expect(text).toContain(`Disallow: ${prefix}\n`);
    expect(text).toMatch(/\nSitemap: https:\/\/inkspace\.app\/sitemap\.xml\n$/);
  });

  it('has no Sitemap line without the public address', () => {
    expect(robotsTxt(null)).not.toContain('Sitemap');
  });
});

describe('sitemapXml', () => {
  it('has one full address per page', () => {
    const xml = sitemapXml('https://inkspace.app', ['/', '/help', "/a&b'"]);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain('<url><loc>https://inkspace.app/</loc></url>');
    expect(xml).toContain('<url><loc>https://inkspace.app/help</loc></url>');
    expect(xml).toContain('<loc>https://inkspace.app/a&amp;b&apos;</loc>');
    expect(xml.match(/<url>/g)).toHaveLength(3);
  });
});

describe('withSeoHead', () => {
  it('sets the title and one escaped description', () => {
    const out = withSeoHead(html, texts, 'https://inkspace.app');
    expect(out).toContain('<title>InkSpace – достъпен конструктор на сайтове</title>');
    expect(out).not.toContain('content="old"');
    expect(out.match(/name="description"/g)).toHaveLength(1);
    expect(out).toContain(
      'content="Нарисувайте сайта си &amp; получете &quot;истински&quot; сайт &lt;без код&gt;."',
    );
  });

  it('adds the link preview tags with full addresses', () => {
    const out = withSeoHead(html, texts, 'https://inkspace.app');
    expect(out).toContain('<meta property="og:url" content="https://inkspace.app/" />');
    expect(out).toContain(
      `<meta property="og:image" content="https://inkspace.app${previewImage.path}" />`,
    );
    expect(out).toContain('<meta property="og:image:alt" content="Бюро с моливи" />');
    expect(out).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(out.indexOf('og:title')).toBeLessThan(out.indexOf('</head>'));
  });

  it('describes the app in JSON-LD that cannot close its script', () => {
    const out = withSeoHead(html, texts, 'https://inkspace.app');
    const json = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(out)?.[1] ?? '';
    expect(json).not.toContain('<');
    const app = JSON.parse(json) as Record<string, unknown>;
    expect(app).toMatchObject({
      '@type': 'WebApplication',
      name: 'InkSpace',
      url: 'https://inkspace.app/',
      description: texts.description,
    });
  });

  it('leaves out what needs a full address when there is none', () => {
    const out = withSeoHead(html, texts, null);
    expect(out).not.toContain('og:url');
    expect(out).not.toContain('og:image');
    expect(out).toContain('<meta name="twitter:card" content="summary" />');
    expect(out).toContain('<meta property="og:title"');
  });
});
