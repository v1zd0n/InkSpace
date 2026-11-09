import { describe, expect, it } from 'vitest';

import { loadingStrokes, pathOf, sketchTimeline, strokeLength } from './loadingTimeline';

describe('the timing of the loading drawing', () => {
  it('measures strokes and writes them as paths', () => {
    expect(
      strokeLength([
        [0, 0],
        [3, 4],
        [3, 10],
      ]),
    ).toBe(11);
    expect(
      pathOf([
        [1, 2],
        [3, 4],
      ]),
    ).toBe('M1 2 L3 4');
  });

  it('gives each stroke time by its length, and the pencil less for moves in the air', () => {
    // Two strokes of 10, 20 apart: 10 + 20 × 0.5 + 10 = 30 parts of half the loop.
    const timeline = sketchTimeline(
      [
        [
          [0, 0],
          [10, 0],
        ],
        [
          [10, 20],
          [20, 20],
        ],
      ],
      0.5,
      0.5,
    );
    expect(timeline.strokes).toEqual([
      { start: 0, end: 0.1667 },
      { start: 0.3333, end: 0.5 },
    ]);
    // The pencil goes 10 drawing, 20 in the air and 10 drawing, of 40 in all, then rests.
    expect(timeline.keyPoints).toBe('0;0.25;0.75;1;1');
    expect(timeline.keyTimes).toBe('0;0.1667;0.3333;0.5;1');
    expect(timeline.pencilPath).toBe('M0 0 L10 0 L10 20 L20 20');
  });

  it('goes on without a lift where a stroke starts where the last one ended', () => {
    const timeline = sketchTimeline(
      [
        [
          [0, 0],
          [10, 0],
        ],
        [
          [10, 0],
          [10, 10],
        ],
      ],
      1,
    );
    expect(timeline.strokes).toEqual([
      { start: 0, end: 0.5 },
      { start: 0.5, end: 1 },
    ]);
    expect(timeline.pencilPath).toBe('M0 0 L10 0 L10 10');
  });

  it('draws the whole little site in the first part of the loop, in order', () => {
    const { strokes } = sketchTimeline(loadingStrokes, 0.62);
    expect(strokes).toHaveLength(loadingStrokes.length);
    expect(strokes[0]!.start).toBe(0);
    expect(strokes.at(-1)!.end).toBeCloseTo(0.62, 3);
    for (const [index, stroke] of strokes.entries()) {
      expect(stroke.end).toBeGreaterThan(stroke.start);
      if (index > 0) expect(stroke.start).toBeGreaterThanOrEqual(strokes[index - 1]!.end);
    }
  });
});
