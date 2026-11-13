import {
  brushStyles,
  type Drawing,
  drawingPlaces,
  type DrawingStroke,
  drawingStyleKinds,
  parsePoints,
} from '@ssb/paint';
import { z } from 'zod';

/** The most strokes a drawing may have, and points a stroke: enough for a detailed picture. */
export const maxDrawingStrokes = 120;
export const maxStrokePoints = 80;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const illustrationImageSchema = z.object({
  sourceDataUrl: z
    .string()
    .max(6_000_000)
    .regex(/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/)
    .optional(),
  dataUrl: z
    .string()
    .max(6_000_000)
    .regex(/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/),
  width: z.number().int().min(64).max(2048),
  height: z.number().int().min(64).max(2048),
  prompt: z.string().max(4000),
  model: z.string().max(120),
  background: z.enum(['transparent', 'scene']).optional(),
});

export const drawingStyleSchema = z.object({
  kind: z.enum(drawingStyleKinds),
  description: z.string().max(200).optional(),
});

/**
 * A stroke as the assistant sends it: its points on the grid as text (`"12,40 15,38"`), the brush,
 * the colour, the width and an optional fill. Unknown brushes become the pen.
 */
export const strokeSchema = z.object({
  points: z.string().max(maxStrokePoints * 12),
  brush: z.string().max(20),
  color: hex,
  width: z.number().min(0.1).max(20),
  fill: hex.optional(),
  closed: z.boolean().optional(),
});
export type StrokeData = z.infer<typeof strokeSchema>;

const boxSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive(),
});

/** A stroke of a drawing on the painting: the points read, the brush one of the paint mode's. */
export function strokeOf(data: StrokeData): DrawingStroke | null {
  const points = parsePoints(data.points).slice(0, maxStrokePoints);
  if (points.length === 0) return null;
  const brush = (brushStyles as readonly string[]).includes(data.brush)
    ? (data.brush as DrawingStroke['brush'])
    : 'pen';
  return {
    points,
    brush,
    color: data.color,
    width: Math.min(8, Math.max(0.3, data.width)),
    ...(data.fill ? { fill: data.fill } : {}),
    ...(data.closed ? { closed: true } : {}),
  };
}

/** A stroke of the painting as the assistant reads it (the other way of `strokeOf`). */
export function strokeData(stroke: DrawingStroke): StrokeData {
  const round = (value: number) => Math.round(value * 10) / 10;
  return {
    points: stroke.points.map((point) => `${round(point.x)},${round(point.y)}`).join(' '),
    brush: stroke.brush,
    color: stroke.color,
    width: round(stroke.width),
    ...(stroke.fill ? { fill: stroke.fill } : {}),
    ...(stroke.closed ? { closed: true } : {}),
  };
}

/** A drawing kept in the browser with its painting. */
export const drawingSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().max(80),
  style: drawingStyleSchema,
  box: boxSchema,
  rotation: z.number(),
  image: illustrationImageSchema.optional(),
  strokes: z
    .array(
      z.object({
        points: z.array(z.object({ x: z.number(), y: z.number() })).max(maxStrokePoints),
        brush: z.enum(brushStyles),
        color: hex,
        width: z.number(),
        fill: hex.optional(),
        closed: z.boolean().optional(),
      }),
    )
    .max(maxDrawingStrokes),
});

/** The drawings kept with a painting; anything broken is left out. */
export function readDrawings(value: unknown): Drawing[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const parsed = drawingSchema.safeParse(item);
    return parsed.success ? [parsed.data as Drawing] : [];
  });
}

export const drawingPlaceSchema = z.enum(drawingPlaces);
