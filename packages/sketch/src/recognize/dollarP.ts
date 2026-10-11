import type { Point } from '../geometry.js';

/**
 * The $P point-cloud recognizer (Vatavu, Anthony and Wobbrock, "Gestures as Point Clouds: A $P
 * Recognizer for User Interface Prototypes", ICMI 2012).
 *
 * The idea: forget the order and the direction in which the lines were drawn and look only at
 * the shape as a cloud of points. Two drawings of the same symbol, normalized to the same size
 * and place, have clouds that lie on top of each other; a different symbol does not. So:
 *
 * 1. Resample the glyph to n = 32 points spread evenly over all its strokes.
 * 2. Scale it so its larger side is 1 (keeping the proportions) and move its centroid to (0, 0).
 * 3. Match each point of the glyph to the nearest still-free point of a template, greedily,
 *    and add up the distances; earlier points of the matching count more (weights from 1 down
 *    to 1/n), because the first matches are the most reliable.
 * 4. Start the matching at several points (every √n-th) and in both directions (glyph to
 *    template and back) and keep the smallest total: that is the cloud distance.
 *
 * The template with the smallest distance wins. Because it compares clouds, a box drawn in one
 * stroke and a box drawn as four sides, or an X drawn left line first or right line first, all
 * match the same template, which is why $P suits sketches made of several strokes.
 */

export const cloudSize = 32;

/** One glyph or template as $P sees it: points with the number of the stroke they belong to. */
export interface CloudPoint extends Point {
  stroke: number;
}

/** Total length of all strokes (the jumps between strokes do not count). */
function pathLength(points: readonly CloudPoint[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    if (a.stroke === b.stroke) length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return length;
}

/** n points at equal distances along all strokes together. */
export function resampleCloud(points: readonly CloudPoint[], n = cloudSize): CloudPoint[] {
  const first = points[0];
  if (!first) return [];
  const interval = pathLength(points) / (n - 1);
  if (interval === 0) return Array.from({ length: n }, () => ({ ...first }));
  const source = points.map((point) => ({ ...point }));
  const result: CloudPoint[] = [{ ...first }];
  let walked = 0;
  for (let i = 1; i < source.length; i++) {
    const a = source[i - 1]!;
    const b = source[i]!;
    if (a.stroke !== b.stroke) continue;
    const segment = Math.hypot(b.x - a.x, b.y - a.y);
    if (walked + segment >= interval && segment > 0) {
      const share = (interval - walked) / segment;
      const point = {
        x: a.x + share * (b.x - a.x),
        y: a.y + share * (b.y - a.y),
        stroke: b.stroke,
      };
      result.push(point);
      // The new point becomes the start of the rest of this segment.
      source.splice(i, 0, point);
      walked = 0;
    } else {
      walked += segment;
    }
  }
  // Rounding can leave the last point out.
  while (result.length < n) result.push({ ...source[source.length - 1]! });
  return result.slice(0, n);
}

/** Scaled so the larger side is 1 (proportions kept), centroid at (0, 0). */
export function normalizeCloud(points: readonly CloudPoint[]): CloudPoint[] {
  if (points.length === 0) return [];
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const scaled = points.map((point) => ({
    x: (point.x - minX) / size,
    y: (point.y - minY) / size,
    stroke: point.stroke,
  }));
  const cx = scaled.reduce((sum, point) => sum + point.x, 0) / scaled.length;
  const cy = scaled.reduce((sum, point) => sum + point.y, 0) / scaled.length;
  return scaled.map((point) => ({ x: point.x - cx, y: point.y - cy, stroke: point.stroke }));
}

/** Resample and normalize: what is stored for a template and computed for each glyph. */
export function toCloud(strokes: readonly (readonly Point[])[]): CloudPoint[] {
  const points = strokes.flatMap((stroke, index) =>
    stroke.map((point) => ({ x: point.x, y: point.y, stroke: index })),
  );
  return normalizeCloud(resampleCloud(points));
}

/** Greedy matching from `start`: each point takes the nearest free point of the other cloud. */
function cloudDistance(a: readonly CloudPoint[], b: readonly CloudPoint[], start: number): number {
  const n = a.length;
  const taken = new Array<boolean>(n).fill(false);
  let sum = 0;
  let i = start;
  do {
    let best = Infinity;
    let index = -1;
    for (let j = 0; j < n; j++) {
      if (taken[j]) continue;
      const d = Math.hypot(a[i]!.x - b[j]!.x, a[i]!.y - b[j]!.y);
      if (d < best) {
        best = d;
        index = j;
      }
    }
    taken[index] = true;
    // Earlier matches weigh more: 1 for the first, down to 1/n for the last.
    const weight = 1 - ((i - start + n) % n) / n;
    sum += weight * best;
    i = (i + 1) % n;
  } while (i !== start);
  return sum;
}

/** The $P distance between two clouds of the same size (smaller is more alike). */
export function greedyCloudMatch(a: readonly CloudPoint[], b: readonly CloudPoint[]): number {
  const n = a.length;
  if (n === 0 || n !== b.length) return Infinity;
  const step = Math.max(1, Math.floor(Math.sqrt(n)));
  let best = Infinity;
  for (let start = 0; start < n; start += step) {
    best = Math.min(best, cloudDistance(a, b, start), cloudDistance(b, a, start));
  }
  return best;
}

/**
 * A distance turned into a score from 0 to 1, as in the $P reference code: 1 up to a distance
 * of 1, then 1 / distance.
 */
export function cloudScore(distance: number): number {
  if (!Number.isFinite(distance)) return 0;
  return distance > 1 ? 1 / distance : 1;
}
