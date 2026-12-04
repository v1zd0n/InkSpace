import { describe, expect, it } from 'vitest';

import { pagesBase, relativeHtml, relativeSite } from './relative.js';

describe('relativeHtml', () => {
  it('turns addresses from the root into addresses from the page', () => {
    expect(relativeHtml('<a href="/">x</a><img src="/media/a.webp">', '../')).toBe(
      '<a href="../">x</a><img src="../media/a.webp">',
    );
    expect(relativeHtml('<img srcset="/media/a.webp 1x, /media/b.webp 2x">', './')).toBe(
      '<img srcset="./media/a.webp 1x, ./media/b.webp 2x">',
    );
    expect(relativeHtml(`<style>src:url("/fonts/a.woff2")</style>`, '../')).toBe(
      `<style>src:url("../fonts/a.woff2")</style>`,
    );
    expect(relativeHtml('<style>background:url(/media/a.webp)</style>', './')).toBe(
      '<style>background:url(./media/a.webp)</style>',
    );
  });

  it('leaves other sites, places on the page and data alone', () => {
    const html =
      '<a href="https://a.bg/x"><a href="//a.bg"><a href="#kontakt"><a href="mailto:a@b.bg">' +
      '<style>url("data:image/svg+xml,x")</style>';
    expect(relativeHtml(html, '../')).toBe(html);
  });
});

describe('relativeSite', () => {
  it('counts each page’s depth, and gives 404.html the folder of the site', () => {
    const bytes = new Uint8Array([1]);
    const result = relativeSite(
      new Map<string, string | Uint8Array>([
        ['index.html', '<a href="/za-nas/">'],
        ['za-nas/index.html', '<a href="/">'],
        ['blog/post/index.html', '<a href="/blog/">'],
        ['404.html', '<a href="/">'],
        ['site.webmanifest', '{"start_url": "/", "icons": [{"src": "/favicon.svg"}]}'],
        ['robots.txt', 'Allow: /'],
        ['fonts/a.woff2', bytes],
      ]),
      '/pekarna/',
    );
    expect(Object.fromEntries(result)).toEqual({
      'index.html': '<a href="./za-nas/">',
      'za-nas/index.html': '<a href="../">',
      'blog/post/index.html': '<a href="../../blog/">',
      '404.html': '<a href="/pekarna/">',
      'site.webmanifest': '{"start_url": "./", "icons": [{"src": "./favicon.svg"}]}',
      'robots.txt': 'Allow: /',
      'fonts/a.woff2': bytes,
    });
  });
});

describe('pagesBase', () => {
  it('is the repository’s folder, or the root for the owner’s own site', () => {
    expect(pagesBase('ana/pekarna')).toBe('/pekarna/');
    expect(pagesBase('Ana/ana.github.io')).toBe('/');
  });
});
