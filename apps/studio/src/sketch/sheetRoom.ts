import type { Sketch } from '@ssb/sketch';

/** Room under the end of the page and under the lowest drawing, to draw what comes after. */
export const roomBelow = 480;
/** How much one press of "Още място отдолу" adds. */
export const moreRoom = 600;

/** The lowest point of the drawing (strokes and ready-made shapes), 0 for an empty sketch. */
export function lowestDrawn(sketch: Pick<Sketch, 'strokes' | 'shapes'>): number {
  let lowest = 0;
  for (const stroke of sketch.strokes) {
    for (const point of stroke.points) lowest = Math.max(lowest, point[1]);
  }
  for (const shape of sketch.shapes) lowest = Math.max(lowest, shape.y + shape.height);
  return lowest;
}

/**
 * How tall the sheet is: over the whole page, and always with room under the page and under the
 * lowest drawing – so the sheet grows by itself as people draw further down – plus the room
 * they asked for.
 */
export function sheetHeight(sketch: Sketch, pageHeight: number, extra = 0): number {
  return (
    Math.max(
      sketch.height,
      Math.ceil(pageHeight + roomBelow),
      Math.ceil(lowestDrawn(sketch) + roomBelow),
    ) + Math.max(0, extra)
  );
}
