/** Paint a continuous circular brush without changing pixels outside its path. */
export function alphaBrush(
  pixels: Uint8ClampedArray,
  original: Uint8ClampedArray,
  width: number,
  height: number,
  from: [number, number],
  to: [number, number],
  radius: number,
  restore: boolean,
): void {
  const dx = to[0] - from[0],
    dy = to[1] - from[1],
    length = dx * dx + dy * dy;
  for (
    let y = Math.max(0, Math.floor(Math.min(from[1], to[1]) - radius));
    y < Math.min(height, Math.ceil(Math.max(from[1], to[1]) + radius));
    y++
  ) {
    for (
      let x = Math.max(0, Math.floor(Math.min(from[0], to[0]) - radius));
      x < Math.min(width, Math.ceil(Math.max(from[0], to[0]) + radius));
      x++
    ) {
      const t = length
        ? Math.max(0, Math.min(1, ((x - from[0]) * dx + (y - from[1]) * dy) / length))
        : 0;
      if (Math.hypot(x - from[0] - t * dx, y - from[1] - t * dy) > radius) continue;
      const at = (y * width + x) * 4;
      if (restore) pixels.set(original.subarray(at, at + 4), at);
      else pixels[at + 3] = 0;
    }
  }
}
