import { boundsOf, distance, type Point } from '../geometry.js';
import { angleAt, resamplePolyline, shortStrawCorners, strawSpacing } from './shortStraw.js';

/**
 * Simple geometric measurements of a glyph. They explain a shape in words a person can check:
 * "closed, four corners of about 90°" is a rectangle; "closed, every point about as far from the
 * middle" is a circle; "one stroke, as long as the distance between its ends" is a line.
 */
export interface GlyphFeatures {
  strokes: number;
  /** Gap between where drawing started and where it ended, as a share of the path (0 = closed). */
  closedness: number;
  /** How much the distance from the middle varies, after squaring the box (0 = perfect circle). */
  circleFit: number;
  /** Width divided by height of the bounding box (capped at 100). */
  aspect: number;
  /** Straight pieces in all strokes together (ShortStraw corners split the strokes). */
  segments: number;
  /** Angles at the corners in degrees (also where a closed shape starts and ends). */
  angles: number[];
  /** Straight distance between the ends divided by the path, per stroke (1 = straight). */
  straightness: number[];
  /** The direction of each straight stroke in degrees: 0 is horizontal, 90 is vertical. */
  directions: number[];
}

function pathLength(points: readonly Point[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += distance(points[i - 1]!, points[i]!);
  return length;
}

/** 0 for a perfect circle (or ellipse, since the box is squared first), growing with wobble. */
export function circleFit(points: readonly Point[]): number {
  const box = boundsOf(points);
  if (points.length < 3 || box.width === 0 || box.height === 0) return 1;
  const squared = points.map((point) => ({
    x: (point.x - box.x) / box.width,
    y: (point.y - box.y) / box.height,
  }));
  const cx = squared.reduce((sum, point) => sum + point.x, 0) / squared.length;
  const cy = squared.reduce((sum, point) => sum + point.y, 0) / squared.length;
  const radii = squared.map((point) => Math.hypot(point.x - cx, point.y - cy));
  const mean = radii.reduce((sum, radius) => sum + radius, 0) / radii.length;
  const variance = radii.reduce((sum, radius) => sum + (radius - mean) ** 2, 0) / radii.length;
  return mean === 0 ? 1 : Math.sqrt(variance) / mean;
}

/** Measures a glyph given as its strokes (each a list of points, in drawing order). */
export function glyphFeatures(strokes: readonly (readonly Point[])[]): GlyphFeatures {
  const all = strokes.flat();
  const box = boundsOf(all);
  const first = all[0] ?? { x: 0, y: 0 };
  const last = all[all.length - 1] ?? first;
  const total = strokes.reduce((sum, stroke) => sum + pathLength(stroke), 0);
  const closedness = total === 0 ? 1 : distance(first, last) / total;

  let segments = 0;
  const angles: number[] = [];
  const straightness: number[] = [];
  const directions: number[] = [];
  const spacing = Math.max(strawSpacing(all), 1);
  for (const stroke of strokes) {
    const even = resamplePolyline(stroke, spacing);
    const corners = shortStrawCorners(even);
    segments += Math.max(1, corners.length - 1);
    for (let c = 1; c < corners.length - 1; c++) {
      angles.push(angleAt(even[corners[c - 1]!]!, even[corners[c]!]!, even[corners[c + 1]!]!));
    }
    const length = pathLength(stroke);
    const ends = stroke.length > 1 ? distance(stroke[0]!, stroke[stroke.length - 1]!) : 0;
    straightness.push(length === 0 ? 0 : ends / length);
    if (stroke.length > 1) {
      const dx = stroke[stroke.length - 1]!.x - stroke[0]!.x;
      const dy = stroke[stroke.length - 1]!.y - stroke[0]!.y;
      const degrees = (Math.abs(Math.atan2(dy, dx)) * 180) / Math.PI;
      directions.push(Math.min(degrees, 180 - degrees));
    }
  }

  // A closed single stroke also turns where it started and ended (a box drawn from a corner).
  if (strokes.length === 1 && closedness < 0.2) {
    const even = resamplePolyline(strokes[0]!, spacing);
    if (even.length > 6) {
      const angle = angleAt(even[even.length - 4]!, even[0]!, even[3]!);
      if (angle < 135) {
        angles.push(angle);
        // The corner at the start splits the first and last piece, which were counted apart.
      } else {
        segments = Math.max(1, segments - 1);
      }
    }
  }

  return {
    strokes: strokes.length,
    closedness,
    circleFit: circleFit(all),
    aspect: Math.min(100, box.height === 0 ? 100 : box.width / box.height),
    segments,
    angles,
    straightness,
    directions,
  };
}
