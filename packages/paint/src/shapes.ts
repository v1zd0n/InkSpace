import { rgba } from './color.js';
import type { Box, Paint, PaintOp, Point } from './types.js';

/** The two-point lines: drawn from where the pointer went down to where it was let go. */
export const lineKinds = ['straight', 'wave', 'dashed', 'arrow', 'zigzag'] as const;
export type LineKind = (typeof lineKinds)[number];

/** The shapes, each drawn in the box between the two points. */
export const shapeKinds = [
  'circle',
  'rect',
  'triangle',
  'star',
  'hexagon',
  'pentagon',
  'diamond',
  'heart',
  'arrow',
] as const;
export type ShapeKind = (typeof shapeKinds)[number];

/** The box two corners span, whichever way they were dragged. */
export function boxBetween(a: Point, b: Point): Box {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  };
}

/** A regular polygon (or a star, with `inner` as the share of the inner corners) in a box. */
function polygon(box: Box, corners: number, inner?: number): Point[] {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const rx = box.width / 2;
  const ry = box.height / 2;
  const points: Point[] = [];
  for (let index = 0; index < corners; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / corners;
    const share = inner !== undefined && index % 2 === 1 ? inner : 1;
    points.push({ x: cx + Math.cos(angle) * rx * share, y: cy + Math.sin(angle) * ry * share });
  }
  return points;
}

/** The outline of a heart filling a box (the classic parametric heart, scaled to the box). */
function heart(box: Box): Point[] {
  const points: Point[] = [];
  const cx = box.x + box.width / 2;
  // x of the curve goes from −16 to 16, y from −17 to 12: map them onto the box.
  for (let step = 0; step < 64; step += 1) {
    const t = (step / 64) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    points.push({
      x: cx + (x / 32) * box.width,
      y: box.y + ((12 - y) / 29) * box.height,
    });
  }
  return points;
}

/** A solid arrow pointing from the first point to the second. */
function blockArrow(from: Point, to: Point): Point[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length < 1) return [from];
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const shaft = Math.max(6, length * 0.14);
  const head = shaft * 2.3;
  const headLength = Math.min(length * 0.42, head * 1.3);
  const outline: [number, number][] = [
    [0, -shaft / 2],
    [length - headLength, -shaft / 2],
    [length - headLength, -head / 2],
    [length, 0],
    [length - headLength, head / 2],
    [length - headLength, shaft / 2],
    [0, shaft / 2],
  ];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return outline.map(([along, across]) => ({
    x: from.x + along * cos - across * sin,
    y: from.y + along * sin + across * cos,
  }));
}

/** The outline of a shape between two points, as a closed list of points. */
export function shapePoints(kind: ShapeKind, from: Point, to: Point): Point[] {
  const box = boxBetween(from, to);
  switch (kind) {
    case 'circle':
      return polygon(box, 72);
    case 'rect':
      return [
        { x: box.x, y: box.y },
        { x: box.x + box.width, y: box.y },
        { x: box.x + box.width, y: box.y + box.height },
        { x: box.x, y: box.y + box.height },
      ];
    case 'triangle':
      return [
        { x: box.x + box.width / 2, y: box.y },
        { x: box.x + box.width, y: box.y + box.height },
        { x: box.x, y: box.y + box.height },
      ];
    case 'star':
      return polygon(box, 10, 0.45);
    case 'hexagon':
      return polygon(box, 6);
    case 'pentagon':
      return polygon(box, 5);
    case 'diamond':
      return polygon(box, 4);
    case 'heart':
      return heart(box);
    case 'arrow':
      return blockArrow(from, to);
  }
}

/** A shape as paint: its outline, or filled with the colour. */
export function shapeOps(
  kind: ShapeKind,
  from: Point,
  to: Point,
  { color, size, opacity }: Paint,
  filled: boolean,
): PaintOp[] {
  const points = shapePoints(kind, from, to);
  if (filled) return [{ kind: 'fill', points, color: rgba(color, opacity) }];
  return [
    {
      kind: 'stroke',
      points,
      width: Math.max(1, size * 0.4),
      color: rgba(color, opacity),
      cap: 'round',
      closed: true,
    },
  ];
}

/** Points of a line that waves (`zigzag` false) or zigzags across the straight way. */
function across(
  from: Point,
  to: Point,
  amplitude: number,
  wavelength: number,
  zigzag: boolean,
): Point[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length < 0.001) return [from, to];
  const ux = (to.x - from.x) / length;
  const uy = (to.y - from.y) / length;
  // Perpendicular to the way.
  const nx = -uy;
  const ny = ux;
  const points: Point[] = [];
  if (zigzag) {
    const segments = Math.max(2, Math.round(length / wavelength));
    for (let index = 0; index <= segments; index += 1) {
      const t = index / segments;
      const offset =
        index === 0 || index === segments ? 0 : index % 2 === 0 ? -amplitude : amplitude;
      points.push({
        x: from.x + ux * length * t + nx * offset,
        y: from.y + uy * length * t + ny * offset,
      });
    }
    return points;
  }
  // A whole number of half waves, so the wave starts and ends on the straight way.
  const halfWaves = Math.max(1, Math.round(length / (wavelength / 2)));
  const steps = Math.max(8, Math.ceil(length / 3));
  for (let index = 0; index <= steps; index += 1) {
    const along = (length * index) / steps;
    const offset = Math.sin((along / length) * halfWaves * Math.PI) * amplitude;
    points.push({ x: from.x + ux * along + nx * offset, y: from.y + uy * along + ny * offset });
  }
  return points;
}

/** A line as paint, from one point to the other. */
export function lineOps(
  kind: LineKind,
  from: Point,
  to: Point,
  { color, size, opacity }: Paint,
): PaintOp[] {
  const stroke = (points: Point[], extra: Partial<Extract<PaintOp, { kind: 'stroke' }>> = {}) => ({
    kind: 'stroke' as const,
    points,
    width: Math.max(1, size),
    color: rgba(color, opacity),
    cap: 'round' as const,
    ...extra,
  });
  switch (kind) {
    case 'wave':
      return [stroke(across(from, to, Math.max(8, size * 1.2), Math.max(24, size * 3), false))];
    case 'zigzag':
      return [stroke(across(from, to, Math.max(8, size), Math.max(16, size * 1.8), true))];
    case 'dashed':
      return [
        stroke([from, to], {
          cap: 'butt',
          dash: [Math.max(8, size * 1.6), Math.max(6, size * 1.2)],
        }),
      ];
    case 'arrow': {
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      const head = Math.max(10, size * 3);
      const side = (turn: number) => ({
        x: to.x - head * Math.cos(angle + turn),
        y: to.y - head * Math.sin(angle + turn),
      });
      return [stroke([from, to]), stroke([side(-Math.PI / 6), to, side(Math.PI / 6)])];
    }
    case 'straight':
    default:
      return [stroke([from, to])];
  }
}
