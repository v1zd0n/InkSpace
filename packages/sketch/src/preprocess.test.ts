import { describe, expect, it } from 'vitest';

import { distance, toPoint } from './geometry.js';
import {
  cleanStroke,
  groupStrokes,
  preprocess,
  removeNoise,
  resample,
  strokeDistance,
} from './preprocess.js';
import { strokeLength } from './strokes.js';
import {
  circlePaths,
  crossPaths,
  handDrawn,
  hamburgerPaths,
  linePaths,
  rectanglePaths,
  seededRandom,
  zigzagPaths,
} from './synthetic.js';
import type { Stroke, StrokePoint } from './types.js';

const box = { x: 100, y: 100, width: 300, height: 200 };

/** Largest distance of a stroke's points from the line y = `y`. */
const wobble = (stroke: Stroke, y: number) =>
  Math.max(...stroke.points.map((point) => Math.abs(point[1] - y)));

describe('synthetic shapes', () => {
  it('draw the same hand for the same seed, and a different one for another', () => {
    const one = seededRandom(7);
    const two = seededRandom(7);
    expect([one(), one(), one()]).toEqual([two(), two(), two()]);
    expect(seededRandom(8)()).not.toBe(seededRandom(7)());
    const [a] = handDrawn(linePaths({ x: 0, y: 0 }, { x: 300, y: 0 }), { noise: 4, seed: 3 });
    expect(wobble(a!, 0)).toBeLessThanOrEqual(4);
    expect(wobble(a!, 0)).toBeGreaterThan(1);
  });

  it('times the strokes of one shape like a hand: steady points, a short pause between strokes', () => {
    const sides = handDrawn(rectanglePaths(box, true), { pause: 150 });
    expect(sides).toHaveLength(4);
    const end = sides[0]!.points.at(-1)![2];
    const next = sides[1]!.points[0]![2];
    expect(next - end).toBe(150 + 16);
  });
});

describe('resample', () => {
  const line = (count: number): StrokePoint[] =>
    Array.from({ length: count }, (_, i) => [(100 * i) / (count - 1), 0, i * 10, 0.5] as const);

  it('puts points at equal distances and keeps the last one', () => {
    const points = resample(line(3), 10);
    expect(points).toHaveLength(11);
    for (let i = 1; i < points.length; i++) {
      expect(distance(toPoint(points[i - 1]!), toPoint(points[i]!))).toBeCloseTo(10);
    }
    expect(points.at(-1)).toEqual([100, 0, 20, 0.5]);
    // Time follows the position.
    expect(points[5]![2]).toBeCloseTo(10);
  });

  it('makes fast and slow drawing of the same line look the same', () => {
    expect(resample(line(2), 5)).toHaveLength(resample(line(60), 5).length);
  });

  it('leaves single points and empty strokes alone', () => {
    expect(resample([[1, 2, 3, 0.5]], 4)).toEqual([[1, 2, 3, 0.5]]);
    expect(resample([], 4)).toEqual([]);
  });
});

describe('cleanStroke and removeNoise', () => {
  it('smooths a shaky line, more with tremor tolerance', () => {
    const [shaky] = handDrawn(linePaths({ x: 0, y: 50 }, { x: 400, y: 50 }), { noise: 6, seed: 5 });
    const normal = cleanStroke(shaky!);
    const steady = cleanStroke(shaky!, { smoothing: 5 });
    expect(wobble(normal, 50)).toBeLessThan(wobble(shaky!, 50));
    expect(wobble(steady, 50)).toBeLessThan(wobble(normal, 50));
    // The line keeps its ends and its length roughly.
    expect(strokeLength(steady)).toBeGreaterThan(380);
  });

  it('drops taps and slips but keeps short real lines', () => {
    const [tap] = handDrawn(linePaths({ x: 10, y: 10 }, { x: 13, y: 11 }));
    const [dash] = handDrawn(linePaths({ x: 10, y: 10 }, { x: 40, y: 10 }));
    expect(removeNoise([tap!, dash!], 8)).toEqual([dash]);
  });
});

describe('groupStrokes', () => {
  it('puts the four sides of a box and the two lines of an X into one glyph each', () => {
    const sides = handDrawn(rectanglePaths(box, true), { noise: 2, seed: 1 });
    const cross = handDrawn(crossPaths({ x: 700, y: 100, width: 200, height: 200 }), {
      noise: 2,
      seed: 2,
      start: 9_000_000,
    });
    const glyphs = groupStrokes([...sides, ...cross]);
    expect(glyphs.map((glyph) => glyph.strokes.length)).toEqual([4, 2]);
    expect(glyphs[0]!.box.x).toBeCloseTo(100, -1);
  });

  it('keeps an X drawn into a box a while later as a glyph of its own', () => {
    const rectangle = handDrawn(rectanglePaths(box), { seed: 1 });
    const later = handDrawn(crossPaths(box), {
      seed: 2,
      start: rectangle[0]!.points.at(-1)![2] + 2_000,
    });
    expect(groupStrokes([...rectangle, ...later])).toHaveLength(2);
  });

  it('keeps shapes drawn quickly but far apart separate, and groups the three lines of a menu', () => {
    const left = handDrawn(zigzagPaths({ x: 0, y: 0, width: 200, height: 20 }), { seed: 1 });
    const right = handDrawn(zigzagPaths({ x: 600, y: 0, width: 200, height: 20 }), {
      seed: 2,
      start: left[0]!.points.at(-1)![2] + 100,
    });
    expect(groupStrokes([...left, ...right])).toHaveLength(2);
    const menu = handDrawn(hamburgerPaths({ x: 0, y: 400, width: 60, height: 40 }), { seed: 3 });
    expect(groupStrokes(menu)).toHaveLength(1);
  });

  it('measures how far apart two strokes are', () => {
    const [a] = handDrawn(linePaths({ x: 0, y: 0 }, { x: 100, y: 0 }));
    const [b] = handDrawn(linePaths({ x: 50, y: -50 }, { x: 50, y: 50 }));
    const [c] = handDrawn(linePaths({ x: 0, y: 100 }, { x: 100, y: 100 }));
    expect(strokeDistance(a!, b!)).toBeLessThan(6);
    expect(strokeDistance(a!, c!)).toBe(100);
  });
});

describe('preprocess', () => {
  it('cleans, drops noise and groups a whole sketch', () => {
    const sides = handDrawn(rectanglePaths(box, true), { noise: 3, seed: 4 });
    const [tap] = handDrawn(linePaths({ x: 900, y: 900 }, { x: 902, y: 901 }), {
      start: 5_000_000,
    });
    const circle = handDrawn(circlePaths({ x: 600, y: 600, width: 120, height: 120 }), {
      noise: 3,
      seed: 6,
      start: 7_000_000,
    });
    const glyphs = preprocess({ strokes: [...sides, tap!, ...circle] });
    expect(glyphs.map((glyph) => glyph.strokes.length)).toEqual([4, 1]);
    expect(preprocess({ strokes: [...sides, tap!, ...circle] }, { tremor: true })).toHaveLength(2);
    expect(preprocess({ strokes: [] })).toEqual([]);
  });
});
