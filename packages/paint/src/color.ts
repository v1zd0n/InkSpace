import type { Random, Rgb } from './types.js';

const clamp255 = (value: number) => Math.max(0, Math.min(255, Math.round(value)));
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/** `#rrggbb` (or `#rgb`) as red, green and blue; black for anything else. */
export function hexToRgb(hex: string): Rgb {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(hex);
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  const parts = long
    ? [long[1], long[2], long[3]]
    : short
      ? [short[1]! + short[1]!, short[2]! + short[2]!, short[3]! + short[3]!]
      : ['00', '00', '00'];
  const [r, g, b] = parts.map((part) => parseInt(part ?? '00', 16));
  return { r: r ?? 0, g: g ?? 0, b: b ?? 0 };
}

/** Red, green and blue (rounded and kept within 0–255) as `#rrggbb`. */
export function rgbToHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((value) => clamp255(value).toString(16).padStart(2, '0')).join('')}`;
}

/** A colour with transparency, for the canvas: `rgba(r, g, b, a)` with `alpha` from 0 to 1. */
export function rgba(color: Rgb | string, alpha: number): string {
  const { r, g, b } = typeof color === 'string' ? hexToRgb(color) : color;
  return `rgba(${clamp255(r)}, ${clamp255(g)}, ${clamp255(b)}, ${Math.round(clamp01(alpha) * 1000) / 1000})`;
}

/**
 * A voice paints warmer and darker with more bass, cooler and brighter with more treble: the
 * chosen colour moved by the balance of the voice (levels 0–1).
 */
export function voiceTint(hex: string, { bass, treble }: { bass: number; treble: number }): Rgb {
  const { r, g, b } = hexToRgb(hex);
  const shift = clamp01(treble) - clamp01(bass);
  return {
    r: clamp255(r - shift * 35),
    g: clamp255(g + Math.abs(shift) * 12),
    b: clamp255(b + shift * 55),
  };
}

/** A random number generator that always gives the same numbers for the same seed. */
export function seededRandom(seed: number): Random {
  let state = seed >>> 0 || 1;
  return () => {
    // Mulberry32.
    state = (state + 0x6d2b79f5) >>> 0;
    let next = state;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

/** The colour families people name: what a colour is called in a description. */
export const colorFamilies = [
  'black',
  'white',
  'grey',
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
  'brown',
] as const;
export type ColorFamily = (typeof colorFamilies)[number];

/** The family a colour belongs to, from its hue, saturation and lightness. */
export function colorFamily(hex: string): ColorFamily {
  const { r, g, b } = hexToRgb(hex);
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const lightness = (max + min) / 2;
  const chroma = max - min;
  // Graphite and other very dark colours are what people call black.
  if (lightness < 0.18) return 'black';
  if (lightness > 0.93 && chroma < 0.12) return 'white';
  const saturation = chroma === 0 ? 0 : chroma / (1 - Math.abs(2 * lightness - 1));
  if (saturation < 0.15 || chroma < 0.08) return lightness > 0.85 ? 'white' : 'grey';
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  let hue =
    max === rf
      ? ((gf - bf) / chroma) % 6
      : max === gf
        ? (bf - rf) / chroma + 2
        : (rf - gf) / chroma + 4;
  hue = (hue * 60 + 360) % 360;
  // A dark orange is what people call brown.
  if (hue >= 10 && hue < 45 && lightness < 0.42) return 'brown';
  if (hue < 12 || hue >= 345) return lightness > 0.75 ? 'pink' : 'red';
  if (hue < 40) return 'orange';
  if (hue < 70) return 'yellow';
  if (hue < 170) return 'green';
  if (hue < 195) return 'teal';
  if (hue < 255) return 'blue';
  if (hue < 290) return 'purple';
  return 'pink';
}
