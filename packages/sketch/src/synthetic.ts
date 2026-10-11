import type { Point } from './geometry.js';
import type { Box, Stroke, StrokePoint } from './types.js';

/**
 * Synthetic hand-drawn shapes for tests and for the recognizer's starting templates: perfect
 * shapes with seeded noise (the same seed always gives the same "hand"), drawn at a steady
 * speed. Not used while drawing.
 */

/** A small seeded random number generator (mulberry32), 0 to 1. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export interface HandOptions {
  /** How far the hand wobbles, in sketch units. */
  noise?: number;
  seed?: number;
  /** Time of the first point (ms since 1970). */
  start?: number;
  /** Pause between strokes of one shape, in ms. */
  pause?: number;
  /** Sketch units per point, like a pointer sampled 60 times a second. */
  spacing?: number;
}

const defaults = { noise: 0, seed: 1, start: 1_000_000, pause: 150, spacing: 6 };

/** Points every `spacing` units along the polyline (no noise yet). */
function along(path: readonly Point[], spacing: number): Point[] {
  const points: Point[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / spacing));
    for (let step = i === 1 ? 0 : 1; step <= steps; step++) {
      points.push({ x: a.x + ((b.x - a.x) * step) / steps, y: a.y + ((b.y - a.y) * step) / steps });
    }
  }
  return points;
}

/** Turns polylines into strokes, one per polyline, with noise and timing like a hand. */
export function handDrawn(
  paths: readonly (readonly Point[])[],
  options: HandOptions = {},
): Stroke[] {
  const { noise, seed, start, pause, spacing } = { ...defaults, ...options };
  const random = seededRandom(seed);
  let time = start;
  return paths.map((path, index) => {
    const points: StrokePoint[] = along(path, spacing).map(({ x, y }) => {
      time += 16;
      return [x + (random() - 0.5) * 2 * noise, y + (random() - 0.5) * 2 * noise, time, 0.5];
    });
    time += pause;
    return { id: `synthetic-${seed}-${index}`, pointer: 'mouse' as const, points };
  });
}

const corners = ({ x, y, width, height }: Box) => ({
  topLeft: { x, y },
  topRight: { x: x + width, y },
  bottomRight: { x: x + width, y: y + height },
  bottomLeft: { x, y: y + height },
});

/** A rectangle in one stroke, or (with `sides`) as four separate strokes. */
export function rectanglePaths(box: Box, sides = false): Point[][] {
  const { topLeft, topRight, bottomRight, bottomLeft } = corners(box);
  if (sides) {
    return [
      [topLeft, topRight],
      [topRight, bottomRight],
      [bottomRight, bottomLeft],
      [bottomLeft, topLeft],
    ];
  }
  return [[topLeft, topRight, bottomRight, bottomLeft, topLeft]];
}

export function linePaths(from: Point, to: Point): Point[][] {
  return [[from, to]];
}

/** An X: two strokes, corner to corner. */
export function crossPaths(box: Box): Point[][] {
  const { topLeft, topRight, bottomRight, bottomLeft } = corners(box);
  return [
    [topLeft, bottomRight],
    [topRight, bottomLeft],
  ];
}

/** A zigzag across the box, like the symbol for text. */
export function zigzagPaths(box: Box, teeth = 8): Point[][] {
  return [
    Array.from({ length: teeth + 1 }, (_, i) => ({
      x: box.x + (box.width * i) / teeth,
      y: i % 2 === 0 ? box.y + box.height : box.y,
    })),
  ];
}

/** A circle (or ellipse) in one stroke, starting at the top. */
export function circlePaths(box: Box, segments = 48): Point[][] {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  return [
    Array.from({ length: segments + 1 }, (_, i) => {
      const angle = -Math.PI / 2 + (Math.PI * 2 * i) / segments;
      return {
        x: cx + (Math.cos(angle) * box.width) / 2,
        y: cy + (Math.sin(angle) * box.height) / 2,
      };
    }),
  ];
}

/** A triangle pointing right (the "play" symbol), in one stroke. */
export function trianglePaths(box: Box): Point[][] {
  const a = { x: box.x, y: box.y };
  const b = { x: box.x + box.width, y: box.y + box.height / 2 };
  const c = { x: box.x, y: box.y + box.height };
  return [[a, b, c, a]];
}

/** A check mark: down to the bottom, then up to the top right. */
export function checkPaths(box: Box): Point[][] {
  return [
    [
      { x: box.x, y: box.y + box.height * 0.55 },
      { x: box.x + box.width * 0.35, y: box.y + box.height },
      { x: box.x + box.width, y: box.y },
    ],
  ];
}

/** Three short horizontal lines (a menu). */
export function hamburgerPaths(box: Box): Point[][] {
  return [0, 0.5, 1].map((share) => [
    { x: box.x, y: box.y + box.height * share },
    { x: box.x + box.width, y: box.y + box.height * share },
  ]);
}
