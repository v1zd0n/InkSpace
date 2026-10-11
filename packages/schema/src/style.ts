import { z } from 'zod';

import { hexColorSchema, tokenRefSchema } from './tokens.js';

const colorValue = z.union([tokenRefSchema('color'), hexColorSchema]);
const spaceValue = tokenRefSchema('space');

export const fontSizes = ['sm', 'md', 'lg', 'xl', '2xl', '3xl'] as const;
export const maxWidths = ['narrow', 'medium', 'wide', 'full'] as const;

/**
 * Style of a block at one breakpoint. Only these properties and values exist, so a style can
 * never inject CSS: colours are tokens or #rrggbb, sizes come from fixed scales and tokens.
 */
export const styleDeclSchema = z.strictObject({
  color: colorValue.optional(),
  backgroundColor: colorValue.optional(),
  fontFamily: z.enum(['token:heading', 'token:body']).optional(),
  fontSize: z.enum(fontSizes).optional(),
  fontWeight: z.enum(['normal', 'bold']).optional(),
  textAlign: z.enum(['left', 'center', 'right']).optional(),
  padding: spaceValue.optional(),
  paddingBlock: spaceValue.optional(),
  paddingInline: spaceValue.optional(),
  gap: spaceValue.optional(),
  borderRadius: tokenRefSchema('radius').optional(),
  maxWidth: z.enum(maxWidths).optional(),
  /** Width in columns of a 12-column grid (used by the column block). */
  span: z.number().int().min(1).max(12).optional(),
  /** Hide the block at this breakpoint (and smaller ones, unless they show it again). */
  hidden: z.boolean().optional(),
});
export type StyleDecl = z.infer<typeof styleDeclSchema>;
export type StyleProperty = keyof StyleDecl;

export const styleSchema = z.strictObject({
  base: styleDeclSchema.optional(),
  tablet: styleDeclSchema.optional(),
  mobile: styleDeclSchema.optional(),
});
export type Style = z.infer<typeof styleSchema>;

/** Changes for one breakpoint; `null` removes a value so the inherited one applies again. */
export type StylePatch = { [K in StyleProperty]?: NonNullable<StyleDecl[K]> | null };

// Same properties as styleDeclSchema, each also accepting null. Built from it so they never drift.
const patchShape = Object.fromEntries(
  Object.entries(styleDeclSchema.shape).map(([key, value]) => [
    key,
    value.unwrap().nullable().optional(),
  ]),
);
export const stylePatchSchema = z.strictObject(patchShape) as unknown as z.ZodType<StylePatch>;
