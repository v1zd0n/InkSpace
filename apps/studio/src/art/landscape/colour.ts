/** Mixing colours the way the eye sees them (OKLab), for the painted landscapes. */

export type Hex = string;
type Lab = readonly [number, number, number];

const toLinear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const toGamma = (value: number) =>
  value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;

/** A "#rrggbb" colour in OKLab: its lightness and its two hue axes. */
export function labOf(hex: Hex): Lab {
  const [r, g, b] = [1, 3, 5].map((at) => toLinear(parseInt(hex.slice(at, at + 2), 16) / 255)) as [
    number,
    number,
    number,
  ];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** An OKLab colour as "#rrggbb" (cut to what a screen shows). */
export function hexOf([L, a, b]: Lab): Hex {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return `#${[
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
    .map((value) =>
      Math.round(Math.min(1, Math.max(0, toGamma(Math.max(0, value)))) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** Between two colours: 0 is the first, 1 the second. */
export function mix(from: Hex, to: Hex, amount: number): Hex {
  const [a, b] = [labOf(from), labOf(to)];
  return hexOf([0, 1, 2].map((at) => a[at]! + (b[at]! - a[at]!) * amount) as unknown as Lab);
}

/** The same hue with another lightness (0 black – 1 white). */
export function withLight(hex: Hex, lightness: number): Hex {
  const [, a, b] = labOf(hex);
  return hexOf([lightness, a, b]);
}

export const lightOf = (hex: Hex): number => labOf(hex)[0];
