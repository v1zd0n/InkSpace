import { z } from 'zod';

import { type DesignTokens, fontIdSchema, hexColorSchema, tokensSchema } from './tokens.js';

const px = z.number().int().min(0).max(64);

/**
 * Changes to the design tokens: any of the colours, fonts, spacing unit and radii. Values that
 * are not in the patch stay as they are. Tokens always have every value, so a patch never
 * removes one.
 */
export const tokensPatchSchema = z.strictObject({
  colors: z
    .strictObject({
      primary: hexColorSchema,
      secondary: hexColorSchema,
      background: hexColorSchema,
      text: hexColorSchema,
      accent: hexColorSchema,
    })
    .partial()
    .optional(),
  fonts: z.strictObject({ heading: fontIdSchema, body: fontIdSchema }).partial().optional(),
  spacing: z
    .strictObject({ unit: z.number().min(0.125).max(1) })
    .partial()
    .optional(),
  radii: z.strictObject({ sm: px, md: px, lg: px }).partial().optional(),
});
export type TokensPatch = z.infer<typeof tokensPatchSchema>;

/**
 * Operations on the whole site rather than one page. The theme editor changes the design tokens
 * with them; like page operations, each returns the operation that undoes it.
 */
export const siteOperationSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('updateTokens'), patch: tokensPatchSchema }),
]);
export type SiteOperation = z.infer<typeof siteOperationSchema>;

export interface SiteApplyResult {
  tokens: DesignTokens;
  /** The operation that undoes this one. */
  inverse: SiteOperation;
}

type Group = Exclude<keyof TokensPatch, never>;
const groups: readonly Group[] = ['colors', 'fonts', 'spacing', 'radii'];

/**
 * Applies a site operation to the design tokens and returns the new tokens with the operation
 * that undoes it. The given tokens are never changed. Throws a ZodError when the operation or
 * the resulting tokens are not valid.
 */
export function applySiteOp(tokens: DesignTokens, op: SiteOperation): SiteApplyResult {
  const { patch } = siteOperationSchema.parse(op);
  const next: Record<string, Record<string, unknown>> = {};
  const undo: Record<string, Record<string, unknown>> = {};
  for (const group of groups) {
    const changes = patch[group] as Record<string, unknown> | undefined;
    const current = tokens[group] as Record<string, unknown>;
    next[group] = { ...current };
    if (!changes) continue;
    undo[group] = {};
    for (const [key, value] of Object.entries(changes)) {
      if (value === undefined) continue;
      undo[group][key] = current[key];
      next[group][key] = value;
    }
  }
  return {
    tokens: tokensSchema.parse(next),
    inverse: { type: 'updateTokens', patch: undo as TokensPatch },
  };
}

/** Applies site operations in order; `inverses` are in the order that undoes the whole batch. */
export function applySiteOps(
  tokens: DesignTokens,
  ops: readonly SiteOperation[],
): { tokens: DesignTokens; inverses: SiteOperation[] } {
  let current = tokens;
  const inverses: SiteOperation[] = [];
  for (const op of ops) {
    const result = applySiteOp(current, op);
    current = result.tokens;
    inverses.unshift(result.inverse);
  }
  return { tokens: current, inverses };
}
