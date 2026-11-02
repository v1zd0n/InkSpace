/**
 * The paint bucket of the start page, in the units of its picture (a stage 1000 × 640) and in
 * seconds from when the page opens: the bucket swings in, tips over, and walks along the desk
 * pouring red paint that becomes the name; then it stands up and flies off to the side, and the
 * paint runs down in drips. The page draws it with CSS animations started at these times.
 */

export const stage = { width: 1000, height: 640 } as const;

/** The name, written in paint: where its letters stand. */
export const word = { text: 'Sketchy', x: 90, baseline: 470, width: 820, size: 214 } as const;

/** Where the paint leaves the bucket (its lip), and how far the paint falls before the desk. */
export const lip = { y: 214, fall: 196 } as const;

/** The moments of the pour, in seconds after the page opens. */
export const pourTimes = {
  /** The bucket swings in from above the desk. */
  enter: { start: 0.25, end: 1.05 },
  /** It tips over, its lip down. */
  tilt: { start: 1.05, end: 1.45 },
  /** The paint starts to fall. */
  stream: 1.3,
  /** It walks along the name, pouring. */
  sweep: { start: 1.5, end: 3.7, from: 120, to: 900 },
  /** It stands up again… */
  upright: { start: 3.7, end: 4.05 },
  /** …and flies off to the side. */
  away: { start: 4.05, end: 4.75 },
} as const;

/** How far the bucket tips to pour, in degrees (clockwise: its right lip goes down). */
export const tiltAngle = 108;

/** When the stream reaches `x` (seconds): before the sweep, at its start; after it, at its end. */
export function pouredAt(x: number): number {
  const { start, end, from, to } = pourTimes.sweep;
  const share = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return start + share * (end - start);
}

export interface Drip {
  /** Where it runs down from (the bottom of a letter). */
  x: number;
  y: number;
  width: number;
  /** How long it gets. */
  length: number;
}

/** The paint running down from the feet of the letters (never under a round one), left to right. */
export const drips: readonly Drip[] = [
  { x: 112, y: 462, width: 16, length: 56 },
  { x: 242, y: 462, width: 18, length: 92 },
  { x: 322, y: 462, width: 13, length: 46 },
  { x: 688, y: 462, width: 19, length: 104 },
  { x: 768, y: 462, width: 12, length: 40 },
  { x: 818, y: 510, width: 16, length: 58 },
];

/** How long a drip takes to run its length (paint is thick: slowly). */
export const dripSeconds = 1.6;

/** When a drip starts to run: a moment after the stream has passed over it. */
export function dripStart(drip: Drip): number {
  return pouredAt(drip.x) + 0.35;
}

/** When everything has settled: the bucket gone and the last drip run down. */
export const pourDone = Math.max(
  pourTimes.away.end,
  ...drips.map((drip) => dripStart(drip) + dripSeconds),
);
