import { brushSegment, type BrushStyle, brushStyles } from './brushes.js';
import { rgba, seededRandom } from './color.js';
import { curvePoints } from './live.js';
import { drawingPlaces, drawingStyleKinds } from './drawingVocabulary.js';
import type { Box, PaintOp, Point } from './types.js';

export { drawingPlaces, drawingStyleKinds } from './drawingVocabulary.js';

/**
 * A drawing is a picture made of strokes that stays a thing of its own over the painting – the
 * assistant's rocket, say – until it is put into the painting's pixels. It can be moved, sized,
 * turned, coloured and drawn again in another style; its strokes keep their shape because they are
 * kept as points, not pixels.
 */

/** How a drawing looks: a hand-drawn sketch, a plain outline, a coloured illustration, or a style
 * described in words. */
export type DrawingStyleKind = (typeof drawingStyleKinds)[number];

export interface DrawingStyle {
  kind: DrawingStyleKind;
  /** For `custom`: the style in the words people used ("like a child's crayon drawing"). */
  description?: string;
}

/** The grid a drawing's strokes are drawn on: 0–100 across and down its box. */
export const drawingGrid = 100;

export interface DrawingStroke {
  /** Points on the drawing's grid, 0–100 across and down its box. */
  points: Point[];
  brush: BrushStyle;
  /** `#rrggbb`. */
  color: string;
  /** In grid units (a hundredth of the box's smaller side), 0.3–8. */
  width: number;
  /** `#rrggbb`: the inside of a closed stroke is painted this colour first. */
  fill?: string;
  /** The stroke goes back to its first point. */
  closed?: boolean;
}

export interface Drawing {
  id: string;
  /** What it is, in the words people use ("Ракета"). */
  name: string;
  style: DrawingStyle;
  /** Where it is on the painting, before turning. */
  box: Box;
  /** Turned around the middle of its box, in degrees clockwise. */
  rotation: number;
  strokes: DrawingStroke[];
  /** Painted bitmap artwork; its details are edited with an image model rather than strokes. */
  image?: {
    dataUrl: string;
    sourceDataUrl?: string;
    width: number;
    height: number;
    prompt: string;
    model: string;
    background?: 'transparent' | 'scene';
  };
}

/** No drawing gets smaller than this, so it can still be seen and grabbed. */
export const minDrawingSide = 24;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * The points of a stroke as the assistant writes them – `"12,40 15,38 20,35"` – on the grid. Pairs
 * that are no numbers are left out and the rest kept on the grid.
 */
export function parsePoints(text: string): Point[] {
  const points: Point[] = [];
  for (const pair of text.trim().split(/\s+/)) {
    const [x, y] = pair.split(',').map(Number);
    if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    points.push({ x: clamp(x, 0, drawingGrid), y: clamp(y, 0, drawingGrid) });
  }
  return points;
}

/** A brush that is no brush of the paint mode becomes the pen. */
export function drawingBrush(name: string): BrushStyle {
  return (brushStyles as readonly string[]).includes(name) ? (name as BrushStyle) : 'pen';
}

const centerOf = ({ x, y, width, height }: Box): Point => ({ x: x + width / 2, y: y + height / 2 });

/** A point of the grid on the painting: in the box, turned around its middle. */
export function gridToCanvas(drawing: Drawing, point: Point): Point {
  const { box, rotation } = drawing;
  const local = {
    x: box.x + (point.x / drawingGrid) * box.width,
    y: box.y + (point.y / drawingGrid) * box.height,
  };
  if (!rotation) return local;
  const middle = centerOf(box);
  const turn = (rotation * Math.PI) / 180;
  const dx = local.x - middle.x;
  const dy = local.y - middle.y;
  return {
    x: middle.x + dx * Math.cos(turn) - dy * Math.sin(turn),
    y: middle.y + dx * Math.sin(turn) + dy * Math.cos(turn),
  };
}

/** A point of the painting on the drawing's grid (the other way round from `gridToCanvas`). */
export function canvasToGrid(drawing: Drawing, point: Point): Point {
  const { box, rotation } = drawing;
  let local = point;
  if (rotation) {
    const middle = centerOf(box);
    const turn = (-rotation * Math.PI) / 180;
    const dx = point.x - middle.x;
    const dy = point.y - middle.y;
    local = {
      x: middle.x + dx * Math.cos(turn) - dy * Math.sin(turn),
      y: middle.y + dx * Math.sin(turn) + dy * Math.cos(turn),
    };
  }
  return {
    x: ((local.x - box.x) / box.width) * drawingGrid,
    y: ((local.y - box.y) / box.height) * drawingGrid,
  };
}

/**
 * The stroke's line on the painting, its corners rounded: from the middle of one step to the
 * middle of the next through the point between them, as a hand draws.
 */
export function strokeLine(drawing: Drawing, stroke: DrawingStroke): Point[] {
  const points = stroke.points.map((point) => gridToCanvas(drawing, point));
  if (stroke.closed && points.length > 2) points.push(points[0]!);
  if (points.length < 3) return points;
  const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const line: Point[] = [points[0]!];
  let from = points[0]!;
  for (let index = 1; index < points.length - 1; index += 1) {
    const to = middle(points[index]!, points[index + 1]!);
    line.push(...curvePoints(from, points[index]!, to));
    from = to;
  }
  line.push(points[points.length - 1]!);
  return line;
}

/** How long a line is, along its points. */
export function lineLength(points: readonly Point[]): number {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    length += distance(points[index - 1]!, points[index]!);
  }
  return length;
}

/** The first part of a line, `share` (0–1) of its length. */
export function lineStart(points: readonly Point[], share: number): Point[] {
  if (share >= 1 || points.length < 2) return [...points];
  const goal = lineLength(points) * Math.max(0, share);
  const part: Point[] = [points[0]!];
  let gone = 0;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1]!;
    const to = points[index]!;
    const step = distance(from, to);
    if (gone + step >= goal) {
      const t = step === 0 ? 0 : (goal - gone) / step;
      part.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
      return part;
    }
    part.push(to);
    gone += step;
  }
  return part;
}

/** A stroke's width on the painting, from its grid units. */
export function strokeWidth(drawing: Drawing, stroke: DrawingStroke): number {
  const side = Math.min(drawing.box.width, drawing.box.height);
  return Math.max(0.75, (clamp(stroke.width, 0.3, 8) * side) / drawingGrid);
}

/** One number from a text, so a drawing's grain is the same each time it is drawn. */
function seedOf(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

/**
 * What the drawing leaves on the painting, drawn up to `progress` strokes: 2.5 is the first two
 * strokes and half of the third (the assistant drawing it). A stroke's fill comes with its last
 * point, under its line.
 */
export function drawingOps(drawing: Drawing, progress = drawing.strokes.length): PaintOp[] {
  const ops: PaintOp[] = [];
  drawing.strokes.forEach((stroke, index) => {
    const share = clamp(progress - index, 0, 1);
    if (share <= 0) return;
    const line = strokeLine(drawing, stroke);
    if (share >= 1 && stroke.fill && line.length > 2) {
      ops.push({ kind: 'fill', points: line, color: rgba(stroke.fill, 1) });
    }
    const drawn = lineStart(line, share);
    const random = seededRandom(seedOf(`${drawing.id}:${index}`));
    const paint = { color: stroke.color, size: strokeWidth(drawing, stroke), opacity: 1 };
    if (drawn.length === 1) {
      ops.push(...brushSegment(stroke.brush, drawn[0]!, drawn[0]!, paint, random));
    }
    for (let point = 1; point < drawn.length; point += 1) {
      ops.push(...brushSegment(stroke.brush, drawn[point - 1]!, drawn[point]!, paint, random));
    }
  });
  return ops;
}

/** Where the pen is at `progress`: the end of what is drawn so far; null before it starts. */
export function drawingPen(drawing: Drawing, progress: number): Point | null {
  if (progress <= 0 || drawing.strokes.length === 0) return null;
  const index = Math.min(drawing.strokes.length - 1, Math.ceil(progress) - 1);
  const stroke = drawing.strokes[index]!;
  const drawn = lineStart(strokeLine(drawing, stroke), clamp(progress - index, 0, 1));
  return drawn[drawn.length - 1] ?? null;
}

/** The box the drawing takes on the painting, turned: what is selected and saved. */
export function drawingBounds(drawing: Drawing): Box {
  if (!drawing.rotation) return { ...drawing.box };
  const corners = [
    { x: 0, y: 0 },
    { x: drawingGrid, y: 0 },
    { x: drawingGrid, y: drawingGrid },
    { x: 0, y: drawingGrid },
  ].map((corner) => gridToCanvas(drawing, corner));
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}

/** The topmost drawing at a point of the painting (the last one is on top); null for none. */
export function hitDrawing(drawings: readonly Drawing[], point: Point): Drawing | null {
  for (let index = drawings.length - 1; index >= 0; index -= 1) {
    const drawing = drawings[index]!;
    const grid = canvasToGrid(drawing, point);
    if (grid.x >= 0 && grid.x <= drawingGrid && grid.y >= 0 && grid.y <= drawingGrid) {
      return drawing;
    }
  }
  return null;
}

/** The drawing moved by `dx`, `dy` pixels. */
export function moveDrawing(drawing: Drawing, dx: number, dy: number): Drawing {
  return { ...drawing, box: { ...drawing.box, x: drawing.box.x + dx, y: drawing.box.y + dy } };
}

/** The drawing made `factor` times as big around its middle, never below `minDrawingSide`. */
export function scaleDrawing(drawing: Drawing, factor: number): Drawing {
  const { box } = drawing;
  const smallest = minDrawingSide / Math.min(box.width, box.height);
  const scale = Math.max(factor, smallest);
  const width = box.width * scale;
  const height = box.height * scale;
  const middle = centerOf(box);
  return {
    ...drawing,
    box: { x: middle.x - width / 2, y: middle.y - height / 2, width, height },
  };
}

/** The drawing turned by `degrees` clockwise, kept between 0 and 360. */
export function rotateDrawing(drawing: Drawing, degrees: number): Drawing {
  return { ...drawing, rotation: (((drawing.rotation + degrees) % 360) + 360) % 360 };
}

/**
 * The drawing in one colour: every line takes it, and fills take a light tint of it, so the
 * picture stays readable.
 */
export function recolorDrawing(drawing: Drawing, color: string): Drawing {
  return {
    ...drawing,
    strokes: drawing.strokes.map((stroke) => ({
      ...stroke,
      color,
      ...(stroke.fill ? { fill: lighten(color, 0.55) } : {}),
    })),
  };
}

function lighten(color: string, amount: number): string {
  const value = Number.parseInt(color.slice(1), 16);
  const channel = (shift: number) => {
    const part = (value >> shift) & 255;
    return Math.round(part + (255 - part) * amount)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(16)}${channel(8)}${channel(0)}`;
}

/** The brush each style draws its lines with; a custom style keeps the brushes it was given. */
const styleBrushes: Record<Exclude<DrawingStyleKind, 'custom'>, BrushStyle> = {
  sketch: 'pencil',
  outline: 'pen',
  illustration: 'brush',
};

/**
 * The same strokes drawn in another style: a sketch in pencil without fills, an outline with the
 * pen in one dark colour, an illustration with its fills.
 */
export function restyleDrawing(drawing: Drawing, style: DrawingStyle): Drawing {
  if (style.kind === 'custom') return { ...drawing, style };
  const brush = styleBrushes[style.kind];
  return {
    ...drawing,
    style,
    strokes: drawing.strokes.map((stroke) => {
      const { fill, ...line } = stroke;
      if (style.kind === 'outline') return { ...line, brush, color: '#2a2522' };
      if (style.kind === 'sketch') return { ...line, brush };
      return { ...line, brush, ...(fill ? { fill } : {}) };
    }),
  };
}

/** Where a new drawing goes on the painting, in words a person or the assistant says. */
export type DrawingPlace = (typeof drawingPlaces)[number];

/**
 * The box of a new drawing: a square `share` of the painting's smaller side, at the place named,
 * a margin away from the edges; `within` keeps it in a part of the painting (what is in view).
 */
export function placeBox(
  place: DrawingPlace,
  size: { width: number; height: number },
  share = 0.35,
  within: Box = { x: 0, y: 0, width: size.width, height: size.height },
): Box {
  const side = Math.max(minDrawingSide, Math.min(within.width, within.height) * share);
  const margin = Math.min(within.width, within.height) * 0.06;
  const column = place.includes('left') ? 0 : place.includes('right') ? 2 : 1;
  const row = place.startsWith('top') ? 0 : place.startsWith('bottom') ? 2 : 1;
  const across = [
    within.x + margin,
    within.x + (within.width - side) / 2,
    within.x + within.width - side - margin,
  ];
  const down = [
    within.y + margin,
    within.y + (within.height - side) / 2,
    within.y + within.height - side - margin,
  ];
  return { x: across[column]!, y: down[row]!, width: side, height: side };
}
