import type { Point } from './geometry.js';
import { strokeBounds } from './strokes.js';
import type { Box, PlacedShape, ShapeKind, Sketch } from './types.js';

/** Size of each shape when it is first placed, in sketch units. */
export const shapeDefaults: Record<ShapeKind, { width: number; height: number }> = {
  box: { width: 1180, height: 400 },
  image: { width: 560, height: 360 },
  heading: { width: 600, height: 40 },
  text: { width: 560, height: 120 },
  button: { width: 220, height: 64 },
  circle: { width: 96, height: 96 },
  video: { width: 560, height: 320 },
  menu: { width: 64, height: 48 },
};

/** Shapes never get smaller than this, so they stay visible and can be grabbed. */
export const minShapeSize = 16;
/** Space left between a new shape and what is already drawn. */
const placeGap = 40;
const pageMargin = 50;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** The box kept inside the sketch, no smaller than the minimum size. */
export function fitBox(box: Box, sketch: Pick<Sketch, 'width' | 'height'>): Box {
  const width = clamp(Math.round(box.width), minShapeSize, sketch.width);
  const height = clamp(Math.round(box.height), minShapeSize, sketch.height);
  return {
    x: clamp(Math.round(box.x), 0, sketch.width - width),
    y: clamp(Math.round(box.y), 0, sketch.height - height),
    width,
    height,
  };
}

/** Lowest point of everything drawn so far (0 for an empty sketch). */
export function contentBottom(sketch: Sketch): number {
  let bottom = 0;
  for (const shape of sketch.shapes) bottom = Math.max(bottom, shape.y + shape.height);
  for (const stroke of sketch.strokes) {
    const box = strokeBounds(stroke);
    bottom = Math.max(bottom, box.y + box.height);
  }
  return bottom;
}

/**
 * A new shape of the palette under everything drawn so far, at the left margin, like the next
 * line of a page. People then move and resize it with the arrow keys.
 */
export function placeShape(sketch: Sketch, kind: ShapeKind, id: string): PlacedShape {
  const size = shapeDefaults[kind];
  const bottom = contentBottom(sketch);
  const y = bottom === 0 ? pageMargin : bottom + placeGap;
  return { id, kind, ...fitBox({ x: pageMargin, y, ...size }, sketch) };
}

/** The shape moved by (dx, dy), kept inside the sketch. */
export function moveShape(shape: PlacedShape, dx: number, dy: number, sketch: Sketch): PlacedShape {
  return { ...shape, ...fitBox({ ...shape, x: shape.x + dx, y: shape.y + dy }, sketch) };
}

/** The shape grown or shrunk at its right and bottom edges, kept inside the sketch. */
export function resizeShape(
  shape: PlacedShape,
  dw: number,
  dh: number,
  sketch: Sketch,
): PlacedShape {
  const width = clamp(shape.width + dw, minShapeSize, sketch.width - shape.x);
  const height = clamp(shape.height + dh, minShapeSize, sketch.height - shape.y);
  return { ...shape, width: Math.round(width), height: Math.round(height) };
}

/** The sketch with one shape replaced (by id). */
export function replaceShape(sketch: Sketch, shape: PlacedShape): Sketch {
  return { ...sketch, shapes: sketch.shapes.map((item) => (item.id === shape.id ? shape : item)) };
}

/** How a shape is drawn: rectangles, ellipses and lines, in sketch units. */
export type ShapePart =
  | { type: 'rect'; box: Box }
  | { type: 'ellipse'; box: Box }
  | { type: 'line'; points: Point[]; closed?: boolean };

/** A zigzag across the box at height `y`, like handwriting drawn as a symbol for text. */
function zigzag(box: Box, y: number, amplitude: number): Point[] {
  const teeth = Math.max(2, Math.round(box.width / 40));
  const step = box.width / teeth;
  return Array.from({ length: teeth + 1 }, (_, i) => ({
    x: box.x + i * step,
    y: y + (i % 2 === 0 ? amplitude : -amplitude),
  }));
}

/** The symbol of each shape, as in the "how to draw" legend. */
export function shapeParts(shape: PlacedShape): ShapePart[] {
  const { x, y, width, height } = shape;
  const box = { x, y, width, height };
  const right = x + width;
  const bottom = y + height;
  const middle = y + height / 2;
  switch (shape.kind) {
    case 'box':
    case 'button':
      return [{ type: 'rect', box }];
    case 'circle':
      return [{ type: 'ellipse', box }];
    case 'image':
      return [
        { type: 'rect', box },
        {
          type: 'line',
          points: [
            { x, y },
            { x: right, y: bottom },
          ],
        },
        {
          type: 'line',
          points: [
            { x: right, y },
            { x, y: bottom },
          ],
        },
      ];
    case 'video': {
      const side = Math.min(width, height) * 0.4;
      const cx = x + width / 2;
      return [
        { type: 'rect', box },
        {
          type: 'line',
          closed: true,
          points: [
            { x: cx - side / 3, y: middle - side / 2 },
            { x: cx + (side * 2) / 3, y: middle },
            { x: cx - side / 3, y: middle + side / 2 },
          ],
        },
      ];
    }
    case 'heading':
      return [
        {
          type: 'line',
          points: [
            { x, y: middle },
            { x: right, y: middle },
          ],
        },
      ];
    case 'text': {
      const rows = Math.max(1, Math.round(height / 40));
      const rowHeight = height / rows;
      const amplitude = Math.min(8, rowHeight / 4);
      return Array.from({ length: rows }, (_, i) => ({
        type: 'line' as const,
        points: zigzag(box, y + rowHeight * (i + 0.5), amplitude),
      }));
    }
    case 'menu':
      return [0, 0.5, 1].map((share) => ({
        type: 'line' as const,
        points: [
          { x, y: y + height * share },
          { x: right, y: y + height * share },
        ],
      }));
  }
}
