import { createBlock } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import type { Recognizer } from '../recognize/classify.js';
import type { PrimitiveKind } from '../recognize/templates.js';
import { emptySketch } from '../types.js';
import {
  blocksToOutline,
  correctBlocks,
  countBlocks,
  longestCommonSubsequence,
  pageMetrics,
  readingOrder,
  shapeMetrics,
  treeEditDistance,
  treeSimilarity,
} from './metrics.js';
import type { ExpectedBlock, ShapeItem } from './testSet.js';

/** A recognizer that answers from the first point's x: 0 rectangle, 1 circle, 2 line. */
const fake: Recognizer = {
  recognize: () => {
    throw new Error('not used');
  },
  recognizeStrokes: (strokes) => ({
    kind: (['rectangle', 'circle', 'line'] as const)[strokes[0]![0]!.x]!,
    box: { x: 0, y: 0, width: 1, height: 1 },
    confidence: 1,
    alternatives: [],
    strokeIds: [],
  }),
};

const drawing = (kind: PrimitiveKind, answer: number): ShapeItem => ({
  id: `${kind}-${answer}-${Math.random()}`,
  source: 'synthetic',
  kind,
  strokes: [[{ x: answer, y: 0 }]],
});

describe('shapeMetrics', () => {
  it('counts precision, recall, F1 and the confusion table', () => {
    const metrics = shapeMetrics(
      [
        drawing('rectangle', 0),
        drawing('rectangle', 0),
        drawing('rectangle', 1), // a rectangle taken for a circle
        drawing('circle', 1),
        drawing('line', 2),
      ],
      fake,
    );
    expect(metrics).toMatchObject({ total: 5, right: 4, accuracy: 0.8 });
    expect(metrics.confusion.rectangle).toMatchObject({ rectangle: 2, circle: 1, line: 0 });
    expect(metrics.byKind.rectangle).toMatchObject({
      support: 3,
      truePositives: 2,
      falseNegatives: 1,
      falsePositives: 0,
      precision: 1,
    });
    expect(metrics.byKind.rectangle.recall).toBeCloseTo(2 / 3);
    expect(metrics.byKind.circle).toMatchObject({
      support: 1,
      falsePositives: 1,
      recall: 1,
      precision: 0.5,
    });
    expect(metrics.byKind.circle.f1).toBeCloseTo(2 / 3);
    // A kind nobody drew and nothing was called: nothing to be wrong about.
    expect(metrics.byKind.triangle).toMatchObject({ support: 0, precision: 1, recall: 1 });
  });

  it('is 0 % accurate on an empty set, not a division by zero', () => {
    expect(shapeMetrics([], fake).accuracy).toBe(0);
  });
});

const section = (...children: ExpectedBlock[]): ExpectedBlock => ({ type: 'section', children });
const leaf = (type: string): ExpectedBlock => ({ type });

describe('tree edit distance (Zhang–Shasha)', () => {
  it('is 0 for the same tree and counts single changes as 1', () => {
    const tree = [section(leaf('heading'), leaf('text')), leaf('footer')];
    expect(treeEditDistance(tree, tree)).toBe(0);
    // Relabel one block.
    expect(treeEditDistance(tree, [section(leaf('heading'), leaf('image')), leaf('footer')])).toBe(
      1,
    );
    // Insert one block.
    expect(
      treeEditDistance(tree, [
        section(leaf('heading'), leaf('text'), leaf('button')),
        leaf('footer'),
      ]),
    ).toBe(1);
    // Delete one block: its children move up to its parent.
    expect(treeEditDistance(tree, [leaf('heading'), leaf('text'), leaf('footer')])).toBe(1);
  });

  it('finds the cheapest way also for deeper trees', () => {
    const a = [section(section(leaf('heading')), leaf('text'))];
    const b = [section(leaf('heading'), leaf('text'))];
    expect(treeEditDistance(a, b)).toBe(1);
    expect(treeEditDistance([], [section(leaf('heading'))])).toBe(2);
    // Two swapped blocks: two relabellings.
    expect(treeEditDistance([leaf('a'), leaf('b')], [leaf('b'), leaf('a')])).toBe(2);
  });

  it('turns into a similarity from 0 to 1', () => {
    const tree = [section(leaf('heading'), leaf('text'))];
    expect(treeSimilarity(tree, tree)).toBe(1);
    expect(treeSimilarity(tree, [section(leaf('heading'), leaf('image'))])).toBeCloseTo(2 / 3);
    expect(treeSimilarity([], [])).toBe(1);
    expect(treeSimilarity([leaf('a')], [leaf('b'), leaf('c'), leaf('d')])).toBe(0);
  });
});

describe('block accuracy', () => {
  it('counts expected blocks found in the same reading order', () => {
    const expected = [section(leaf('heading'), leaf('image'), leaf('text'))];
    expect(readingOrder(expected)).toEqual(['section', 'heading', 'image', 'text']);
    expect(countBlocks(expected)).toBe(4);
    expect(longestCommonSubsequence(['a', 'b', 'c'], ['a', 'c'])).toBe(2);
    // The image was missed; everything else is there, in order.
    expect(correctBlocks(expected, [section(leaf('heading'), leaf('text'))])).toBe(3);
  });

  it('measures pages through the pipeline, page by page and in total', () => {
    const produced = [
      createBlock('section', { children: [createBlock('heading'), createBlock('text')] }),
    ];
    expect(blocksToOutline(produced)).toEqual([section(leaf('heading'), leaf('text'))]);
    const metrics = pageMetrics(
      [
        {
          id: 'one',
          source: 'synthetic',
          sketch: emptySketch(),
          expected: [section(leaf('heading'), leaf('text'))],
        },
        {
          id: 'two',
          source: 'synthetic',
          sketch: emptySketch(),
          expected: [section(leaf('heading'), leaf('image'), leaf('text'))],
        },
      ],
      () => produced,
    );
    expect(metrics.pages.map((page) => [page.id, page.correctBlocks, page.blockAccuracy])).toEqual([
      ['one', 3, 1],
      ['two', 3, 0.75],
    ]);
    expect(metrics.blockAccuracy).toBeCloseTo(6 / 7);
    expect(metrics.treeSimilarity).toBeCloseTo((1 + 0.75) / 2);
  });
});
