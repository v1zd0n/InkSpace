import { describe, expect, it } from 'vitest';

import { blockIdPattern, blockSchema, createBlock, createBlockId } from './block.js';
import { createPage, pageSchema, siteSchema } from './page.js';
import { defaultTokens } from './tokens.js';

const heading = createBlock('heading', {
  id: 'title',
  props: { text: 'Моята история', level: 1 },
  style: { base: { textAlign: 'center' } },
  meta: { name: 'Главно заглавие' },
});

describe('blockSchema', () => {
  it('accepts a block tree', () => {
    const section = createBlock('section', { id: 'hero', children: [heading] });
    expect(blockSchema.parse(section)).toEqual(section);
  });

  it('rejects ids that are not safe as HTML ids and CSS classes', () => {
    for (const id of ['Hero', '1hero', 'hero title', 'a<b', '', 'x'.repeat(65)]) {
      expect(blockSchema.safeParse({ ...heading, id }).success, id).toBe(false);
    }
  });

  it('rejects unknown fields and wrong meta values', () => {
    expect(blockSchema.safeParse({ ...heading, colour: 'red' }).success).toBe(false);
    expect(blockSchema.safeParse({ ...heading, meta: { confidence: 2 } }).success).toBe(false);
  });

  it('checks the children recursively', () => {
    const broken = createBlock('section', { id: 'hero', children: [{ ...heading, id: 'Bad Id' }] });
    expect(blockSchema.safeParse(broken).success).toBe(false);
  });
});

describe('createBlockId', () => {
  it('creates ids that match the id pattern and do not repeat', () => {
    const ids = Array.from({ length: 500 }, createBlockId);
    expect(ids.every((id) => blockIdPattern.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('createBlock', () => {
  it('fills in an id and empty props, style and children', () => {
    const block = createBlock('spacer');
    expect(block).toEqual({ id: block.id, type: 'spacer', props: {}, style: {}, children: [] });
    expect(block.id).toMatch(blockIdPattern);
  });
});

describe('pageSchema', () => {
  const page = createPage({ id: 'home', title: 'Начало', children: [heading] });

  it('accepts a page whose root is a page block', () => {
    expect(pageSchema.parse(page)).toEqual(page);
    expect(page.root.type).toBe('page');
    expect(page.slug).toBe('');
  });

  it('only accepts lowercase latin slugs; the empty slug is the home page', () => {
    for (const slug of ['', 'about', 'za-men', 'blog-2026']) {
      expect(pageSchema.safeParse({ ...page, slug }).success, slug).toBe(true);
    }
    for (const slug of ['About', 'за-мен', 'a b', '-x', 'x-', 'a--b', '/about']) {
      expect(pageSchema.safeParse({ ...page, slug }).success, slug).toBe(false);
    }
  });

  it('limits SEO texts to what search engines show', () => {
    expect(pageSchema.safeParse({ ...page, seo: { title: 'x'.repeat(71) } }).success).toBe(false);
    expect(pageSchema.safeParse({ ...page, seo: { description: 'x'.repeat(161) } }).success).toBe(
      false,
    );
  });
});

describe('siteSchema', () => {
  const home = createPage({ id: 'home', title: 'Начало' });
  const about = createPage({ id: 'about', slug: 'za-men', title: 'За мен' });
  const site = {
    pages: [home, about],
    tokens: defaultTokens,
    settings: { name: 'Сайтът на Мария', language: 'bg' },
  };

  it('accepts a site with pages, tokens and settings', () => {
    expect(siteSchema.parse(site)).toEqual(site);
  });

  it('needs at least one page', () => {
    expect(siteSchema.safeParse({ ...site, pages: [] }).success).toBe(false);
  });

  it('does not allow two pages with the same slug or id', () => {
    const sameSlug = { ...about, id: 'other', slug: '' };
    expect(siteSchema.safeParse({ ...site, pages: [home, sameSlug] }).success).toBe(false);
    const sameId = { ...about, id: 'home' };
    expect(siteSchema.safeParse({ ...site, pages: [home, sameId] }).success).toBe(false);
  });
});
