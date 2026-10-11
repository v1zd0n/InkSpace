import {
  boundsOf,
  boxContainsPoint,
  distance,
  distanceToSegment,
  type Point,
  toPoint,
} from './geometry.js';
import type { Box, PlacedShape, Sketch, Stroke } from './types.js';

export function strokeBounds(stroke: Stroke): Box {
  return boundsOf(stroke.points.map(toPoint));
}

/** Length of the stroke's path. */
export function strokeLength(stroke: Stroke): number {
  let length = 0;
  for (let i = 1; i < stroke.points.length; i++) {
    length += distance(toPoint(stroke.points[i - 1]!), toPoint(stroke.points[i]!));
  }
  return length;
}

/** Whether the stroke passes within `radius` of the point (used by the eraser). */
export function strokeHit(stroke: Stroke, point: Point, radius: number): boolean {
  const { points } = stroke;
  if (points.length === 0) return false;
  if (!boxContainsPoint(strokeBounds(stroke), point, radius)) return false;
  if (points.length === 1) return distance(toPoint(points[0]!), point) <= radius;
  for (let i = 1; i < points.length; i++) {
    if (distanceToSegment(point, toPoint(points[i - 1]!), toPoint(points[i]!)) <= radius) {
      return true;
    }
  }
  return false;
}

/** Whether the point is on the shape (its box, with a margin for fingers). */
export function shapeHit(shape: PlacedShape, point: Point, radius: number): boolean {
  return boxContainsPoint(shape, point, radius);
}

/** The sketch without the strokes and shapes the eraser touched at `point`. */
export function eraseAt(sketch: Sketch, point: Point, radius: number): Sketch {
  const strokes = sketch.strokes.filter((stroke) => !strokeHit(stroke, point, radius));
  const shapes = sketch.shapes.filter((shape) => !shapeHit(shape, point, radius));
  if (strokes.length === sketch.strokes.length && shapes.length === sketch.shapes.length) {
    return sketch;
  }
  return { ...sketch, strokes, shapes };
}
