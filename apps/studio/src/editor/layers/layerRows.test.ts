import { createBlock } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { describe, expect, it } from 'vitest';

import { i18n } from '../../i18n';
import { blockSummary, layerLabel, visibleRows } from './layerRows';

const root = fixtures.blogHome.root;

describe('visibleRows', () => {
  it('lists the page blocks in reading order with their tree position', () => {
    const rows = visibleRows(root, new Set());
    expect(
      rows.slice(0, 3).map(({ block, level, posInSet, setSize, parentId }) => ({
        id: block.id,
        level,
        posInSet,
        setSize,
        parentId,
      })),
    ).toEqual([
      { id: 'hero', level: 1, posInSet: 1, setSize: 3, parentId: null },
      { id: 'hero-title', level: 2, posInSet: 1, setSize: 4, parentId: 'hero' },
      { id: 'hero-intro', level: 2, posInSet: 2, setSize: 4, parentId: 'hero' },
    ]);
    expect(rows.find((row) => row.block.id === 'post-1-title')?.level).toBe(4);
  });

  it('hides the children of collapsed blocks', () => {
    const rows = visibleRows(root, new Set(['hero', 'latest']));
    expect(rows.map((row) => row.block.id)).toEqual(['hero', 'latest', 'footer', 'footer-mail']);
    expect(rows[0]).toMatchObject({ hasChildren: true, expanded: false });
  });

  it('marks blocks without children as not expandable', () => {
    const title = visibleRows(root, new Set()).find((row) => row.block.id === 'hero-title');
    expect(title).toMatchObject({ hasChildren: false, expanded: false });
  });
});

describe('layerLabel', () => {
  const t = i18n.t.bind(i18n);

  it('reads a block as one sentence', () => {
    const heading = createBlock('heading', { props: { text: 'Моята история', level: 1 } });
    expect(layerLabel(heading, 'bg', t)).toBe('Заглавие, ниво 1: Моята история');

    const section = createBlock('section', { meta: { name: 'За мен' } });
    expect(layerLabel(section, 'bg', t)).toBe('Секция „За мен“');

    const image = createBlock('image', { props: { src: '/a.jpg', alt: 'Котка на прозореца' } });
    expect(layerLabel(image, 'bg', t)).toBe('Снимка: Котка на прозореца');
  });

  it('follows the UI language', () => {
    const heading = createBlock('heading', { props: { text: 'Hello', level: 2 } });
    expect(layerLabel(heading, 'en', i18n.getFixedT('en'))).toBe('Heading, level 2: Hello');
  });
});

describe('blockSummary', () => {
  it('shortens long text and joins lines', () => {
    const text = createBlock('text', { props: { text: `Първи ред\n${'а'.repeat(80)}` } });
    const summary = blockSummary(text) ?? '';
    expect(summary).toHaveLength(60);
    expect(summary.startsWith('Първи ред а')).toBe(true);
    expect(summary.endsWith('…')).toBe(true);
  });

  it('is undefined for blocks without text', () => {
    expect(blockSummary(createBlock('columns'))).toBeUndefined();
  });
});
