import { describe, expect, it } from 'vitest';

import { testPage } from './testPage.js';
import { allBlockIds, findBlock, outline, walk } from './tree.js';

describe('findBlock', () => {
  const page = testPage();

  it('finds a block with its parent, index and ancestors', () => {
    const found = findBlock(page, 'photo');
    expect(found?.block.type).toBe('image');
    expect(found?.parent?.id).toBe('left');
    expect(found?.index).toBe(0);
    expect(found?.ancestors.map((block) => block.id)).toEqual(['root', 'cols', 'left']);
  });

  it('finds the root, which has no parent', () => {
    const found = findBlock(page.root, 'root');
    expect(found?.parent).toBeNull();
    expect(found?.ancestors).toEqual([]);
  });

  it('returns undefined for unknown ids', () => {
    expect(findBlock(page, 'missing')).toBeUndefined();
  });
});

describe('walk', () => {
  it('visits blocks in document order with their depth', () => {
    const visited: string[] = [];
    walk(testPage().root, (block, { depth }) => {
      visited.push(`${depth}:${block.id}`);
    });
    expect(visited).toEqual([
      '0:root',
      '1:hero',
      '2:title',
      '2:intro',
      '1:cols',
      '2:left',
      '3:photo',
      '2:right',
      '1:foot',
    ]);
  });

  it('skips the children of a block when the visitor returns false', () => {
    const visited: string[] = [];
    walk(testPage().root, (block) => {
      visited.push(block.id);
      return block.id !== 'cols';
    });
    expect(visited).toEqual(['root', 'hero', 'title', 'intro', 'cols', 'foot']);
  });
});

describe('allBlockIds', () => {
  it('lists every id in the subtree', () => {
    expect(allBlockIds(testPage().root)).toHaveLength(9);
  });
});

describe('outline', () => {
  it('summarises the page as short indented lines', () => {
    expect(outline(testPage())).toBe(
      [
        'Page "Начало" (/)',
        '  section "Начало на страницата"',
        '    heading h1: Моята история',
        '    text: Аз съм учителка по история и обичам да пътувам из цяла Бълг…',
        '  columns',
        '    column',
        '      image: Учениците пред музея',
        '    column',
        '  footer: © 2026 Мария',
      ].join('\n'),
    );
  });
});
