import { describe, expect, it } from 'vitest';

import type { Point } from '../geometry.js';
import { cleanStroke } from '../preprocess.js';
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
import { measureAccuracy, recordedSamplesSchema, samplesToTemplates } from './accuracy.js';
import { createRecognizer } from './classify.js';
import { cloudScore, greedyCloudMatch, normalizeCloud, resampleCloud, toCloud } from './dollarP.js';
import { circleFit, countWiggles, glyphFeatures } from './features.js';
import { angleAt, resamplePolyline, shortStrawCorners } from './shortStraw.js';
import { defaultTemplates, makeTemplate, type PrimitiveKind } from './templates.js';

const recognizer = createRecognizer();
const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height });

/** Draws the paths by "hand", cleans the strokes like the pipeline does, and recognizes them. */
function recognizeDrawn(paths: Point[][], noise = 0, seed = 1) {
  const strokes = handDrawn(paths, { noise, seed }).map((stroke) => cleanStroke(stroke));
  return recognizer.recognizeStrokes(
    strokes.map((stroke) => stroke.points.map(([x, y]) => ({ x, y }))),
    strokes.map((stroke) => stroke.id),
  );
}

const shapes: Record<PrimitiveKind, (b: Box) => Point[][]> = {
  rectangle: (b) => rectanglePaths(b),
  circle: (b) => circlePaths(b),
  line: (b) => linePaths({ x: b.x, y: b.y }, { x: b.x + b.width, y: b.y }),
  triangle: (b) => trianglePaths(b),
  x: (b) => crossPaths(b),
  zigzag: (b) => zigzagPaths({ ...b, height: Math.min(b.height, b.width / 6) }, 8),
  check: (b) => checkPaths(b),
  hamburger: (b) => hamburgerPaths({ ...b, height: Math.min(b.height, b.width * 0.7) }),
};

describe('$P', () => {
  it('resamples any glyph to 32 points and normalizes size and place', () => {
    const points = rectanglePaths(box(10, 10, 300, 100))[0]!.map((point) => ({
      ...point,
      stroke: 0,
    }));
    const resampled = resampleCloud(points);
    expect(resampled).toHaveLength(32);
    const normalized = normalizeCloud(resampled);
    const xs = normalized.map((point) => point.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(1);
    expect(normalized.reduce((sum, point) => sum + point.x, 0)).toBeCloseTo(0);
  });

  it('finds no distance between a shape and itself, and some to another shape', () => {
    const square = toCloud(rectanglePaths(box(0, 0, 100, 100)));
    const ring = toCloud(circlePaths(box(0, 0, 100, 100)));
    expect(greedyCloudMatch(square, square)).toBeCloseTo(0);
    expect(greedyCloudMatch(square, ring)).toBeGreaterThan(0.5);
    expect(cloudScore(0.4)).toBe(1);
    expect(cloudScore(4)).toBe(0.25);
    expect(cloudScore(Infinity)).toBe(0);
  });

  it('matches a box drawn as four sides to a box drawn in one stroke', () => {
    const oneStroke = toCloud(rectanglePaths(box(0, 0, 200, 100)));
    const sides = toCloud(rectanglePaths(box(0, 0, 200, 100), true));
    const ring = toCloud(circlePaths(box(0, 0, 200, 100)));
    expect(greedyCloudMatch(sides, oneStroke)).toBeLessThan(greedyCloudMatch(sides, ring));
  });
});

describe('ShortStraw', () => {
  it('finds the corners of a box and none on a straight line', () => {
    const square = rectanglePaths(box(0, 0, 200, 200))[0]!;
    const even = resamplePolyline(square, 5);
    expect(shortStrawCorners(even)).toHaveLength(5);
    const line = resamplePolyline(linePaths({ x: 0, y: 0 }, { x: 300, y: 0 })[0]!, 5);
    expect(shortStrawCorners(line)).toEqual([0, line.length - 1]);
  });

  it('measures angles at corners', () => {
    expect(angleAt({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 })).toBeCloseTo(90);
    expect(angleAt({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 })).toBeCloseTo(180);
    expect(angleAt({ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 2 })).toBe(180);
  });
});

describe('features', () => {
  it('tell closed from open shapes, round from square, and count straight pieces', () => {
    const square = glyphFeatures(rectanglePaths(box(0, 0, 200, 200)));
    expect(square.closedness).toBeLessThan(0.05);
    expect(square.segments).toBe(4);
    expect(square.angles.every((angle) => Math.abs(angle - 90) < 10)).toBe(true);

    const line = glyphFeatures(linePaths({ x: 0, y: 0 }, { x: 300, y: 10 }));
    expect(line.closedness).toBeGreaterThan(0.9);
    expect(line.straightness[0]).toBeGreaterThan(0.99);

    expect(circleFit(circlePaths(box(0, 0, 300, 120))[0]!)).toBeLessThan(0.02);
    expect(circleFit(rectanglePaths(box(0, 0, 100, 100))[0]!)).toBeGreaterThan(0.05);
    expect(glyphFeatures(zigzagPaths(box(0, 0, 300, 30), 8)).segments).toBe(8);
  });

  it('count the up and down turns of a zigzag, but not the shake of a hand', () => {
    const zigzag = zigzagPaths(box(0, 0, 520, 30), 8)[0]!;
    expect(countWiggles(zigzag, 10)).toBe(7);
    const shaky = handDrawn(linePaths({ x: 0, y: 0 }, { x: 500, y: 0 }), { noise: 2, seed: 9 })[0]!;
    expect(
      countWiggles(
        shaky.points.map(([x, y]) => ({ x, y })),
        10,
      ),
    ).toBe(0);
    expect(countWiggles([], 10)).toBe(0);
  });
});

describe('recognizer', () => {
  for (const kind of Object.keys(shapes) as PrimitiveKind[]) {
    it(`recognizes a ${kind}, drawn cleanly and with a shaky hand`, () => {
      const paths = shapes[kind](box(100, 100, 240, 160));
      const clean = recognizeDrawn(paths);
      expect(clean.kind).toBe(kind);
      expect(clean.confidence).toBeGreaterThan(0.5);
      for (const seed of [1, 2, 3]) expect(recognizeDrawn(paths, 4, seed).kind).toBe(kind);
    });
  }

  it('recognizes a wide, flat zigzag as text, not as a line', () => {
    expect(recognizeDrawn(zigzagPaths(box(60, 200, 520, 30), 8), 2, 2).kind).toBe('zigzag');
  });

  it('recognizes a box drawn as four separate sides', () => {
    expect(recognizeDrawn(rectanglePaths(box(0, 0, 300, 120), true), 2).kind).toBe('rectangle');
  });

  it('keeps the next two guesses as alternatives and gives the box of the glyph', () => {
    const result = recognizeDrawn(shapes.circle(box(50, 60, 100, 100)), 2);
    expect(result.alternatives).toHaveLength(2);
    expect(result.alternatives.map((item) => item.kind)).not.toContain('circle');
    expect(result.box.x).toBeCloseTo(50, -1);
    expect(result.strokeIds).toHaveLength(1);
  });

  it('learns from added templates', () => {
    const star = [
      [
        { x: 50, y: 0 },
        { x: 65, y: 100 },
        { x: 0, y: 35 },
        { x: 100, y: 35 },
        { x: 35, y: 100 },
        { x: 50, y: 0 },
      ],
    ];
    const withStar = createRecognizer([...defaultTemplates(), makeTemplate('check', star)]);
    expect(withStar.recognizeStrokes(star).alternatives.length).toBe(2);
  });

  /**
   * Baseline accuracy on synthetic drawings: every kind at random sizes and proportions, with
   * a hand that shakes up to 5 units. Real drawings are measured with the template recorder.
   */
  it('recognizes at least 90 % of 160 random synthetic drawings', () => {
    const random = seededRandom(2026);
    let right = 0;
    let total = 0;
    for (const kind of Object.keys(shapes) as PrimitiveKind[]) {
      for (let i = 0; i < 20; i++) {
        const width = 80 + random() * 320;
        const height = kind === 'line' ? 0 : 60 + random() * 200;
        const paths = shapes[kind](box(random() * 400, random() * 400, width, height));
        const result = recognizeDrawn(paths, random() * 5, 100 + i);
        total += 1;
        if (result.kind === kind) right += 1;
      }
    }
    expect(right / total).toBeGreaterThanOrEqual(0.9);
  }, 30_000);

  it('measures accuracy on recorded samples and learns from them as templates', () => {
    const samples = [
      { kind: 'circle' as const, strokes: circlePaths(box(0, 0, 100, 100)) },
      { kind: 'rectangle' as const, strokes: rectanglePaths(box(0, 0, 300, 100)) },
      // Recorded under the wrong name on purpose: counted as a mistake.
      { kind: 'line' as const, strokes: crossPaths(box(0, 0, 100, 100)) },
    ];
    const accuracy = measureAccuracy(samples, recognizer);
    expect(accuracy).toMatchObject({ right: 2, total: 3, mistakes: { 'line → x': 1 } });
    expect(accuracy.byKind.circle).toEqual({ right: 1, total: 1 });
    expect(samplesToTemplates(samples)).toHaveLength(3);
    expect(recordedSamplesSchema.safeParse(samples).success).toBe(true);
    expect(recordedSamplesSchema.safeParse([{ kind: 'star', strokes: [] }]).success).toBe(false);
  });
});
