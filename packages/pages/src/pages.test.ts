import { registry } from '@ssb/blocks';
import { applyOps, createBlock, createPage, validate } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import {
  isPageLink,
  menuLinks,
  menuOperations,
  newPage,
  pageOfLink,
  pagePath,
  pageSlug,
} from './index.js';

const home = createPage({
  id: 'home',
  title: 'Начало',
  children: [
    createBlock('navigation', {
      id: 'nav',
      props: { brand: 'Моят блог', links: 'Начало | #main\nКонтакти | #kontakti' },
    }),
    createBlock('section', {
      id: 'hero',
      children: [createBlock('heading', { props: { text: 'Здравейте', level: 1 } })],
    }),
    createBlock('footer', {
      id: 'foot',
      children: [createBlock('text', { props: { text: '© Мария' } })],
    }),
  ],
});

const pages = [
  { id: 'home', slug: '', title: 'Начало' },
  { id: 'about', slug: 'za-nas', title: 'За нас' },
];

describe('the address of a page', () => {
  it('is the title in latin letters, not taken by another page or the site itself', () => {
    expect(pageSlug('За нас', [])).toBe('za-nas');
    expect(pageSlug('За нас', ['za-nas'])).toBe('za-nas-2');
    expect(pageSlug('За нас', ['za-nas', 'za-nas-2'])).toBe('za-nas-3');
    expect(pageSlug('Блог', [])).not.toBe('blog');
    expect(pageSlug('Blog', [])).toBe('blog-2');
    expect(pageSlug('!!!', [])).toBe('stranitsa');
  });

  it('is a path on the site, and a menu link to it is known as one', () => {
    expect(pagePath('')).toBe('/');
    expect(pagePath('za-nas')).toBe('/za-nas/');
    expect(isPageLink('/za-nas/')).toBe(true);
    expect(isPageLink('#kontakti')).toBe(false);
    expect(isPageLink('//example.com')).toBe(false);
    expect(isPageLink('https://example.com')).toBe(false);
    expect(pageOfLink('/za-nas/', pages)?.id).toBe('about');
    expect(pageOfLink('/za-nas#ekip', pages)?.id).toBe('about');
    expect(pageOfLink('/', pages)?.id).toBe('home');
    expect(pageOfLink('/nyama/', pages)).toBeNull();
  });
});

describe('the menu of the pages', () => {
  it('lists every page first, then keeps its own other links', () => {
    expect(menuLinks('Начало | #main\nКонтакти | #kontakti', pages)).toBe(
      'Начало | /\nЗа нас | /za-nas/\nКонтакти | #kontakti',
    );
  });

  it('drops the links of pages that are gone and keeps the rest', () => {
    const before = 'Начало | /\nЗа нас | /za-nas/\nКонтакти | #kontakti';
    expect(menuLinks(before, [pages[0]!])).toBe('Контакти | #kontakti');
    expect(menuLinks('Начало | /\nЗа нас | /za-nas/', [pages[0]!])).toBe('Начало | #main');
  });

  it('changes each menu of a page only when its links change', () => {
    const operations = menuOperations(home, pages);
    expect(operations).toEqual([
      {
        type: 'updateProps',
        id: 'nav',
        patch: { links: 'Начало | /\nЗа нас | /za-nas/\nКонтакти | #kontakti' },
      },
    ]);
    const changed = applyOps(home, operations).page;
    expect(menuOperations(changed, pages)).toEqual([]);
  });

  it('gives a page without a menu one at its top once there are two pages', () => {
    const bare = createPage({ id: 'bare', title: 'Голо', children: [] });
    expect(menuOperations(bare, [pages[0]!])).toEqual([]);
    const [insert] = menuOperations(bare, pages, 'Моят блог');
    expect(insert).toMatchObject({ type: 'insert', parentId: bare.root.id, index: 0 });
    const page = applyOps(bare, [insert!]).page;
    expect(page.root.children[0]).toMatchObject({
      type: 'navigation',
      props: { brand: 'Моят блог', links: 'Начало | /\nЗа нас | /za-nas/' },
    });
    expect(validate(page, registry).ok).toBe(true);
  });
});

describe('a new page', () => {
  it('takes the home page menu and footer, with new ids, and a first section', () => {
    const page = newPage({ id: 'about', title: 'За нас', slug: 'za-nas', home });
    expect(page).toMatchObject({ id: 'about', title: 'За нас', slug: 'za-nas' });
    expect(page.root.children.map((block) => block.type)).toEqual([
      'navigation',
      'section',
      'footer',
    ]);
    expect(page.root.children[0]!.props).toEqual(home.root.children[0]!.props);
    expect(page.root.children[0]!.id).not.toBe('nav');
    expect(page.root.children[2]!.children[0]!.id).not.toBe(home.root.children[2]!.children[0]!.id);
    expect(page.root.children[1]!.children[0]).toMatchObject({
      type: 'heading',
      props: { text: 'За нас', level: 1 },
    });
    expect(validate(page, registry).ok).toBe(true);
  });

  it('is a section alone when there is no home page to take from', () => {
    const page = newPage({ id: 'p', title: 'Галерия', slug: 'galeriya', home: null });
    expect(page.root.children.map((block) => block.type)).toEqual(['section']);
    expect(validate(page, registry).ok).toBe(true);
  });
});
