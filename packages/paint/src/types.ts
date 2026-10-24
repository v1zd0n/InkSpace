/** A point on the painting, in its own pixels (0, 0 is the top left corner). */
export interface Point {
  x: number;
  y: number;
}

/** A colour as red, green and blue from 0 to 255. */
export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** A box on the painting: its top left corner and its size. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How a mark is laid on what is already painted. */
export type Composite = 'source-over' | 'multiply' | 'destination-out';

/** What every tool is painted with. */
export interface Paint {
  /** `#rrggbb`. */
  color: string;
  /** The tool's size in pixels, 1–80. */
  size: number;
  /** 0–1. */
  opacity: number;
}

/**
 * One drawing instruction: what a brush, a line, a shape or a burst leaves on the layer. Tools
 * only make these; `applyOps()` draws them, so every tool can be tested without a canvas.
 */
export type PaintOp =
  | {
      kind: 'stroke';
      points: Point[];
      width: number;
      /** CSS colour, usually `rgba(…)`. */
      color: string;
      cap: 'round' | 'butt' | 'square';
      closed?: boolean;
      dash?: number[];
      composite?: Composite;
      /** A soft light around the stroke (the neon pen). */
      glow?: { color: string; blur: number };
    }
  | { kind: 'fill'; points: Point[]; color: string; composite?: Composite }
  | { kind: 'dot'; x: number; y: number; radius: number; color: string; composite?: Composite }
  | {
      kind: 'text';
      x: number;
      y: number;
      text: string;
      size: number;
      color: string;
      font: string;
      composite?: Composite;
    };

/** Pixels as a canvas gives them: RGBA, 4 bytes a pixel, row after row. */
export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Random numbers from 0 (included) to 1 (excluded); tests pass a seeded one. */
export type Random = () => number;
