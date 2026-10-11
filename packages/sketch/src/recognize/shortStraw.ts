import { boundsOf, distance, type Point } from '../geometry.js';

/**
 * ShortStraw corner finding (Wolin, Eoff and Hammond, "ShortStraw: A Simple and Effective Corner
 * Finder for Polylines", SBIM 2008).
 *
 * The idea: resample the stroke so points are evenly spaced, then for every point measure the
 * "straw" – the straight distance between the point a few steps before it and a few steps after
 * it. On a straight part the straw is as long as the path between them; at a corner the path
 * bends, so the straw is short. Points whose straw is clearly shorter than usual (below 95 % of
 * the median) and shortest in their neighbourhood are corners.
 *
 * Two clean-up passes follow, as in the paper: between two corners the path must be a straight
 * line (otherwise a corner was missed there and the shortest straw in between is added), and a
 * corner whose neighbours lie on one straight line with it is not a corner after all.
 */

/** Points on each side that make one straw. */
const window = 3;
/** Straight enough: chord at least this share of the path between two corners. */
const lineRatio = 0.95;

/** Spacing for the resampling: the bounding box diagonal divided by 40, as in the paper. */
export function strawSpacing(points: readonly Point[]): number {
  const box = boundsOf(points);
  return Math.hypot(box.width, box.height) / 40;
}

/** Evenly spaced copy of a polyline. */
export function resamplePolyline(points: readonly Point[], spacing: number): Point[] {
  const first = points[0];
  if (!first || spacing <= 0) return [...points];
  const result: Point[] = [first];
  let previous = first;
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const target = points[i]!;
    let segment = distance(previous, target);
    while (walked + segment >= spacing && segment > 0) {
      const share = (spacing - walked) / segment;
      const point = {
        x: previous.x + share * (target.x - previous.x),
        y: previous.y + share * (target.y - previous.y),
      };
      result.push(point);
      previous = point;
      segment = distance(previous, target);
      walked = 0;
    }
    walked += segment;
    previous = target;
  }
  const last = points[points.length - 1]!;
  if (distance(result[result.length - 1]!, last) > spacing / 2) result.push(last);
  return result;
}

function pathDistance(points: readonly Point[], from: number, to: number): number {
  let length = 0;
  for (let i = from + 1; i <= to; i++) length += distance(points[i - 1]!, points[i]!);
  return length;
}

function isLine(points: readonly Point[], from: number, to: number): boolean {
  const path = pathDistance(points, from, to);
  return path === 0 || distance(points[from]!, points[to]!) / path >= lineRatio;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/**
 * Corner indices of an evenly spaced polyline, always with the first and the last point. A
 * straight line gives [0, last]; a box drawn in one stroke gives its four corners plus the end.
 */
export function shortStrawCorners(points: readonly Point[]): number[] {
  const n = points.length;
  if (n <= window * 2) return n > 1 ? [0, n - 1] : [0];
  const straws = new Array<number>(n).fill(Infinity);
  for (let i = window; i < n - window; i++) {
    straws[i] = distance(points[i - window]!, points[i + window]!);
  }
  const threshold = median(straws.slice(window, n - window)) * 0.95;

  const corners = [0];
  for (let i = window; i < n - window; i++) {
    if (straws[i]! >= threshold) continue;
    // Walk to the shortest straw of this dip.
    let best = i;
    while (i < n - window && straws[i]! < threshold) {
      if (straws[i]! < straws[best]!) best = i;
      i++;
    }
    corners.push(best);
  }
  corners.push(n - 1);

  // A missed corner: the path between two corners is not straight, so add the shortest straw.
  for (let c = 1; c < corners.length; c++) {
    const from = corners[c - 1]!;
    const to = corners[c]!;
    if (to - from > 2 * window && !isLine(points, from, to)) {
      let best = from + window;
      for (let i = from + window; i <= to - window; i++) if (straws[i]! < straws[best]!) best = i;
      if (best > from && best < to) {
        corners.splice(c, 0, best);
        c--;
      }
    }
  }

  // A false corner: its neighbours make one straight line through it.
  for (let c = 1; c < corners.length - 1; c++) {
    if (isLine(points, corners[c - 1]!, corners[c + 1]!)) {
      corners.splice(c, 1);
      c--;
    }
  }
  return corners;
}

/** Angle in degrees at the middle point, from 0 (folded back) to 180 (straight on). */
export function angleAt(before: Point, at: Point, after: Point): number {
  const ax = before.x - at.x;
  const ay = before.y - at.y;
  const bx = after.x - at.x;
  const by = after.y - at.y;
  const lengths = Math.hypot(ax, ay) * Math.hypot(bx, by);
  if (lengths === 0) return 180;
  const cosine = Math.max(-1, Math.min(1, (ax * bx + ay * by) / lengths));
  return (Math.acos(cosine) * 180) / Math.PI;
}
