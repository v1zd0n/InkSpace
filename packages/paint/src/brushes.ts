import { rgba } from './color.js';
import type { Paint, PaintOp, Point, Random } from './types.js';

/**
 * The seven freehand brushes: a soft round brush, a crisp pen, a grainy pencil, a flat marker
 * that darkens where it overlaps, a calligraphy nib whose width follows the direction, a spray
 * of paint and a glowing neon tube.
 */
export const brushStyles = [
  'brush',
  'pen',
  'pencil',
  'marker',
  'calligraphy',
  'spray',
  'neon',
] as const;
export type BrushStyle = (typeof brushStyles)[number];

/** A pen presses harder or lighter; mouse and touch are 0.5, which keeps the size as it is. */
export function pressureSize(size: number, pressure: number): number {
  const amount = Math.max(0, Math.min(1, pressure));
  return Math.max(0.5, size * (0.5 + amount));
}

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * What a brush leaves between two points of a stroke. The random generator only moves the grain
 * of the pencil and the drops of the spray.
 */
export function brushSegment(
  style: BrushStyle,
  from: Point,
  to: Point,
  { color, size, opacity }: Paint,
  random: Random,
): PaintOp[] {
  const line = (width: number, alpha: number, cap: 'round' | 'butt' | 'square' = 'round') => ({
    kind: 'stroke' as const,
    points: [from, to],
    width,
    color: rgba(color, alpha),
    cap,
  });

  switch (style) {
    case 'pen':
      // Thin, firm and fully inked.
      return [line(Math.max(1.5, size * 0.45), Math.max(opacity, 0.82))];
    case 'pencil': {
      // Graphite: small grains along the way, never quite the same.
      const steps = Math.max(2, Math.ceil(distance(from, to) / 2));
      const ops: PaintOp[] = [];
      for (let index = 0; index <= steps; index += 1) {
        const t = index / steps;
        ops.push({
          kind: 'dot',
          x: from.x + (to.x - from.x) * t + (random() - 0.5) * size * 0.25,
          y: from.y + (to.y - from.y) * t + (random() - 0.5) * size * 0.25,
          radius: Math.max(0.5, size * 0.175),
          color: rgba(color, opacity * (0.35 + random() * 0.35)),
        });
      }
      return ops;
    }
    case 'marker':
      // Flat and thick; its ink multiplies, so crossings get darker as with a real marker.
      return [
        {
          ...line(Math.max(4, size * 1.6), Math.min(opacity, 0.75), 'square'),
          composite: 'multiply',
        },
      ];
    case 'calligraphy': {
      // A nib held at 45°: wide across it, thin along it.
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      const width = Math.max(1.5, size * (0.25 + 0.9 * Math.abs(Math.sin(angle - Math.PI / 4))));
      return [line(width, opacity, 'square')];
    }
    case 'spray': {
      // More and bigger drops for a bigger nozzle.
      const ops: PaintOp[] = [];
      const radius = size * 1.3;
      const drops = Math.min(40, Math.max(6, Math.round(size * 0.8)));
      const drop = Math.max(0.8, size * 0.12);
      for (let index = 0; index < drops; index += 1) {
        const turn = random() * Math.PI * 2;
        const reach = Math.sqrt(random()) * radius;
        ops.push({
          kind: 'dot',
          x: to.x + Math.cos(turn) * reach,
          y: to.y + Math.sin(turn) * reach,
          radius: drop * (0.6 + random() * 0.8),
          color: rgba(color, opacity * (0.35 + random() * 0.5)),
        });
      }
      return ops;
    }
    case 'neon':
      // A wide soft light, a white-hot middle and the colour over it.
      return [
        {
          ...line(size * 2.4, opacity * 0.25),
          glow: { color: rgba(color, 0.8), blur: size * 1.5 },
        },
        line(Math.max(1, size * 0.5), opacity),
        { ...line(Math.max(1, size * 0.35), opacity * 0.6), color: rgba('#ffffff', opacity * 0.6) },
      ];
    case 'brush':
    default:
      return [line(size, opacity)];
  }
}

/** The eraser takes away everything under a round stroke twice the size. */
export function eraserSegment(from: Point, to: Point, size: number): PaintOp[] {
  return [
    {
      kind: 'stroke',
      points: [from, to],
      width: size * 2,
      color: 'rgba(0, 0, 0, 1)',
      cap: 'round',
      composite: 'destination-out',
    },
  ];
}

/** A burst of paint: dots thrown around a point. */
export function burstOps(
  center: Point,
  { color, size, opacity }: Paint,
  random: Random,
): PaintOp[] {
  const reach = Math.max(20, size * 5);
  const ops: PaintOp[] = [];
  for (let index = 0; index < 60; index += 1) {
    const turn = random() * Math.PI * 2;
    const away = random() * reach;
    ops.push({
      kind: 'dot',
      x: center.x + Math.cos(turn) * away,
      y: center.y + Math.sin(turn) * away,
      radius: 1 + random() * 3,
      color: rgba(color, opacity * (0.2 + random() * 0.8)),
    });
  }
  return ops;
}
