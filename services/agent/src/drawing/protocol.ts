import { drawingPlaces, drawingStyleKinds } from '@ssb/paint/drawing-vocabulary';
import { pageSchema } from '@ssb/schema';
import { z } from 'zod';

import { siteArtRequestSchema } from '../site/paintSlot.js';

const hex = z.string().regex(/^#[\da-fA-F]{6}$/);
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
export type IllustrationImage = z.infer<typeof illustrationImageSchema>;
export const generationProgressSchema = z.object({
  phase: z.enum(['planning', 'queued', 'painting', 'cutout', 'checking', 'correcting']),
  position: z.number().int().nonnegative().optional(),
  seconds: z.number().nonnegative().optional(),
});
export type GenerationProgress = z.infer<typeof generationProgressSchema>;
export const styleSchema = z.object({
  kind: z.enum(drawingStyleKinds),
  description: z.string().max(200).optional(),
});
export const strokeSchema = z.object({
  points: z.string().min(3).max(960),
  brush: z.string().max(20),
  color: hex,
  width: z.number().min(0.1).max(20),
  fill: hex.optional(),
  closed: z.boolean().optional(),
});
export type Stroke = z.infer<typeof strokeSchema>;

const canvasDrawingSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().max(80),
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().positive(),
  height: z.number().positive(),
  rotation: z.number().finite().optional(),
  style: styleSchema.optional(),
  strokes: z.array(strokeSchema).max(120).optional(),
  image: illustrationImageSchema.optional(),
});
export const drawingRequestSchema = z.object({
  editRegion: z
    .tuple([
      z.number().min(0).max(99),
      z.number().min(0).max(99),
      z.number().positive().max(100),
      z.number().positive().max(100),
    ])
    .refine(([x, y, width, height]) => x + width <= 100 && y + height <= 100)
    .optional(),
  page: pageSchema.optional(),
  pageVersion: z.number().int().nonnegative().optional(),
  selectedBlockId: z.string().max(100).nullable().optional(),
  rendering: z.enum(['image', 'vector']).optional(),
  language: z.enum(['bg', 'en']).default('bg'),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant', 'system']),
        parts: z
          .array(
            z
              .object({
                type: z.string(),
                text: z.string().max(12_000).optional(),
              })
              .passthrough(),
          )
          .max(20),
      }),
    )
    .min(1)
    .max(200),
  canvas: z
    .object({
      width: z.number().positive().max(20_000),
      height: z.number().positive().max(20_000),
      selected: z.string().max(80).nullable(),
      drawings: z.array(canvasDrawingSchema).max(100),
      image: z
        .string()
        .max(600_000)
        .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/)
        .optional(),
    })
    .optional(),
  /** The conversation is making a whole site (after the snail asked its questions). */
  site: z.boolean().optional(),
  /** Paint one picture of a site the snail made (no conversation). */
  siteArt: siteArtRequestSchema.optional(),
});
export type DrawingRequest = z.infer<typeof drawingRequestSchema>;

// Only geometry is accepted. No SVG markup, scripts, URLs or model-written executable code.
export const pathSchema = z.object({
  d: z.string().min(1).max(3000),
  color: hex,
  width: z.number().min(0.3).max(8),
  fill: hex.optional(),
});
export const changeSchema = z.object({
  target: z.string().max(80).optional(),
  change: z.enum([
    'left',
    'right',
    'up',
    'down',
    'bigger',
    'smaller',
    'rotate',
    'recolor',
    'remove',
  ]),
  amount: z.number().min(-2000).max(2000).optional(),
  color: hex.optional(),
});
export const artPlanSchema = z.object({
  text: z.string().min(1).max(1500),
  artwork: z
    .object({
      name: z.string().min(1).max(80),
      style: styleSchema,
      place: z.enum(drawingPlaces).optional(),
      size: z.number().min(0.05).max(0.95).optional(),
      // For an edit, these indexed strokes are removed and the new paths appended. Every other
      // original stroke is copied exactly, avoiding accidental regeneration of the whole picture.
      target: z.string().max(80).optional(),
      removeStrokes: z.array(z.number().int().min(0).max(119)).max(120).optional(),
      paths: z.array(pathSchema).max(100),
    })
    .optional(),
  changes: z.array(changeSchema).max(8).optional(),
});
export type ArtPlan = z.infer<typeof artPlanSchema>;
export interface DrawingPart {
  id: string;
  name: string;
  style: z.infer<typeof styleSchema>;
  place?: (typeof drawingPlaces)[number];
  size?: number;
  replaces?: string;
  strokes: Stroke[];
  image?: IllustrationImage;
  review?: { issues: string[]; needsApproval: true };
}
