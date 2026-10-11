import { z } from 'zod';

/**
 * Styles are written desktop first and inherit downwards: base → tablet → mobile.
 * A value set for `mobile` only applies to phones; a value set for `base` applies everywhere
 * unless a smaller breakpoint overrides it.
 */
export const breakpoints = ['base', 'tablet', 'mobile'] as const;
export type Breakpoint = (typeof breakpoints)[number];
export const breakpointSchema = z.enum(breakpoints);

/** Width of the editor preview for each breakpoint, in CSS pixels. */
export const previewWidths: Readonly<Record<Breakpoint, number>> = {
  base: 1280,
  tablet: 768,
  mobile: 390,
};

/** Media query of each smaller breakpoint. The editor and the published site use the same ones. */
export const mediaQueries: Readonly<Record<Exclude<Breakpoint, 'base'>, string>> = {
  tablet: '(max-width: 1024px)',
  mobile: '(max-width: 600px)',
};
