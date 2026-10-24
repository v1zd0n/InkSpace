import type { Point } from './types.js';

/** The arrow keys move the drawing cursor this far; with Shift, a big step; with Alt, one pixel. */
export const cursorStep = 10;
export const bigCursorStep = 50;

/**
 * Where the keyboard's drawing cursor goes for a key press, kept on the painting; null for keys
 * that do not move it.
 */
export function moveCursor(
  cursor: Point,
  key: string,
  { shiftKey, altKey }: { shiftKey: boolean; altKey: boolean },
  size: { width: number; height: number },
): Point | null {
  const step = altKey ? 1 : shiftKey ? bigCursorStep : cursorStep;
  const directions: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  };
  const direction = directions[key];
  if (!direction) return null;
  return {
    x: Math.min(size.width, Math.max(0, cursor.x + direction[0])),
    y: Math.min(size.height, Math.max(0, cursor.y + direction[1])),
  };
}

/** The part of the painting a point is in, as a row and a column of a 3 × 3 grid. */
export function regionOf(
  point: Point,
  size: { width: number; height: number },
): { row: 'top' | 'middle' | 'bottom'; column: 'left' | 'centre' | 'right' } {
  const third = (value: number, total: number) => Math.min(2, Math.floor((value / total) * 3));
  const rows = ['top', 'middle', 'bottom'] as const;
  const columns = ['left', 'centre', 'right'] as const;
  return {
    row: rows[third(point.y, size.height)]!,
    column: columns[third(point.x, size.width)]!,
  };
}
