import type { Box, Point } from './types.js';

/** The eight handles of a lifted piece: corners and the middles of the sides. */
export const handleNames = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
export type HandleName = (typeof handleNames)[number];
export type DragMode = HandleName | 'move';

/** Where each handle of a box is. */
export function handlesOf({ x, y, width, height }: Box): Record<HandleName, Point> {
  return {
    nw: { x, y },
    n: { x: x + width / 2, y },
    ne: { x: x + width, y },
    e: { x: x + width, y: y + height / 2 },
    se: { x: x + width, y: y + height },
    s: { x: x + width / 2, y: y + height },
    sw: { x, y: y + height },
    w: { x, y: y + height / 2 },
  };
}

/**
 * What a press at `point` grabs on a lifted piece: a handle (within `reach` pixels), the piece
 * itself to move it, or nothing.
 */
export function grabAt(box: Box, point: Point, reach: number): DragMode | null {
  const handles = handlesOf(box);
  for (const name of handleNames) {
    const handle = handles[name];
    if (Math.abs(point.x - handle.x) <= reach && Math.abs(point.y - handle.y) <= reach) return name;
  }
  const inside =
    point.x >= box.x &&
    point.x <= box.x + box.width &&
    point.y >= box.y &&
    point.y <= box.y + box.height;
  return inside ? 'move' : null;
}

/** The box after dragging `mode` by (dx, dy) from `start`; never smaller than `min` a side. */
export function dragBox(start: Box, mode: DragMode, dx: number, dy: number, min = 8): Box {
  let { x, y, width, height } = start;
  if (mode === 'move') return { x: x + dx, y: y + dy, width, height };
  if (mode.includes('e')) width = Math.max(min, start.width + dx);
  if (mode.includes('s')) height = Math.max(min, start.height + dy);
  if (mode.includes('w')) {
    width = Math.max(min, start.width - dx);
    x = start.x + (start.width - width);
  }
  if (mode.includes('n')) {
    height = Math.max(min, start.height - dy);
    y = start.y + (start.height - height);
  }
  return { x, y, width, height };
}

/** The part of a box that lies on a painting of `width` × `height`, in whole pixels. */
export function clampBox(box: Box, width: number, height: number): Box {
  const x = Math.max(0, Math.floor(box.x));
  const y = Math.max(0, Math.floor(box.y));
  const right = Math.min(width, Math.ceil(box.x + box.width));
  const bottom = Math.min(height, Math.ceil(box.y + box.height));
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}

/** A pasted picture made to fit within `share` of the painting, in its middle. */
export function placePasted(
  picture: { width: number; height: number },
  painting: { width: number; height: number },
  share = 0.8,
): Box {
  const scale = Math.min(
    1,
    (painting.width * share) / picture.width,
    (painting.height * share) / picture.height,
  );
  const width = picture.width * scale;
  const height = picture.height * scale;
  return { x: (painting.width - width) / 2, y: (painting.height - height) / 2, width, height };
}
