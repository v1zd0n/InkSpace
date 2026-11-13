import { z } from 'zod';

import {
  drawingPlaceSchema,
  drawingStyleSchema,
  illustrationImageSchema,
  maxDrawingStrokes,
  strokeSchema,
} from '../../paint/drawings/drawingSchema';

/**
 * What the assistant sends when it draws (A18): the start of a drawing (its name, style, place
 * and size), each stroke as it is made (transient: it is not kept in the conversation), the whole
 * drawing at the end (kept, so it can be drawn again), and changes of drawings already there
 * ("move the rocket left").
 */
export const drawingStartSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(80),
  style: drawingStyleSchema,
  place: drawingPlaceSchema.optional(),
  /** A share of the painting's smaller side (of what is in view), 0.1–0.9. */
  size: z.number().min(0.05).max(0.95).optional(),
  /** The id of a drawing on the painting this one is a changed version of: it takes its place. */
  replaces: z.string().max(120).optional(),
});
export type DrawingStart = z.infer<typeof drawingStartSchema>;

export const strokePartSchema = z.object({
  drawingId: z.string().min(1).max(80),
  index: z.number().int().min(0).max(maxDrawingStrokes),
  stroke: strokeSchema,
});
export type StrokePart = z.infer<typeof strokePartSchema>;

export const drawingPartSchema = drawingStartSchema.extend({
  selection: z
    .object({
      id: z.string(),
      fingerprint: z.string(),
      region: z.tuple([z.number(), z.number(), z.number(), z.number()]),
    })
    .optional(),
  strokes: z.array(strokeSchema).max(maxDrawingStrokes),
  image: illustrationImageSchema.optional(),
  review: z
    .object({ issues: z.array(z.string().max(300)).max(8), needsApproval: z.literal(true) })
    .optional(),
});
export type DrawingPart = z.infer<typeof drawingPartSchema>;

export const generationProgressSchema = z.object({
  phase: z.enum(['planning', 'queued', 'painting', 'cutout', 'checking', 'correcting']),
  position: z.number().int().nonnegative().optional(),
  seconds: z.number().nonnegative().optional(),
});
export type GenerationProgress = z.infer<typeof generationProgressSchema>;

export const drawingChanges = [
  'left',
  'right',
  'up',
  'down',
  'bigger',
  'smaller',
  'rotate',
  'recolor',
  'restyle',
  'remove',
  'flatten',
] as const;
export type DrawingChangeKind = (typeof drawingChanges)[number];

export const drawingChangeSchema = z.object({
  /** The drawing's id or name; without it, the selected drawing or else the last one. */
  target: z.string().max(80).optional(),
  change: z.enum(drawingChanges),
  /** Pixels for a move, a factor for a size, degrees for a turn. */
  amount: z.number().min(-2000).max(2000).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  style: drawingStyleSchema.optional(),
});
export type DrawingChange = z.infer<typeof drawingChangeSchema>;

/** The data parts of the assistant's answers that are about drawings, by their names. */
export const drawingDataSchemas = {
  'generation-progress': generationProgressSchema,
  'drawing-start': drawingStartSchema,
  stroke: strokePartSchema,
  drawing: drawingPartSchema,
  'drawing-candidate': drawingPartSchema,
  'drawing-change': drawingChangeSchema,
};
