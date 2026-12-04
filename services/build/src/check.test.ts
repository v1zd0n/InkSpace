import { defaultTokens, type Site } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { describe, expect, it } from 'vitest';

import { buildSite } from './build.js';
import { checkBuiltSite, extractRefs, resolveRef } from './check.js';

const page = (title: string, body: string, head = '') =>
  `<!doctype html><html lang="bg"><head><title>${title}</title>${head}</head><body>${body}</body></html>`;

describe('extractRefs', () => {
  it('reads links, what a page loads, its ids, title and main headings', () => {
    const refs = extractRefs(
      page(
        'Начало &amp; още',
        [
          '<a href="/za-nas/">За нас</a><a href="#kontakti" class="a b">Контакти</a>',
          '<h1 id="nachalo">Здравейте</h1><section id="kontakti"></section>',
          '<img src="/media/a.jpg" alt=""><img src="/media/b.jpg" title="без alt">',
          '<img srcset="/media/c-480.webp 480w, /media/c.webp 960w" src="/media/c.webp" alt="Хляб">',
          '<div style="background: url(\'/media/d.jpg\')"></div>',
          `<style>i{background:url("data:image/svg+xml,<rect filter='url(%23n)'/>")}</style>`,
          '<script>const a = \'<a href="/ne/">\';</script>',
        ].join(''),
        '<link rel="stylesheet" href="/s.css"><link rel="canonical" href="https://x.bg/"><style>@font-face{src:url(/fonts/a.woff2)}</style>',
      ),
    );
    expect(refs.title).toBe('Начало & още');
    expect(refs.h1).toBe(1);
    expect(refs.links).toEqual(['/za-nas/', '#kontakti']);
    expect([...refs.ids]).toEqual(['nachalo', 'kontakti']);
    expect(refs.imagesWithoutAlt).toEqual(['/media/b.jpg']);
    expect(refs.sources).toEqual([
      '/s.css',
      '/media/a.jpg',
      '/media/b.jpg',
      '/media/c.webp',
      '/media/c-480.webp',
      '/media/c.webp',
      '/fonts/a.woff2',
      '/media/d.jpg',
    ]);
  });

  it('takes an attribute without a value as there, but not the words of other values', () => {
    expect(extractRefs('<img src="/a.jpg" alt>').imagesWithoutAlt).toEqual([]);
    expect(extractRefs('<img src="/a.jpg" title="the alt text">').imagesWithoutAlt).toEqual([
      '/a.jpg',
    ]);
  });
});

describe('resolveRef', () => {
  const files = new Map<string, unknown>([
    ['index.html', ''],
    ['za-nas/index.html', ''],
    ['media/a.jpg', ''],
  ]);

  it('finds the file of a link inside the site, however it is written', () => {
    for (const [ref, from] of [
      ['/za-nas/', 'index.html'],
      ['/za-nas', 'index.html'],
      ['za-nas/index.html', 'index.html'],
      ['../za-nas/?ot=menu#ekip', 'za-nas/index.html'],
      ['https://pekarna.bg/za-nas/', 'index.html'],
    ] as const) {
      expect(resolveRef(ref, from, files, 'https://pekarna.bg/'), ref).toMatchObject({
        kind: 'internal',
        file: 'za-nas/index.html',
        exists: true,
      });
    }
    expect(resolveRef('../media/a.jpg', 'za-nas/index.html', files)).toMatchObject({
      file: 'media/a.jpg',
      exists: true,
    });
    expect(resolveRef('/#kontakti', 'za-nas/index.html', files)).toEqual({
      kind: 'internal',
      file: 'index.html',
      exists: true,
      fragment: 'kontakti',
    });
    expect(resolveRef('/uslugi/', 'index.html', files)).toMatchObject({
      file: 'uslugi/index.html',
      exists: false,
    });
  });

  it('tells links to other sites from what is not checked', () => {
    expect(resolveRef('https://example.com/a#b', 'index.html', files)).toEqual({
      kind: 'external',
      url: 'https://example.com/a',
    });
    for (const ref of ['mailto:a@b.bg', 'tel:+359888', 'data:image/png;base64,AA', '  ']) {
      expect(resolveRef(ref, 'index.html', files)).toEqual({ kind: 'skip' });
    }
  });
});

describe('checkBuiltSite', () => {
  it('finds links that lead nowhere, missing places and missing pictures', () => {
    const files = new Map<string, string | Uint8Array>([
      [
        'index.html',
        page(
          'Начало',
          '<h1>Пекарна</h1><a href="/za-nas/#ekip">Екипът</a><a href="/uslugi/">Услуги</a><img src="/media/nyama.jpg" alt="Хляб"><a href="#top">Нагоре</a>',
        ),
      ],
      ['za-nas/index.html', page('За нас', '<h1>За нас</h1><a href="https://example.com/">X</a>')],
    ]);
    const check = checkBuiltSite(files);
    expect(check.problems).toEqual([
      { kind: 'missingAnchor', level: 'must', path: 'index.html', detail: '/za-nas/#ekip' },
      { kind: 'missingFile', level: 'must', path: 'index.html', detail: '/uslugi/' },
      { kind: 'missingFile', level: 'must', path: 'index.html', detail: '/media/nyama.jpg' },
    ]);
    expect(check.external).toEqual([{ url: 'https://example.com/', path: 'za-nas/index.html' }]);
    expect(check.pages).toBe(2);
  });

  it('finds pages without a title or a main heading, shared titles and pictures without alt', () => {
    const files = new Map<string, string | Uint8Array>([
      ['index.html', page('', '<p>Нищо</p><img src="/media/a.jpg">')],
      ['a/index.html', page('Същото', '<h1>А</h1><h1>Б</h1>')],
      ['b/index.html', page('Същото', '<h1>Б</h1>')],
      ['media/a.jpg', new Uint8Array(10)],
    ]);
    expect(checkBuiltSite(files).problems).toEqual([
      { kind: 'manyH1', level: 'should', path: 'a/index.html', detail: '2' },
      { kind: 'noTitle', level: 'must', path: 'index.html' },
      { kind: 'noH1', level: 'should', path: 'index.html' },
      { kind: 'imageNoAlt', level: 'must', path: 'index.html', detail: '/media/a.jpg' },
      { kind: 'duplicateTitle', level: 'should', path: 'a/index.html', detail: 'Същото' },
      { kind: 'duplicateTitle', level: 'should', path: 'b/index.html', detail: 'Същото' },
    ]);
  });

  it('finds heavy pictures once and heavy pages', () => {
    const files = new Map<string, string | Uint8Array>([
      ['index.html', page('А', '<h1>А</h1><img src="/media/big.jpg" alt="">')],
      [
        'b/index.html',
        page(
          'Б',
          '<h1>Б</h1><img src="/media/big.jpg" alt=""><img src="/media/big.jpg" alt=""><img src="/media/small.jpg" alt="">',
        ),
      ],
      ['media/big.jpg', new Uint8Array(500)],
      ['media/small.jpg', new Uint8Array(300)],
    ]);
    const check = checkBuiltSite(files, { imageLimit: 400, pageLimit: 900 });
    // A picture loaded twice on a page counts once.
    expect(check.problems.map(({ kind, path }) => `${kind} ${path}`)).toEqual([
      'heavyImage b/index.html',
      'heavyPage b/index.html',
    ]);
    expect(check.bytes).toBeGreaterThan(800);
  });

  it('finds nothing visitors would trip on in a site of each sample page', async () => {
    for (const [name, fixture] of Object.entries(fixtures)) {
      const site: Site = {
        settings: { name: 'Пекарна', language: 'bg' },
        tokens: defaultTokens,
        pages: [{ ...fixture, slug: '' }],
      };
      const built = await buildSite(site, { readMedia: async () => new Uint8Array(3) });
      const check = checkBuiltSite(built.files);
      // A sample page alone links to pages of a bigger site; its pictures, fonts and places
      // on the page must all be there.
      const otherPage = (problem: { kind: string; detail?: string }) =>
        problem.kind === 'missingFile' && !/\.\w+$/.test(problem.detail ?? '');
      expect(
        check.problems.filter((problem) => problem.level === 'must' && !otherPage(problem)),
        name,
      ).toEqual([]);
      expect(check.pages, name).toBe(2);
    }
  });
});
