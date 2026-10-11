import { strokeBounds } from './strokes.js';
import type { Box, ShapeKind, Sketch } from './types.js';

export type Row = 'top' | 'middle' | 'bottom';
export type Column = 'left' | 'centre' | 'right';

export interface ShapeSummary {
  id: string;
  kind: ShapeKind;
  row: Row;
  column: Column;
  width: number;
  height: number;
}

/** What is on the canvas, in a form the studio turns into words for screen readers. */
export interface SketchSummary {
  strokes: number;
  shapes: ShapeSummary[];
}

function third<T>(position: number, size: number, names: readonly [T, T, T]): T {
  const share = size > 0 ? position / size : 0.5;
  if (share < 1 / 3) return names[0];
  if (share < 2 / 3) return names[1];
  return names[2];
}

/**
 * Where the box's centre is: left, centre or right of the page, and top, middle or bottom of
 * what is drawn (not of the whole tall sheet, which is mostly empty).
 */
export function regionOf(
  box: Box,
  width: number,
  top: number,
  bottom: number,
): { row: Row; column: Column } {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  return {
    column: third(cx, width, ['left', 'centre', 'right']),
    row: third(cy - top, bottom - top, ['top', 'middle', 'bottom']),
  };
}

/** The shapes in reading order (top to bottom, then left to right) with where each one is. */
export function sketchSummary(sketch: Sketch): SketchSummary {
  const boxes = [...sketch.shapes, ...sketch.strokes.map(strokeBounds)];
  const top = Math.min(...boxes.map((box) => box.y));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  const shapes = [...sketch.shapes]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((shape) => ({
      id: shape.id,
      kind: shape.kind,
      width: shape.width,
      height: shape.height,
      ...regionOf(shape, sketch.width, top, bottom),
    }));
  return { strokes: sketch.strokes.length, shapes };
}
