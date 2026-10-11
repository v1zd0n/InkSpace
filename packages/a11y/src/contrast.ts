import { hslToRgb, parseHex, type Rgb, rgbToHsl, toHex } from './colour.js';

/** WCAG 2.2 AA: 4.5:1 for normal text, 3:1 for large text (24 px, or 18.66 px bold) and UI parts. */
export const contrastTargets = { normalText: 4.5, largeText: 3 } as const;

function toRgb(colour: string | Rgb): Rgb {
  if (typeof colour !== 'string') return colour;
  const rgb = parseHex(colour);
  if (!rgb) throw new Error(`"${colour}" is not a colour like #1d4ed8`);
  return rgb;
}

/** Relative luminance as WCAG defines it: 0 for black, 1 for white. */
export function relativeLuminance(colour: string | Rgb): number {
  const { r, g, b } = toRgb(colour);
  const linear = (channel: number) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** The contrast ratio of two colours, from 1 (same) to 21 (black on white); order does not matter. */
export function contrastRatio(first: string | Rgb, second: string | Rgb): number {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export interface ContrastCheck {
  readonly ratio: number;
  /** Readable as normal text (AA, 4.5:1). */
  readonly normalText: boolean;
  /** Readable as large text and enough for UI parts (AA, 3:1). */
  readonly largeText: boolean;
}

export function checkContrast(foreground: string | Rgb, background: string | Rgb): ContrastCheck {
  const ratio = contrastRatio(foreground, background);
  return {
    ratio,
    normalText: ratio >= contrastTargets.normalText,
    largeText: ratio >= contrastTargets.largeText,
  };
}

/**
 * The closest colour to `foreground` with at least `target` contrast on `background`: lightness
 * changes one percent at a time, darker or lighter, whichever needs fewer steps. Hue and
 * saturation stay, so a red stays a red. Null when no lightness reaches the target.
 */
export function fixContrast(
  foreground: string | Rgb,
  background: string | Rgb,
  target: number = contrastTargets.normalText,
): string | null {
  const start = toRgb(foreground);
  const ground = toRgb(background);
  if (contrastRatio(start, ground) >= target) return toHex(start);

  const { h, s, l } = rgbToHsl(start);
  for (let step = 1; step <= 100; step += 1) {
    const candidates = [l - step, l + step].filter((value) => value >= 0 && value <= 100);
    if (candidates.length === 0) break;
    for (const lightness of candidates) {
      const rgb = hslToRgb({ h, s, l: lightness });
      if (contrastRatio(rgb, ground) >= target) return toHex(rgb);
    }
  }
  // Rounding can leave the last step just short; black or white are the last resort.
  for (const edge of [
    { r: 0, g: 0, b: 0 },
    { r: 255, g: 255, b: 255 },
  ]) {
    if (contrastRatio(edge, ground) >= target) return toHex(edge);
  }
  return null;
}
