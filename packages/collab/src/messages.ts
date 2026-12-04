import type { PaintOp } from '@ssb/paint';
import { type PlacedShape, shapeKinds, type Stroke } from '@ssb/sketch';
import { z } from 'zod';

/**
 * What the people of a room send each other. Everything that comes from another browser is
 * checked with these schemas before it is drawn or shown: a room's members can send anything,
 * and a wrong or huge message must never break a painting.
 */

export const surfaces = ['paint', 'sketch'] as const;
/** The two things drawn together: the painting over the site, and the sketch that becomes it. */
export type Surface = (typeof surfaces)[number];

const coordinate = z.number().min(-100_000).max(100_000);
const pointSchema = z.object({ x: coordinate, y: coordinate });
const colour = z.string().max(64);
const composite = z.enum(['source-over', 'multiply', 'destination-out']).optional();

export const paintOpSchema: z.ZodType<PaintOp> = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('stroke'),
    points: z.array(pointSchema).max(4000),
    width: z.number().min(0).max(400),
    color: colour,
    cap: z.enum(['round', 'butt', 'square']),
    closed: z.boolean().optional(),
    dash: z.array(z.number().min(0).max(1000)).max(16).optional(),
    composite,
    glow: z.object({ color: colour, blur: z.number().min(0).max(200) }).optional(),
  }),
  z.object({
    kind: z.literal('fill'),
    points: z.array(pointSchema).max(4000),
    color: colour,
    composite,
  }),
  z.object({
    kind: z.literal('dot'),
    x: coordinate,
    y: coordinate,
    radius: z.number().min(0).max(400),
    color: colour,
    composite,
  }),
  z.object({
    kind: z.literal('text'),
    x: coordinate,
    y: coordinate,
    text: z.string().max(500),
    size: z.number().min(1).max(400),
    color: colour,
    font: z.string().max(200),
    composite,
  }),
]) as z.ZodType<PaintOp>;

const strokePointSchema = z.tuple([coordinate, coordinate, z.number(), z.number().min(0).max(1)]);

export const sketchStrokeSchema: z.ZodType<Stroke> = z.object({
  id: z.string().min(1).max(64),
  pointer: z.enum(['mouse', 'touch', 'pen']),
  points: z.array(strokePointSchema).max(5000),
});

export const placedShapeSchema: z.ZodType<PlacedShape> = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(shapeKinds),
  x: coordinate,
  y: coordinate,
  width: z.number().min(0).max(100_000),
  height: z.number().min(0).max(100_000),
});

const boxSchema = z.object({
  x: z.number().int().min(0).max(20_000),
  y: z.number().int().min(0).max(20_000),
  width: z.number().int().min(1).max(20_000),
  height: z.number().int().min(1).max(20_000),
});
export type PatchBox = z.infer<typeof boxSchema>;

/** One finished step of someone's drawing. */
export const changeSchema = z.discriminatedUnion('kind', [
  /** Strokes added to the sketch. */
  z.object({ kind: z.literal('sketch-add'), strokes: z.array(sketchStrokeSchema).min(1).max(200) }),
  /** Ready-made shapes of the sketch placed, moved or sized (the whole shape as it is now). */
  z.object({
    kind: z.literal('sketch-shapes'),
    shapes: z.array(placedShapeSchema).min(1).max(200),
  }),
  /** Strokes and shapes of the sketch taken away (by their ids). */
  z.object({ kind: z.literal('sketch-remove'), ids: z.array(z.string().max(64)).min(1).max(2000) }),
  /** What was painted, as drawing instructions (the same pixels everywhere). */
  z.object({
    kind: z.literal('paint-ops'),
    ops: z.array(paintOpSchema).min(1).max(5000),
    order: z.number().int().positive().optional(),
  }),
  /** A part of the painting as a picture of the rooms bucket (the bucket, a selection, undo). */
  z.object({
    kind: z.literal('paint-patch'),
    box: boxSchema,
    path: z.string().min(1).max(300),
    order: z.number().int().positive().optional(),
  }),
  /** The whole room painting emptied. */
  z.object({ kind: z.literal('paint-clear'), order: z.number().int().positive().optional() }),
]);
export type Change = z.infer<typeof changeSchema>;

const voiceSchema = z.object({ on: z.boolean(), muted: z.boolean() });

const descriptionSchema = z.object({
  type: z.enum(['offer', 'answer', 'pranswer', 'rollback']),
  sdp: z.string().max(30_000).optional(),
});

const candidateSchema = z.object({
  candidate: z.string().max(2000),
  sdpMid: z.string().max(64).nullable().optional(),
  sdpMLineIndex: z.number().int().min(0).max(64).nullable().optional(),
  usernameFragment: z.string().max(256).nullable().optional(),
});

/** What goes over a room's channel or a direct connection. Who sent it, the transport says. */
export const roomEventSchema = z.discriminatedUnion('t', [
  /** A finished step (also kept in the database, by its author's order). */
  z.object({
    t: z.literal('step'),
    surface: z.enum(surfaces),
    seq: z.number().int().min(0),
    change: changeSchema,
  }),
  /** What someone is doing right now: their cursor and the stroke they are drawing. */
  z.object({
    t: z.literal('live'),
    surface: z.enum(surfaces),
    cursor: pointSchema.nullable(),
    /** The painting: the drawing instructions since the last message. */
    ops: z.array(paintOpSchema).max(400).optional(),
    /** The sketch: the stroke being drawn so far (it is short). */
    stroke: sketchStrokeSchema.optional(),
    /** The stroke ended without becoming a step (cancelled). */
    done: z.boolean().optional(),
  }),
  /** How someone is: which surface and tool, and in the voice chat or not. */
  z.object({
    t: z.literal('status'),
    surface: z.enum(surfaces),
    tool: z.string().max(40).optional(),
    voice: voiceSchema,
  }),
  /** A new message of the chat (kept in the database too). */
  z.object({
    t: z.literal('chat'),
    id: z.number().int(),
    kind: z.enum(['text', 'caption']),
    body: z.string().min(1).max(1000),
    createdAt: z.string().max(40),
  }),
  /** What someone is saying now, written down while they speak. */
  z.object({ t: z.literal('caption'), text: z.string().max(500), final: z.boolean() }),
  /** Setting up a direct connection with one person (WebRTC signalling). */
  z.object({
    t: z.literal('rtc'),
    to: z.string().max(80),
    description: descriptionSchema.optional(),
    candidate: candidateSchema.nullable().optional(),
  }),
  /** The owner closed the room, sent someone out of it, or changed the page under the drawing. */
  z.object({
    t: z.literal('room'),
    kind: z.enum(['closed', 'removed', 'page']),
    person: z.string().max(80).optional(),
  }),
]);
export type RoomEvent = z.infer<typeof roomEventSchema>;

/** The most a broadcast may carry (Supabase takes 256 KB; some room is left for the envelope). */
export const maxEventBytes = 200_000;

/** Whether an event is small enough to send as it is (else its picture goes to the storage). */
export function fitsInEvent(event: RoomEvent): boolean {
  return new TextEncoder().encode(JSON.stringify(event)).byteLength <= maxEventBytes;
}

/** An event from another browser, checked; null when it is not one. */
export function readEvent(value: unknown): RoomEvent | null {
  const parsed = roomEventSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
