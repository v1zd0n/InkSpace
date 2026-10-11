/**
 * The sketch format: what the drawing canvas (A10) captures and the pipeline (A11–A14) reads.
 * Coordinates are sketch units: the sketch is as wide as a desktop page (1280 units), so a
 * box drawn across half the sketch becomes half the page.
 */

/** One sampled point: position, time (ms since 1970, so strokes of different sessions order), pressure 0–1. */
export type StrokePoint = readonly [x: number, y: number, t: number, pressure: number];

/** What drew the stroke. Mouse and touch have no real pressure, so the renderer simulates it. */
export type PointerKind = 'mouse' | 'touch' | 'pen';

/** One line drawn without lifting the pen. */
export interface Stroke {
  id: string;
  pointer: PointerKind;
  points: StrokePoint[];
}

/** An axis-aligned rectangle in sketch units. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Perfect shapes from the shape palette, for people who cannot draw. Each is the symbol of the
 * "how to draw" legend (A13), so it skips recognition (A12) but still goes through meaning
 * (A13) and layout (A14).
 */
export const shapeKinds = [
  'box',
  'image',
  'heading',
  'text',
  'button',
  'circle',
  'video',
  'menu',
] as const;
export type ShapeKind = (typeof shapeKinds)[number];

/** A shape from the palette, placed and sized with the keyboard or the pointer. */
export interface PlacedShape extends Box {
  id: string;
  kind: ShapeKind;
}

/** Everything on the canvas. */
export interface Sketch {
  width: number;
  height: number;
  strokes: Stroke[];
  shapes: PlacedShape[];
}

/** Sketch width in units: a desktop page, so widths map straight to the 12-column grid. */
export const sketchWidth = 1280;
/** Sketch height in units: room for a long page; people zoom and scroll to reach it all. */
export const sketchHeight = 1800;

export function emptySketch(): Sketch {
  return { width: sketchWidth, height: sketchHeight, strokes: [], shapes: [] };
}
