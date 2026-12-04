import { registry } from '@ssb/blocks';
import { allBlockIds, applyOp, createPage, validate } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { describe, expect, it } from 'vitest';

import { insertPlace, libraryTypes, starterBlock } from './insertPlace';

// Blog page: hero (title, intro, photo, cta), latest (title, row: post-1…3), footer (mail).
const page = fixtures.blogHome;

describe('insertPlace', () => {
  it('puts a block inside the selected block when it may hold it', () => {
    expect(insertPlace(page, registry, 'text', 'hero')).toEqual({ parentId: 'hero', index: 4 });
    expect(insertPlace(page, registry, 'button', 'post-2')).toEqual({
      parentId: 'post-2',
      index: 3,
    });
  });

  it('puts a block right after the selected one otherwise', () => {
    expect(insertPlace(page, registry, 'text', 'hero-title')).toEqual({
      parentId: 'hero',
      index: 1,
    });
  });

  it('climbs to the nearest parent that accepts it', () => {
    // A section cannot go into a heading or a section, but after the hero section in the page.
    expect(insertPlace(page, registry, 'section', 'hero-title')).toEqual({
      parentId: page.root.id,
      index: 1,
    });
    // A column only goes into columns: after the column the heading sits in.
    expect(insertPlace(page, registry, 'column', 'post-1-title')).toEqual({
      parentId: 'latest-row',
      index: 1,
    });
  });

  it('adds to the end of the page, before the footer, when nothing is selected', () => {
    expect(insertPlace(page, registry, 'section', null)).toEqual({
      parentId: page.root.id,
      index: 2,
    });
    expect(insertPlace(page, registry, 'footer', null)).toEqual({
      parentId: page.root.id,
      index: 3,
    });
  });

  it('always puts a menu first on the page, where it becomes the header', () => {
    expect(insertPlace(page, registry, 'navigation', 'post-2')).toEqual({
      parentId: page.root.id,
      index: 0,
    });
    expect(insertPlace(page, registry, 'navigation', null)).toEqual({
      parentId: page.root.id,
      index: 0,
    });
  });

  it('finds the first place that accepts a block the page itself does not', () => {
    expect(insertPlace(page, registry, 'heading', null)).toEqual({ parentId: 'hero', index: 4 });
    const empty = createPage({ id: 'empty', title: 'Празна' });
    expect(insertPlace(empty, registry, 'heading', null)).toBeNull();
  });
});

describe('starterBlock', () => {
  it('gives sections a heading and columns two columns with text', () => {
    const section = starterBlock('section');
    expect(section.children.map((child) => [child.type, child.props.level])).toEqual([
      ['heading', 2],
    ]);
    const columns = starterBlock('columns');
    expect(columns.children.map((column) => column.children[0]?.type)).toEqual(['text', 'text']);
  });

  it('makes blocks that keep the page valid, with new ids every time', () => {
    for (const type of libraryTypes(registry)) {
      const place = insertPlace(page, registry, type, null);
      expect(place, type).not.toBeNull();
      const block = starterBlock(type);
      const next = applyOp(page, {
        type: 'insert',
        parentId: place!.parentId,
        index: place!.index,
        block,
      }).page;
      expect(validate(next, registry).ok, type).toBe(true);
      const ids = allBlockIds(next.root);
      expect(new Set(ids).size, type).toBe(ids.length);
    }
  });

  it('offers every block people add themselves', () => {
    expect(libraryTypes(registry)).toEqual([
      'button',
      'card',
      'columns',
      'contact-form',
      'divider',
      'faq',
      'feature',
      'footer',
      'gallery',
      'heading',
      'illustration',
      'image',
      'marquee',
      'navigation',
      'quote',
      'scene',
      'section',
      'spacer',
      'stats',
      'sticker',
      'text',
      'video',
    ]);
  });
});
