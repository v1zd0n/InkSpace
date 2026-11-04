/**
 * Wiping the spilled coffee with the rag, in the units of the coffee's picture (240 × 260): the
 * rag takes the coffee away where it passes – most of it in one pass, nearly all of it in two –
 * so it is wiped stroke by stroke, leaving lighter streaks, until little enough is left.
 */

export interface Point {
  x: number;
  y: number;
}

/** The size of the coffee's picture. */
export const coffeeBox = { width: 240, height: 260 } as const;

/** The spilled coffee, as the points along its edge (CoffeeCorner draws it with curves). */
export const puddleOutline: readonly Point[] = [
  { x: 150, y: 64 },
  { x: 168, y: 84 },
  { x: 150, y: 116 },
  { x: 164, y: 158 },
  { x: 128, y: 192 },
  { x: 96, y: 222 },
  { x: 34, y: 226 },
  { x: 28, y: 184 },
  { x: 56, y: 164 },
  { x: 86, y: 138 },
  { x: 116, y: 112 },
  { x: 136, y: 74 },
];

/** Whether a point lies inside a polygon (a ray to the right crosses its edges an odd number of times). */
export function inside(point: Point, polygon: readonly Point[]): boolean {
  let within = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > point.y !== b.y > point.y) {
      const crossing = a.x + ((point.y - a.y) / (b.y - a.y)) * (b.x - a.x);
      if (point.x < crossing) within = !within;
    }
  }
  return within;
}

/** Points spread evenly over the puddle, to measure how much of it is left. */
export const puddleSamples: readonly Point[] = (() => {
  const samples: Point[] = [];
  for (let y = 60; y <= 230; y += 8) {
    for (let x = 24; x <= 172; x += 8) {
      if (inside({ x, y }, puddleOutline)) samples.push({ x, y });
    }
  }
  return samples;
})();

/** How far a point is from the segment between `a` and `b`. */
export function distanceToSegment(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const share =
    length === 0
      ? 0
      : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length));
  return Math.hypot(point.x - (a.x + share * dx), point.y - (a.y + share * dy));
}

/** Whether one pass of the rag (the path of its middle) came within `reach` of a point. */
export function touches(pass: readonly Point[], point: Point, reach: number): boolean {
  if (pass.length === 1) return Math.hypot(point.x - pass[0]!.x, point.y - pass[0]!.y) <= reach;
  for (let index = 1; index < pass.length; index += 1) {
    if (distanceToSegment(point, pass[index - 1]!, pass[index]!) <= reach) return true;
  }
  return false;
}

/** How much of the coffee under it one pass of the rag leaves behind. */
export const leftAfterPass = 0.3;

/** How far from its middle the rag takes coffee away (it is pressed down in the middle). */
export const ragReach = 38;

/** Below this much coffee the rest goes in one last wipe. */
export const cleanEnough = 0.14;

/** How much of the coffee is left after the rag's passes: from 1 (all of it) down to 0. */
export function coffeeLeft(passes: readonly (readonly Point[])[], reach = ragReach): number {
  let total = 0;
  for (const sample of puddleSamples) {
    let left = 1;
    for (const pass of passes) {
      if (pass.length > 0 && touches(pass, sample, reach)) left *= leftAfterPass;
    }
    total += left;
  }
  return total / puddleSamples.length;
}

/** Whether the rag turned back at `b`, going from `a` through `b` to `c`: the next pass begins. */
export function turnedBack(a: Point, b: Point, c: Point): boolean {
  return (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0;
}

/** Where a point on the screen is in the coffee's picture, which stands in `box` on the screen. */
export function toCoffee(
  client: Point,
  box: { left: number; top: number; width: number; height: number },
): Point | null {
  if (box.width === 0 || box.height === 0) return null;
  return {
    x: ((client.x - box.left) * coffeeBox.width) / box.width,
    y: ((client.y - box.top) * coffeeBox.height) / box.height,
  };
}
