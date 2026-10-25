import { registry } from '@ssb/blocks';
import { type Block, createPage } from '@ssb/schema';
import { emptySketch } from '@ssb/sketch';
import { describe, expect, it } from 'vitest';

import { drawnExtent, type PlacedBox, shapeAnchor, sketchPlacement } from './sketchPlacement';

const block = (id: string, type: string, children: Block[] = []): Block => ({
  id,
  type,
  props: type === 'heading' ? { text: id, level: 2 } : {},
  style: {},
  children,
});

const page = createPage({
  id: 'p',
  title: 'Начало',
  children: [
    block('menu', 'navigation'),
    block('hero', 'section', [block('title', 'heading'), block('intro', 'text')]),
    block('about', 'section', [block('about-title', 'heading')]),
    block('footer', 'footer'),
  ],
});

/** The menu 80 px, the sections 600 px each, the footer 200 px; blocks in them 100 px apart. */
const boxes = new Map<string, PlacedBox>([
  ['menu', { top: 0, height: 80 }],
  ['hero', { top: 80, height: 600 }],
  ['title', { top: 120, height: 80 }],
  ['intro', { top: 220, height: 80 }],
  ['about', { top: 680, height: 600 }],
  ['about-title', { top: 720, height: 80 }],
  ['footer', { top: 1280, height: 200 }],
]);

const drawn = (...types: string[]) => [
  block(
    'new',
    'section',
    types.map((type, index) => block(`new-${index}`, type)),
  ),
];

describe('where a sketch lands on the page', () => {
  it('goes into the section it was drawn in, among its blocks by height', () => {
    const placed = sketchPlacement(
      page,
      registry,
      drawn('text', 'image'),
      { top: 210, bottom: 330 },
      boxes,
    );
    expect(placed.hostId).toBe('hero');
    expect(placed.ops).toEqual([
      {
        type: 'insert',
        parentId: 'hero',
        index: 1,
        block: expect.objectContaining({ id: 'new-0' }),
      },
      {
        type: 'insert',
        parentId: 'hero',
        index: 2,
        block: expect.objectContaining({ id: 'new-1' }),
      },
    ]);
    expect(placed.ids).toEqual(['new-0', 'new-1']);
  });

  it('becomes a new section between the sections when it crosses their edges', () => {
    const placed = sketchPlacement(page, registry, drawn('text'), { top: 600, bottom: 760 }, boxes);
    expect(placed.hostId).toBeNull();
    expect(placed.ops).toEqual([
      {
        type: 'insert',
        parentId: page.root.id,
        index: 2,
        block: expect.objectContaining({ id: 'new' }),
      },
    ]);
  });

  it('stays under the menu and above the footer', () => {
    const top = sketchPlacement(page, registry, drawn('text'), { top: 0, bottom: 60 }, boxes);
    expect(top.ops[0]).toMatchObject({ parentId: page.root.id, index: 1 });
    const bottom = sketchPlacement(
      page,
      registry,
      drawn('text'),
      { top: 1500, bottom: 1700 },
      boxes,
    );
    expect(bottom.ops[0]).toMatchObject({ parentId: page.root.id, index: 3 });
  });

  it('puts a drawn menu first and a drawn footer last', () => {
    const placed = sketchPlacement(
      page,
      registry,
      [block('new-menu', 'navigation'), ...drawn('text'), block('new-footer', 'footer')],
      { top: 1300, bottom: 1700 },
      boxes,
    );
    expect(placed.ops.map((op) => op.type === 'insert' && [op.block.id, op.index])).toEqual([
      ['new', 3],
      ['new-footer', 5],
      ['new-menu', 0],
    ]);
  });

  it('does not put into a section what it may not hold', () => {
    const placed = sketchPlacement(
      page,
      registry,
      [block('loose-footer', 'section', [block('inner-section', 'section')])],
      { top: 300, bottom: 400 },
      boxes,
    );
    expect(placed.hostId).toBeNull();
    // Drawn in the upper half of the first section: before it.
    expect(placed.ops[0]).toMatchObject({ parentId: page.root.id, index: 1 });
  });

  it('measures how far down the drawing goes, strokes and shapes alike', () => {
    expect(drawnExtent(emptySketch())).toBeNull();
    expect(
      drawnExtent({
        ...emptySketch(),
        strokes: [
          {
            id: 's',
            pointer: 'mouse',
            points: [
              [10, 300, 0, 0.5],
              [20, 420, 1, 0.5],
            ],
          },
        ],
        shapes: [{ id: 'x', kind: 'text', x: 0, y: 500, width: 100, height: 40 }],
      }),
    ).toEqual({ top: 300, bottom: 540 });
  });

  it('puts the first ready-made shape under the selected block, else under the page', () => {
    expect(shapeAnchor(page, 'intro', boxes, 1480)).toBe(300);
    expect(shapeAnchor(page, null, boxes, 1480)).toBe(1480);
    const deeper = new Map(boxes);
    deeper.delete('intro');
    // Not measured itself: under the section it is in.
    expect(shapeAnchor(page, 'intro', deeper, 1480)).toBe(680);
  });
});
