import type { Box } from '@ssb/paint';

/**
 * The smallest box around the pixels that differ between two pictures of the painting (null:
 * none). Pictures of different sizes differ everywhere: the larger one's whole box.
 */
export function changedBox(before: ImageData, after: ImageData): Box | null {
  if (before.width !== after.width || before.height !== after.height) {
    return {
      x: 0,
      y: 0,
      width: Math.max(before.width, after.width),
      height: Math.max(before.height, after.height),
    };
  }
  const { width, height } = after;
  const a = new Uint32Array(before.data.buffer, before.data.byteOffset, width * height);
  const b = new Uint32Array(after.data.buffer, after.data.byteOffset, width * height);
  let top = -1;
  let bottom = -1;
  let left = width;
  let right = -1;
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    let first = -1;
    let last = -1;
    for (let x = 0; x < width; x += 1) {
      if (a[row + x] !== b[row + x]) {
        if (first === -1) first = x;
        last = x;
      }
    }
    if (first === -1) continue;
    if (top === -1) top = y;
    bottom = y;
    left = Math.min(left, first);
    right = Math.max(right, last);
  }
  if (top === -1) return null;
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** The box around two boxes (either may be missing). */
export function unionBox(a: Box | null, b: Box | null): Box | null {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

/** A box made whole pixels, grown by `margin` and kept inside the painting (null: nothing left). */
export function pixelBox(box: Box, margin: number, width: number, height: number): Box | null {
  const x = Math.max(0, Math.floor(box.x - margin));
  const y = Math.max(0, Math.floor(box.y - margin));
  const right = Math.min(width, Math.ceil(box.x + box.width + margin));
  const bottom = Math.min(height, Math.ceil(box.y + box.height + margin));
  if (right <= x || bottom <= y) return null;
  return { x, y, width: right - x, height: bottom - y };
}
