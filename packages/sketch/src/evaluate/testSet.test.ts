import { describe, expect, it } from 'vitest';

import { emptySketch } from '../types.js';
import { mergeTestSets, outlineToText, textToOutline } from './testSet.js';

const shape = (id: string) => ({
  id,
  source: 'person' as const,
  author: 'p01',
  device: 'mouse' as const,
  kind: 'rectangle' as const,
  strokes: [
    [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ],
  ],
});

describe('the test set files', () => {
  it('merge into one set and check every item', () => {
    const set = mergeTestSets([
      { version: 1, shapes: [shape('a')] },
      {
        version: 1,
        pages: [
          {
            id: 'p',
            source: 'synthetic',
            sketch: emptySketch(),
            expected: [{ type: 'section', children: [{ type: 'heading' }] }],
          },
        ],
      },
    ]);
    expect(set.shapes.map((item) => item.id)).toEqual(['a']);
    expect(set.pages[0]?.expected[0]?.children?.[0]?.type).toBe('heading');
  });

  it('refuse broken items and ids that appear twice', () => {
    expect(() =>
      mergeTestSets([{ version: 1, shapes: [{ ...shape('a'), kind: 'star' }] }]),
    ).toThrow();
    expect(() => mergeTestSets([{ version: 2 }])).toThrow();
    expect(() =>
      mergeTestSets([
        { version: 1, shapes: [shape('a')] },
        { version: 1, shapes: [shape('a')] },
      ]),
    ).toThrow('Test set item "a" appears twice');
  });
});

describe('outlines as text', () => {
  const blocks = [
    { type: 'navigation' },
    {
      type: 'section',
      children: [
        { type: 'heading' },
        { type: 'columns', children: [{ type: 'column', children: [{ type: 'image' }] }] },
      ],
    },
  ];

  it('write one block per line with two spaces per level, and read it back', () => {
    const text = outlineToText(blocks);
    expect(text).toBe('navigation\nsection\n  heading\n  columns\n    column\n      image');
    expect(textToOutline(text)).toEqual({ blocks });
  });

  it('accept tabs, blank lines and capitals', () => {
    expect(textToOutline('Section\n\n\tHeading\n')).toEqual({
      blocks: [{ type: 'section', children: [{ type: 'heading' }] }],
    });
  });

  it('say what is wrong: nothing written, a bad indent or an unknown block', () => {
    expect(textToOutline('  \n')).toEqual({ problem: { code: 'empty' } });
    expect(textToOutline('section\n   heading')).toEqual({ problem: { code: 'indent', line: 2 } });
    expect(textToOutline('section\n    heading')).toEqual({ problem: { code: 'indent', line: 2 } });
    expect(textToOutline('section\n  picture', new Set(['section', 'image']))).toEqual({
      problem: { code: 'unknownType', line: 2, type: 'picture' },
    });
  });
});
