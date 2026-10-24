import type { Pixels, Rgb } from './types.js';

/** How far a pixel may be from the colour clicked and still be filled (per channel, 0–255). */
export const fillTolerance = 32;

/**
 * Fills the area of one colour around (x, y) with `color`, like a paint bucket: every pixel
 * joined to it left, right, up or down whose colour (with its transparency) is within
 * `tolerance` of the one clicked. Changes `pixels` in place and returns how many it filled
 * (0 when the point is outside, or already that colour).
 */
export function floodFill(
  pixels: Pixels,
  x: number,
  y: number,
  color: Rgb,
  tolerance = fillTolerance,
  alpha = 255,
): number {
  const { data, width, height } = pixels;
  const sx = Math.floor(x);
  const sy = Math.floor(y);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return 0;
  const start = (sy * width + sx) * 4;
  const target = [data[start]!, data[start + 1]!, data[start + 2]!, data[start + 3]!];
  const fill = [color.r, color.g, color.b, alpha];
  if (target.every((value, index) => Math.abs(value - fill[index]!) <= 1)) return 0;

  const matches = (offset: number) =>
    Math.abs(data[offset]! - target[0]!) <= tolerance &&
    Math.abs(data[offset + 1]! - target[1]!) <= tolerance &&
    Math.abs(data[offset + 2]! - target[2]!) <= tolerance &&
    Math.abs(data[offset + 3]! - target[3]!) <= tolerance;

  const done = new Uint8Array(width * height);
  const stack: number[] = [sx, sy];
  let filled = 0;
  while (stack.length > 0) {
    const py = stack.pop()!;
    let px = stack.pop()!;
    // Go left to the start of this run, then fill rightwards, looking above and below.
    while (px > 0 && !done[py * width + px - 1] && matches((py * width + px - 1) * 4)) px -= 1;
    let above = false;
    let below = false;
    for (; px < width; px += 1) {
      const index = py * width + px;
      if (done[index] || !matches(index * 4)) break;
      done[index] = 1;
      const offset = index * 4;
      data[offset] = fill[0]!;
      data[offset + 1] = fill[1]!;
      data[offset + 2] = fill[2]!;
      data[offset + 3] = fill[3]!;
      filled += 1;
      if (py > 0) {
        const up = index - width;
        const open = !done[up] && matches(up * 4);
        if (open && !above) stack.push(px, py - 1);
        above = open;
      }
      if (py < height - 1) {
        const down = index + width;
        const open = !done[down] && matches(down * 4);
        if (open && !below) stack.push(px, py + 1);
        below = open;
      }
    }
  }
  spreadUnder(pixels, done, fill);
  return filled;
}

/**
 * The soft edge of a line is half transparent, so the fill stops one pixel short of it and a
 * light seam shows. The pixels just outside the filled area get the fill colour under them.
 */
function spreadUnder(pixels: Pixels, done: Uint8Array, fill: number[]): void {
  const { data, width, height } = pixels;
  const edge = new Uint8Array(width * height);
  for (let index = 0; index < done.length; index += 1) {
    if (!done[index]) continue;
    const px = index % width;
    const neighbours = [
      px > 0 ? index - 1 : -1,
      px < width - 1 ? index + 1 : -1,
      index >= width ? index - width : -1,
      index < width * (height - 1) ? index + width : -1,
    ];
    for (const next of neighbours) if (next >= 0 && !done[next]) edge[next] = 1;
  }
  const fillAlpha = fill[3]! / 255;
  for (let index = 0; index < edge.length; index += 1) {
    if (!edge[index]) continue;
    const offset = index * 4;
    const alpha = data[offset + 3]! / 255;
    const out = alpha + fillAlpha * (1 - alpha);
    if (out <= 0) continue;
    for (let channel = 0; channel < 3; channel += 1) {
      data[offset + channel] = Math.round(
        (data[offset + channel]! * alpha + fill[channel]! * fillAlpha * (1 - alpha)) / out,
      );
    }
    data[offset + 3] = Math.round(out * 255);
  }
}

/** The colour of one pixel, as red, green, blue and alpha (0–255); undefined outside. */
export function pixelAt(
  pixels: Pixels,
  x: number,
  y: number,
): { r: number; g: number; b: number; a: number } | undefined {
  const px = Math.floor(x);
  const py = Math.floor(y);
  if (px < 0 || py < 0 || px >= pixels.width || py >= pixels.height) return undefined;
  const offset = (py * pixels.width + px) * 4;
  const { data } = pixels;
  return { r: data[offset]!, g: data[offset + 1]!, b: data[offset + 2]!, a: data[offset + 3]! };
}
