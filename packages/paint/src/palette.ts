import { rgbToHex } from './color.js';
import type { Pixels } from './types.js';

/**
 * The main colours of a painting, most used first, as `#rrggbb`: pixels that are mostly
 * transparent are skipped, the rest grouped by colour (16 steps a channel) and each group's
 * average taken. Groups closer than `minDistance` to a bigger one are merged into it. `step`
 * samples every n-th pixel, so a big painting stays quick.
 */
export function dominantColors(
  { data, width, height }: Pixels,
  count = 5,
  { step = 4, minDistance = 48 }: { step?: number; minDistance?: number } = {},
): string[] {
  const groups = new Map<number, { r: number; g: number; b: number; n: number }>();
  for (let index = 0; index < width * height; index += step) {
    const offset = index * 4;
    if (data[offset + 3]! < 128) continue;
    const r = data[offset]!;
    const g = data[offset + 1]!;
    const b = data[offset + 2]!;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const group = groups.get(key) ?? { r: 0, g: 0, b: 0, n: 0 };
    group.r += r;
    group.g += g;
    group.b += b;
    group.n += 1;
    groups.set(key, group);
  }
  const ranked = [...groups.values()]
    .map((group) => ({
      r: group.r / group.n,
      g: group.g / group.n,
      b: group.b / group.n,
      n: group.n,
    }))
    .sort((a, b) => b.n - a.n);
  const kept: typeof ranked = [];
  for (const colour of ranked) {
    const near = kept.find(
      (other) =>
        Math.hypot(other.r - colour.r, other.g - colour.g, other.b - colour.b) < minDistance,
    );
    if (near) near.n += colour.n;
    else kept.push({ ...colour });
    if (kept.length === count && !near) break;
  }
  return kept
    .sort((a, b) => b.n - a.n)
    .slice(0, count)
    .map((colour) => rgbToHex(colour));
}
