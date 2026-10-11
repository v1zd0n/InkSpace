import { z } from 'zod';

import { type Sketch, shapeKinds } from './types.js';

const finite = z.number().finite();

/** One point: x, y, time (ms since 1970) and pressure from 0 to 1. */
export const strokePointSchema = z.tuple([finite, finite, finite, z.number().min(0).max(1)]);

export const strokeSchema = z.strictObject({
  id: z.string().min(1).max(64),
  pointer: z.enum(['mouse', 'touch', 'pen']),
  points: z.array(strokePointSchema).max(20_000),
});

export const placedShapeSchema = z.strictObject({
  id: z.string().min(1).max(64),
  kind: z.enum(shapeKinds),
  x: finite,
  y: finite,
  width: z.number().positive(),
  height: z.number().positive(),
});

/**
 * The sketch format (see SPEC.md). Stored sketches are checked against it before use, so a
 * broken or old copy in the browser never crashes the canvas.
 */
export const sketchSchema: z.ZodType<Sketch> = z.strictObject({
  width: z.number().positive(),
  height: z.number().positive(),
  strokes: z.array(strokeSchema).max(5_000),
  shapes: z.array(placedShapeSchema).max(500),
});
