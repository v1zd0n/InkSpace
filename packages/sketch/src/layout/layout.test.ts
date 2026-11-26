import { checkA11y, registry } from '@ssb/blocks';
import { applyOps, type Block, createBlock, createPage, validate } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { createRecognizer } from '../recognize/classify.js';
import { emptySketch } from '../types.js';
import { buildLayout, replaceOperations } from './build.js';
import { alignmentIn, columnSpans, nearestSpaceToken, spacerSize } from './grid.js';
import { sketchToPage } from './pipeline.js';
import { blogSketch, paletteSketch, twoColumnSketch } from './sketchFixtures.js';
import { splitAlong, xyCut } from './xyCut.js';

const recognizer = createRecognizer();
const options = { registry, recognizer };

/** A compact picture of a block tree for snapshots: type, span, heading level, alignment. */
function outline(blocks: readonly Block[], depth = 0): string {
  return blocks
    .map((block) => {
      const extras = [
        block.style.base?.span && `span ${block.style.base.span}`,
        block.type === 'heading' && `h${String(block.props.level)}`,
        block.style.base?.textAlign && block.style.base.textAlign,
        block.type === 'spacer' && String(block.props.size),
      ].filter(Boolean);
      const line = `${'  '.repeat(depth)}${block.type}${extras.length ? ` (${extras.join(', ')})` : ''}`;
      return [line, outline(block.children, depth + 1)].filter(Boolean).join('\n');
    })
    .join('\n');
}

const at = (x: number, y: number, width: number, height: number) => ({
  box: { x, y, width, height },
});

describe('XY-cut', () => {
  it('splits at empty bands, tolerating a little overlap of hand-drawn boxes', () => {
    const items = [at(0, 0, 100, 50), at(0, 55, 100, 50), at(0, 200, 100, 50)];
    expect(splitAlong(items, 'y', 12).map((group) => group.length)).toEqual([1, 1, 1]);
    expect(splitAlong([at(0, 0, 100, 50), at(0, 45, 100, 50)], 'y', 12)).toHaveLength(2);
    expect(splitAlong([at(0, 0, 100, 50), at(0, 20, 100, 50)], 'y', 12)).toHaveLength(1);
  });

  it('keeps thin titles drawn side by side in one row, and apart from a box they touch', () => {
    // Three title lines over three cards, drawn at slightly different heights.
    const titles = [at(80, 988, 230, 4), at(475, 994, 230, 5), at(870, 984, 230, 6)];
    expect(splitAlong(titles, 'y', 12)).toHaveLength(1);
    const tree = xyCut(titles);
    expect(tree.kind).toBe('columns');
    // Titles far apart in height stay separate rows.
    expect(splitAlong([at(0, 100, 200, 4), at(300, 140, 200, 4)], 'y', 12)).toHaveLength(2);
    // A thin line just under a box is its own row, as before.
    expect(splitAlong([at(0, 0, 300, 200), at(0, 204, 300, 4)], 'y', 12)).toHaveLength(2);
  });

  it('reads rows first, then columns inside them, then rows again', () => {
    const tree = xyCut([
      at(0, 0, 1000, 50),
      at(0, 100, 400, 300),
      at(500, 100, 400, 100),
      at(500, 250, 400, 100),
    ]);
    expect(tree.kind).toBe('rows');
    if (tree.kind === 'item') throw new Error('expected rows');
    expect(tree.children.map((child) => child.kind)).toEqual(['item', 'columns']);
    const columns = tree.children[1]!;
    if (columns.kind === 'item') throw new Error('expected columns');
    expect(columns.children.map((child) => child.kind)).toEqual(['item', 'rows']);
  });

  it('keeps boxes that really overlap in reading order', () => {
    const tree = xyCut([at(50, 50, 100, 100), at(0, 0, 100, 100)]);
    if (tree.kind === 'item') throw new Error('expected a list');
    expect(tree.children.map((child) => child.box.x)).toEqual([0, 50]);
  });
});

describe('grid', () => {
  it('turns drawn widths into spans that fill the 12-column grid', () => {
    expect(columnSpans([600, 600])).toEqual([6, 6]);
    expect(columnSpans([360, 360, 360])).toEqual([4, 4, 4]);
    expect(columnSpans([600, 300])).toEqual([8, 4]);
    expect(columnSpans([300, 900])).toEqual([3, 9]);
    expect(columnSpans([500, 500, 500, 500, 500])).toEqual([3, 3, 2, 2, 2]);
    expect(columnSpans(Array.from({ length: 13 }, () => 10))).toHaveLength(13);
    expect(columnSpans([0, 0])).toEqual([6, 6]);
    expect(columnSpans([])).toEqual([]);
  });

  it('sees left, centred and right alignment from the margins', () => {
    const page = { x: 0, y: 0, width: 1280, height: 100 };
    expect(alignmentIn({ x: 440, y: 0, width: 400, height: 10 }, page)).toBe('center');
    expect(alignmentIn({ x: 800, y: 0, width: 400, height: 10 }, page)).toBe('right');
    expect(alignmentIn({ x: 60, y: 0, width: 400, height: 10 }, page)).toBe('left');
    expect(alignmentIn({ x: 0, y: 0, width: 1200, height: 10 }, page)).toBe('left');
  });

  it('snaps gaps to the nearest spacing token and makes spacers only for large bands', () => {
    expect(nearestSpaceToken(0)).toBe('token:space-1');
    expect(nearestSpaceToken(30)).toBe('token:space-6');
    expect(nearestSpaceToken(500)).toBe('token:space-10');
    expect(spacerSize(100)).toBeNull();
    expect(spacerSize(150)).toBe('md');
    expect(spacerSize(250)).toBe('lg');
    expect(spacerSize(400)).toBe('xl');
  });
});

describe('layout of fixture sketches', () => {
  it('lays out a hand-drawn blog page', () => {
    const { blocks, ignored } = sketchToPage(blogSketch(), options);
    expect(ignored).toEqual([]);
    expect(outline(blocks)).toMatchInlineSnapshot(`
      "navigation
      section
        heading (h1)
        columns
          column (span 6)
            image
          column (span 6)
            text
            button
        columns
          column (span 4)
            image
            text
          column (span 4)
            image
            text
          column (span 4)
            image
            text
      footer"
    `);
  });

  it('lays out a page made with the keyboard palette', () => {
    const { blocks } = sketchToPage(paletteSketch(), options);
    expect(outline(blocks)).toMatchInlineSnapshot(`
      "section
        heading (h1)
        image
        text
        button"
    `);
  });

  it('puts things drawn side by side into columns, and keeps a centred title centred', () => {
    const { blocks } = sketchToPage(twoColumnSketch(), options);
    expect(outline(blocks)).toMatchInlineSnapshot(`
      "section
        heading (h1, center)
        columns
          column (span 6)
            text
          column (span 6)
            image"
    `);
  });

  it('makes valid pages that follow the accessibility rules of the blocks', () => {
    for (const sketch of [blogSketch(), paletteSketch(), twoColumnSketch()]) {
      const { blocks } = sketchToPage(sketch, options);
      const page = createPage({ id: 'p', title: 'Скица', children: blocks });
      expect(validate(page, registry)).toMatchObject({ ok: true });
      const errors = checkA11y(page, registry).filter((issue) => issue.severity === 'error');
      // Only what people fill in after converting: picture descriptions and button addresses.
      for (const issue of errors) expect(['image-alt', 'link-href']).toContain(issue.ruleId);
      const h1 = page.root.children
        .flatMap(function collect(block): Block[] {
          return [block, ...block.children.flatMap(collect)];
        })
        .filter((block) => block.type === 'heading' && block.props.level === 1);
      expect(h1.length).toBeLessThanOrEqual(1);
    }
  });

  it('remembers in each block that it came from the sketch, and how sure it was', () => {
    const { blocks } = sketchToPage(paletteSketch(), options);
    const heading = blocks[0]!.children[0]!;
    expect(heading.meta).toMatchObject({ source: 'sketch', confidence: expect.any(Number) });
  });

  it('gives nothing for an empty sheet', () => {
    expect(sketchToPage(emptySketch(), options)).toEqual({
      blocks: [],
      candidates: [],
      ignored: [],
    });
    expect(buildLayout([], 1280)).toEqual([]);
  });
});

describe('replaceOperations', () => {
  it('replaces the page in one undoable list of operations', () => {
    const page = createPage({
      id: 'p',
      title: 'Стара',
      children: [createBlock('section', { id: 'old' }), createBlock('footer', { id: 'end' })],
    });
    const { blocks } = sketchToPage(paletteSketch(), options);
    const ops = replaceOperations(page, blocks);
    expect(ops.slice(0, 2)).toEqual([
      { type: 'remove', id: 'end' },
      { type: 'remove', id: 'old' },
    ]);
    const { page: next, inverses } = applyOps(page, ops);
    expect(next.root.children.map((block) => block.type)).toEqual(
      blocks.map((block) => block.type),
    );
    expect(applyOps(next, inverses).page).toEqual(page);
  });
});
