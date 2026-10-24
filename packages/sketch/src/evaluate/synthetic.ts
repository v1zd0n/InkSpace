import type { Point } from '../geometry.js';
import { blogSketch, paletteSketch, twoColumnSketch } from '../layout/sketchFixtures.js';
import { cleanStroke } from '../preprocess.js';
import { type PrimitiveKind, primitiveKinds } from '../recognize/templates.js';
import {
  checkPaths,
  circlePaths,
  crossPaths,
  hamburgerPaths,
  handDrawn,
  linePaths,
  rectanglePaths,
  seededRandom,
  trianglePaths,
  zigzagPaths,
} from '../synthetic.js';
import type { Box } from '../types.js';
import type { ExpectedBlock, PageItem, ShapeItem, TestSet } from './testSet.js';

/** The polylines of each kind of shape in a box, as the synthetic hand draws them. */
export const shapePaths: Readonly<Record<PrimitiveKind, (box: Box) => Point[][]>> = {
  rectangle: (box) => rectanglePaths(box),
  circle: (box) => circlePaths(box),
  line: (box) => linePaths({ x: box.x, y: box.y }, { x: box.x + box.width, y: box.y }),
  triangle: (box) => trianglePaths(box),
  x: (box) => crossPaths(box),
  zigzag: (box) => zigzagPaths({ ...box, height: Math.min(box.height, box.width / 6) }, 8),
  check: (box) => checkPaths(box),
  hamburger: (box) => hamburgerPaths({ ...box, height: Math.min(box.height, box.width * 0.7) }),
};

/**
 * Shape drawings by the synthetic hand: every kind at random sizes and proportions, with a hand
 * that shakes from not at all up to `maxNoise` units, cleaned like the pipeline cleans strokes.
 */
export function syntheticShapes(perKind = 25, maxNoise = 8, seed = 2026): ShapeItem[] {
  const random = seededRandom(seed);
  return primitiveKinds.flatMap((kind) =>
    Array.from({ length: perKind }, (_, index): ShapeItem => {
      const width = 80 + random() * 320;
      const height = kind === 'line' ? 0 : 60 + random() * 200;
      const paths = shapePaths[kind]({ x: random() * 400, y: random() * 400, width, height });
      const noise = Math.round(random() * maxNoise * 10) / 10;
      const strokes = handDrawn(paths, { noise, seed: seed + index }).map((stroke) =>
        cleanStroke(stroke).points.map(([x, y]) => ({ x, y })),
      );
      return { id: `synthetic-${kind}-${index + 1}`, source: 'synthetic', kind, strokes };
    }),
  );
}

/** What a person expects of the three fixture pages (the blocks of the page, top level first). */
export const fixtureExpectations: Readonly<
  Record<'blog' | 'palette' | 'twoColumns', ExpectedBlock[]>
> = {
  blog: [
    { type: 'navigation' },
    {
      type: 'section',
      children: [
        { type: 'heading' },
        {
          type: 'columns',
          children: [
            { type: 'column', children: [{ type: 'image' }] },
            { type: 'column', children: [{ type: 'text' }, { type: 'button' }] },
          ],
        },
        {
          type: 'columns',
          children: [1, 2, 3].map(() => ({
            type: 'column',
            children: [{ type: 'image' }, { type: 'text' }],
          })),
        },
      ],
    },
    { type: 'footer' },
  ],
  palette: [
    {
      type: 'section',
      children: [{ type: 'heading' }, { type: 'image' }, { type: 'text' }, { type: 'button' }],
    },
  ],
  twoColumns: [
    {
      type: 'section',
      children: [
        { type: 'heading' },
        {
          type: 'columns',
          children: [
            { type: 'column', children: [{ type: 'text' }] },
            { type: 'column', children: [{ type: 'image' }] },
          ],
        },
      ],
    },
  ],
};

/**
 * Whole pages by the synthetic hand: the fixture pages drawn with more and more shake, from
 * other seeds and shifted on the sheet, each with what a person expects of it.
 */
export function syntheticPages(noises: readonly number[] = [2, 4, 6, 8], seeds = 2): PageItem[] {
  const pages: PageItem[] = [
    {
      id: 'synthetic-page-palette',
      source: 'synthetic',
      sketch: paletteSketch(),
      expected: fixtureExpectations.palette,
    },
  ];
  for (const noise of noises) {
    for (let copy = 0; copy < seeds; copy += 1) {
      const hand = { noise, seed: copy * 100, shift: { x: copy * 15, y: copy * 25 } };
      pages.push(
        {
          id: `synthetic-page-blog-n${noise}-${copy + 1}`,
          source: 'synthetic',
          sketch: blogSketch(hand),
          expected: fixtureExpectations.blog,
        },
        {
          id: `synthetic-page-two-columns-n${noise}-${copy + 1}`,
          source: 'synthetic',
          sketch: twoColumnSketch(hand),
          expected: fixtureExpectations.twoColumns,
        },
      );
    }
  }
  return pages;
}

/** The synthetic starting set: 200 shapes and 17 pages, until people's drawings come in. */
export function syntheticTestSet(): TestSet {
  return { shapes: syntheticShapes(), pages: syntheticPages() };
}
