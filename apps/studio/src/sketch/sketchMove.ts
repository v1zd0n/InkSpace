import { type Point, type Sketch, type Stroke, strokeHit } from '@ssb/sketch';

/**
 * The line of the sketch at a point – the last drawn of those within `radius` of it, the one on
 * top – for the move tool to take hold of; null where there is none.
 */
export function strokeAt(sketch: Sketch, point: Point, radius: number): Stroke | null {
  for (let index = sketch.strokes.length - 1; index >= 0; index -= 1) {
    const stroke = sketch.strokes[index]!;
    if (strokeHit(stroke, point, radius)) return stroke;
  }
  return null;
}

/**
 * The sketch with a line moved by `dx`, `dy` from where it was (`from`, the line as it was taken
 * hold of, so a drag never drifts); every point keeps its time and pressure.
 */
export function moveStroke(sketch: Sketch, from: Stroke, dx: number, dy: number): Sketch {
  const moved: Stroke = {
    ...from,
    points: from.points.map(
      ([x, y, ...rest]) => [x + dx, y + dy, ...rest] as (typeof from.points)[number],
    ),
  };
  return {
    ...sketch,
    strokes: sketch.strokes.map((stroke) => (stroke.id === from.id ? moved : stroke)),
  };
}
