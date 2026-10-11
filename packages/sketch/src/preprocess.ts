import { boundsOf, distance, type Point, toPoint, unionBox } from './geometry.js';
import { averagePoints } from './render.js';
import { strokeBounds, strokeLength } from './strokes.js';
import type { Box, Sketch, Stroke, StrokePoint } from './types.js';

/**
 * Step 2 of the pipeline (A11): raw strokes become clean strokes grouped into glyphs, each
 * glyph one symbol the person meant (the four sides of a box, the two lines of an X).
 */

/** A group of strokes that together form one symbol. */
export interface Glyph {
  id: string;
  strokes: Stroke[];
  box: Box;
}

export interface CleanupOptions {
  /** Distance between resampled points, in sketch units. */
  spacing?: number;
  /** Moving-average radius in points (0 = none). Tremor tolerance uses a larger one. */
  smoothing?: number;
  /** Strokes shorter than this (sketch units) are taps or slips, not drawing. */
  minLength?: number;
}

export interface GroupOptions {
  /** Strokes that start at most this long after the previous one ends may belong together. */
  maxGapMs?: number;
  /** …if they also touch or come this close (sketch units). */
  maxDistance?: number;
}

export const cleanupDefaults = { spacing: 4, smoothing: 2, minLength: 8 } as const;
/** Stronger smoothing for shaky hands. */
export const tremorCleanup = { spacing: 4, smoothing: 5, minLength: 14 } as const;
export const groupDefaults = { maxGapMs: 500, maxDistance: 30 } as const;

function lerp(a: StrokePoint, b: StrokePoint, share: number): StrokePoint {
  return [
    a[0] + (b[0] - a[0]) * share,
    a[1] + (b[1] - a[1]) * share,
    a[2] + (b[2] - a[2]) * share,
    a[3] + (b[3] - a[3]) * share,
  ];
}

/**
 * Points at equal distances along the path, so fast strokes (few points far apart) and slow
 * ones (many points close together) look the same to the recognizer. Time and pressure are
 * interpolated with the position. The last point of the stroke is always kept.
 */
export function resample(points: readonly StrokePoint[], spacing: number): StrokePoint[] {
  const first = points[0];
  if (!first || points.length === 1 || spacing <= 0) return [...points];
  const result: StrokePoint[] = [first];
  let previous = first;
  // Distance walked since the last point that was kept.
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const target = points[i]!;
    let segment = distance(toPoint(previous), toPoint(target));
    while (walked + segment >= spacing && segment > 0) {
      const point = lerp(previous, target, (spacing - walked) / segment);
      result.push(point);
      previous = point;
      segment = distance(toPoint(previous), toPoint(target));
      walked = 0;
    }
    walked += segment;
    previous = target;
  }
  const last = points[points.length - 1]!;
  const kept = result[result.length - 1]!;
  if (kept[0] !== last[0] || kept[1] !== last[1]) result.push(last);
  return result;
}

/** One stroke resampled and smoothed. */
export function cleanStroke(stroke: Stroke, options: CleanupOptions = {}): Stroke {
  const { spacing, smoothing } = { ...cleanupDefaults, ...options };
  return { ...stroke, points: averagePoints(resample(stroke.points, spacing), smoothing) };
}

/** Strokes without the tiny ones (taps, slips of the pen). */
export function removeNoise(strokes: readonly Stroke[], minLength: number): Stroke[] {
  return strokes.filter((stroke) => {
    const box = strokeBounds(stroke);
    return strokeLength(stroke) >= minLength || Math.max(box.width, box.height) >= minLength;
  });
}

function startTime(stroke: Stroke): number {
  return stroke.points[0]?.[2] ?? 0;
}

function endTime(stroke: Stroke): number {
  return stroke.points[stroke.points.length - 1]?.[2] ?? 0;
}

/** Shortest distance between two strokes' points (0 when they cross or touch closely). */
export function strokeDistance(a: Stroke, b: Stroke): number {
  const boxA = strokeBounds(a);
  const boxB = strokeBounds(b);
  // Far-apart boxes are far apart strokes; no need to compare every point.
  const gapX = Math.max(0, boxA.x - (boxB.x + boxB.width), boxB.x - (boxA.x + boxA.width));
  const gapY = Math.max(0, boxA.y - (boxB.y + boxB.height), boxB.y - (boxA.y + boxA.height));
  let best = Math.hypot(gapX, gapY);
  if (best > 0) return best;
  best = Infinity;
  for (const p of a.points) {
    const point: Point = toPoint(p);
    for (const q of b.points) best = Math.min(best, distance(point, toPoint(q)));
  }
  return best;
}

/**
 * Groups strokes into glyphs: a stroke joins the glyph of an earlier one when it starts soon
 * after that one ends (people draw the parts of a symbol in one go) and touches it or comes
 * close. Strokes drawn later on top (an X added to a box after a while) stay separate glyphs;
 * the meaning rules (A13) read such shapes together.
 */
export function groupStrokes(strokes: readonly Stroke[], options: GroupOptions = {}): Glyph[] {
  const { maxGapMs, maxDistance } = { ...groupDefaults, ...options };
  const ordered = [...strokes].sort((a, b) => startTime(a) - startTime(b));
  const groups: Stroke[][] = [];
  for (const stroke of ordered) {
    const group = groups.find((candidate) =>
      candidate.some(
        (member) =>
          startTime(stroke) - endTime(member) <= maxGapMs &&
          strokeDistance(member, stroke) <= maxDistance,
      ),
    );
    if (group) group.push(stroke);
    else groups.push([stroke]);
  }
  return groups.map((members, index) => ({
    id: `glyph-${index + 1}`,
    strokes: members,
    box: members.map(strokeBounds).reduce(unionBox),
  }));
}

/** The whole of step 2: clean, drop noise, group. Tremor tolerance smooths harder. */
export function preprocess(
  sketch: Pick<Sketch, 'strokes'>,
  { tremor = false, group = {} }: { tremor?: boolean; group?: GroupOptions } = {},
): Glyph[] {
  const cleanup = tremor ? tremorCleanup : cleanupDefaults;
  const cleaned = sketch.strokes.map((stroke) => cleanStroke(stroke, cleanup));
  return groupStrokes(removeNoise(cleaned, cleanup.minLength), group);
}

/** Every point of a glyph, in drawing order (for the recognizer). */
export function glyphPoints(glyph: Glyph): Point[] {
  return glyph.strokes.flatMap((stroke) => stroke.points.map(toPoint));
}

/** The box of a list of points (re-exported for the recognizer's convenience). */
export const pointsBox = boundsOf;
