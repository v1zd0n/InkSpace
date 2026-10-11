import { getStroke } from 'perfect-freehand';

import type { Stroke, StrokePoint } from './types.js';

export interface OutlineOptions {
  /** Line thickness in sketch units. */
  size?: number;
  /** Tremor tolerance: steadier lines for shaky hands (more smoothing and streamlining). */
  tremor?: boolean;
}

/**
 * Each point averaged with its neighbours (`radius` on each side), so small shakes cancel out
 * while the overall path stays. The first and last points stay where they are.
 */
export function averagePoints(points: readonly StrokePoint[], radius: number): StrokePoint[] {
  if (radius < 1 || points.length < 3) return [...points];
  return points.map((point, index) => {
    if (index === 0 || index === points.length - 1) return point;
    const from = Math.max(0, index - radius);
    const to = Math.min(points.length - 1, index + radius);
    let x = 0;
    let y = 0;
    for (let i = from; i <= to; i++) {
      x += points[i]![0];
      y += points[i]![1];
    }
    const count = to - from + 1;
    return [x / count, y / count, point[2], point[3]] as const;
  });
}

/**
 * The filled outline of a stroke as a polygon, drawn by perfect-freehand: the line gets
 * thinner where the pen moves fast or presses lightly, like ink. Mouse and touch report no real
 * pressure, so for them perfect-freehand simulates it from the speed. With tremor tolerance the
 * points are averaged first and perfect-freehand smooths harder, so shaky lines come out steady.
 */
export function strokeOutline(stroke: Stroke, { size = 6, tremor = false }: OutlineOptions = {}) {
  const points = tremor ? averagePoints(stroke.points, 3) : stroke.points;
  return getStroke(
    points.map(([x, y, , pressure]) => [x, y, pressure]),
    {
      size,
      thinning: 0.5,
      smoothing: tremor ? 0.9 : 0.5,
      streamline: tremor ? 0.85 : 0.5,
      simulatePressure: stroke.pointer !== 'pen',
      last: true,
    },
  );
}

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * SVG path data for an outline polygon, with quadratic curves through the midpoints so the
 * edge stays smooth. Canvas draws it with `new Path2D(d)`.
 */
export function outlineToPath(outline: readonly (readonly number[])[]): string {
  if (outline.length < 2) return '';
  const first = outline[0]!;
  const parts = [`M${round(first[0]!)} ${round(first[1]!)}`];
  for (let i = 0; i < outline.length; i++) {
    const [x0, y0] = outline[i]!;
    const [x1, y1] = outline[(i + 1) % outline.length]!;
    parts.push(`Q${round(x0!)} ${round(y0!)} ${round((x0! + x1!) / 2)} ${round((y0! + y1!) / 2)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}
