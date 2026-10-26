import { registry } from '@ssb/blocks';
import { type Block, createPage } from '@ssb/schema';
import { checkPaths, createRecognizer, zigzagPaths } from '@ssb/sketch';
import { describe, expect, it } from 'vitest';

import { biggerHeading, type GestureBox, moveOperation, readGesture, reversals } from './gestures';

const block = (
  id: string,
  type: string,
  props: Record<string, unknown> = {},
  children: Block[] = [],
  meta?: Block['meta'],
): Block => ({ id, type, props, style: {}, children, ...(meta && { meta }) });

const page = createPage({
  id: 'p',
  title: 'Начало',
  children: [
    block('hero', 'section', {}, [
      block('title', 'heading', { text: 'Здравейте', level: 2 }),
      block('photo', 'image', { src: '', alt: '' }, [], {
        source: 'sketch',
        confidence: 0.4,
        alternatives: ['section'],
      }),
    ]),
    block('about', 'section', {}, [block('about-text', 'text', { text: 'За нас' })]),
    block('footer', 'footer'),
  ],
});

const boxes = new Map<string, GestureBox>([
  ['hero', { top: 0, height: 600, left: 0, width: 1280 }],
  ['title', { top: 60, height: 60, left: 200, width: 600 }],
  ['photo', { top: 200, height: 300, left: 200, width: 500 }],
  ['about', { top: 600, height: 400, left: 0, width: 1280 }],
  ['about-text', { top: 700, height: 80, left: 200, width: 600 }],
  ['footer', { top: 1000, height: 200, left: 0, width: 1280 }],
]);

const recognizer = createRecognizer();
const asPoints = (paths: { x: number; y: number }[][]) =>
  paths.flat().map(({ x, y }) => [x, y] as const);
const read = (points: readonly (readonly [number, number])[]) =>
  readGesture(points, boxes, page, recognizer);

/** A loop around a box, a little outside it. */
const loopAround = (box: GestureBox) => {
  const points: [number, number][] = [];
  for (let step = 0; step <= 40; step += 1) {
    const angle = (step / 40) * Math.PI * 2;
    points.push([
      box.left + box.width / 2 + Math.cos(angle) * (box.width / 2 + 20),
      box.top + box.height / 2 + Math.sin(angle) * (box.height / 2 + 20),
    ]);
  }
  return points;
};

describe('pen gestures on the site', () => {
  it('counts how often a stroke turns back', () => {
    expect(
      reversals([
        [0, 0],
        [100, 0],
      ]),
    ).toBe(0);
    expect(
      reversals(asPoints(zigzagPaths({ x: 0, y: 0, width: 300, height: 40 }, 8))),
    ).toBeGreaterThanOrEqual(4);
  });

  it('selects the biggest block a loop goes around', () => {
    expect(read(loopAround(boxes.get('photo')!))).toEqual({ kind: 'select', id: 'photo' });
    expect(read(loopAround(boxes.get('about')!))).toEqual({ kind: 'select', id: 'about' });
  });

  it('removes the block a scribble covers', () => {
    const scribble = asPoints(zigzagPaths({ x: 720, y: 680, width: 200, height: 120 }, 10));
    // Centred on the text of the second section, which is not wide enough to hold it all.
    expect(read(scribble.map(([x, y]) => [x - 420, y] as const))).toEqual({
      kind: 'remove',
      id: 'about-text',
    });
  });

  it('makes a heading bigger with a line under it, but never a second main heading', () => {
    expect(
      read([
        [220, 132],
        [760, 134],
      ]),
    ).toEqual({ kind: 'bigger', id: 'title' });
    expect(biggerHeading(page, 'title')).toEqual({
      type: 'updateProps',
      id: 'title',
      patch: { level: 1 },
    });
    const withH1 = createPage({
      id: 'q',
      title: 'Друга',
      children: [block('h1', 'heading', { text: 'Главно', level: 1 }), ...page.root.children],
    });
    expect(biggerHeading(withH1, 'title')).toBeNull();
    expect(biggerHeading(withH1, 'h1')).toBeNull();
  });

  it('confirms a block the sketch was unsure about with a check mark', () => {
    const check = asPoints(checkPaths({ x: 380, y: 280, width: 120, height: 100 }));
    expect(read(check)).toEqual({ kind: 'confirm', id: 'photo' });
  });

  it('moves a block along a line, into a section or between the sections', () => {
    expect(
      read([
        [300, 400],
        [500, 760],
      ]),
    ).toEqual({ kind: 'move', id: 'photo', to: [500, 760] });
    expect(moveOperation(page, registry, 'photo', [500, 760], boxes)).toEqual({
      type: 'move',
      id: 'photo',
      newParentId: 'about',
      index: 1,
    });
    // The second section above the first one: between the page's own blocks.
    expect(moveOperation(page, registry, 'about', [600, 100], boxes)).toEqual({
      type: 'move',
      id: 'about',
      newParentId: page.root.id,
      index: 0,
    });
    // Never under the footer.
    expect(moveOperation(page, registry, 'hero', [600, 1190], boxes)).toMatchObject({
      newParentId: page.root.id,
      index: 1,
    });
  });

  it('reads nothing in a short or aimless stroke', () => {
    expect(
      read([
        [10, 10],
        [12, 12],
      ]),
    ).toBeNull();
    expect(
      read([
        [300, 300],
        [400, 320],
      ]),
    ).toBeNull();
  });
});
