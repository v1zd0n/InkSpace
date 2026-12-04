import { hexToRgb, rgbToHex } from '@ssb/paint';

/** A colour mixed `amount` (0–1) of the way to white (step 1) or black (step -1). */
export function shadeHex(hex: string, step: 1 | -1, amount = 0.35): string {
  const { r, g, b } = hexToRgb(hex);
  const target = step > 0 ? 255 : 0;
  const mix = (value: number) => Math.round(value + (target - value) * amount);
  return rgbToHex({ r: mix(r), g: mix(g), b: mix(b) });
}
