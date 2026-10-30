import { z } from 'zod';

/**
 * What the assistant draws with, as the studio reads it (`apps/studio/src/editor/assistant/
 * drawingParts.ts`): a drawing on a 0–100 grid of its box, its strokes as text points, one of
 * the paint mode's seven brushes, colours as `#rrggbb`.
 */

export const brushes = [
  'brush',
  'pen',
  'pencil',
  'marker',
  'calligraphy',
  'spray',
  'neon',
] as const;
export const styleKinds = ['sketch', 'outline', 'illustration', 'custom'] as const;
export const places = [
  'center',
  'top',
  'bottom',
  'left',
  'right',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
] as const;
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

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const styleSchema = z.object({
  kind: z.enum(styleKinds),
  description: z
    .string()
    .max(200)
    .optional()
    .describe('For custom: the style in the words of the request.'),
});

export const strokeSchema = z.object({
  points: z
    .string()
    .max(960)
    .describe('2–60 points "x,y x,y …" on the 0–100 grid of the drawing (x right, y down).'),
  brush: z.enum(brushes),
  color: hex,
  width: z.number().min(0.3).max(8).describe('In grid units: details 0.8–1.5, lines 1.5–3.'),
  fill: hex.optional().describe('Paints the inside of a closed stroke first.'),
  closed: z.boolean().optional(),
});
export type StrokeData = z.infer<typeof strokeSchema>;

/** What starts a drawing: everything but its strokes. */
export const drawingHeadSchema = z.object({
  name: z.string().min(1).max(80).describe('What it is, in the language of the request.'),
  style: styleSchema,
  place: z.enum(places).optional(),
  size: z
    .number()
    .min(0.1)
    .max(0.8)
    .optional()
    .describe('A share of the visible painting, 0.35 when nothing is asked.'),
  replaces: z
    .string()
    .max(120)
    .optional()
    .describe('The id of a drawing this one is a changed version of; it takes its place.'),
});
export type DrawingHead = z.infer<typeof drawingHeadSchema>;

export const drawPictureInput = drawingHeadSchema.extend({
  strokes: z.array(strokeSchema).min(1).max(120),
});
export type DrawPictureInput = z.infer<typeof drawPictureInput>;

export const changeDrawingInput = z.object({
  target: z
    .string()
    .max(80)
    .optional()
    .describe('The id or name of the drawing; none: the selected one, else the newest.'),
  change: z.enum(drawingChanges),
  amount: z
    .number()
    .min(-2000)
    .max(2000)
    .optional()
    .describe('Pixels for a move (80, a lot 240), a factor for a size (1.3), degrees for a turn.'),
  color: hex.optional(),
  style: styleSchema.optional(),
});
export type ChangeDrawingInput = z.infer<typeof changeDrawingInput>;

export const changePageInput = z.object({
  request: z.string().min(1).max(2000).describe('What to change on the page, as asked.'),
});

/** A tool as the Messages API takes it, its input as JSON Schema. */
export interface DrawingToolSpec {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
  /** The input streams as it is made, so strokes reach the studio while it is drawn. */
  eager_input_streaming?: boolean;
}

const jsonSchema = (schema: z.ZodType) => {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  // The Messages API takes the schema without its dialect.
  delete json.$schema;
  return json;
};

export const drawingTools: DrawingToolSpec[] = [
  {
    name: 'draw_picture',
    description:
      'Draws a picture on the painting over the page, stroke by stroke, in front of the person, or draws a drawing already there again, changed ("replaces").',
    input_schema: jsonSchema(drawPictureInput),
    eager_input_streaming: true,
  },
  {
    name: 'change_drawing',
    description:
      'Moves, sizes, turns, recolours, restyles, removes or puts into the painting a drawing that is already there.',
    input_schema: jsonSchema(changeDrawingInput),
  },
  {
    name: 'change_page',
    description:
      'For anything about the page itself – its blocks, texts, pictures or layout – instead of a drawing.',
    input_schema: jsonSchema(changePageInput),
  },
];
