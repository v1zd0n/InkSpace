/**
 * The paint bucket of the start page, in the units of its picture (a stage 1000 × 640) and in
 * seconds from when the page opens: the name is sketched in pencil first; the bucket swings in,
 * tips over, and walks along the sketch pouring the coral paint of the studio over it; then it
 * stands up and flies off to the side, and the paint runs down in a few drips. The page draws it
 * with CSS animations started at these times.
 */

export const stage = { width: 1000, height: 640 } as const;

/**
 * The name, written in paint: where its letters stand, at the size whose own width is `width`
 * (so the letters are never squeezed). Its capitals are in the middle of the stage, so it stands
 * level with the sign beside it.
 */
export const word = { text: 'Sketchy', x: 38, baseline: 386, width: 924, size: 176 } as const;

/** The lines a letterer draws first: the tops of the capitals and of the small letters. */
export const guides = {
  capitals: word.baseline - Math.round(word.size * 0.75),
  small: word.baseline - Math.round(word.size * 0.575),
} as const;

/**
 * Where the paint leaves the bucket (its lip), and how far the paint falls before the desk: onto
 * the middle of the letters, with the bucket low enough to pass under the rag in the corner.
 */
export const lip = { y: 206, fall: 124 } as const;

/** The moments of the pour, in seconds after the page opens. */
export const pourTimes = {
  /** The name is sketched in pencil, guide lines first. */
  sketch: { start: 0.1, end: 1.4 },
  /** The bucket swings in from above the desk. */
  enter: { start: 0.25, end: 1.05 },
  /** It tips over, its lip down. */
  tilt: { start: 1.05, end: 1.45 },
  /** The paint starts to fall. */
  stream: 1.3,
  /** It walks along the name, pouring. */
  sweep: { start: 1.5, end: 3.7, from: 76, to: 950 },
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

/**
 * The few drips of paint, from the feet of the straight letters (never under a round one, where
 * they would read as a cedilla), left to right: the stem of the k and the two legs of the h.
 */
export const drips: readonly Drip[] = [
  { x: 220, y: word.baseline, width: 15, length: 38 },
  { x: 712, y: word.baseline, width: 16, length: 56 },
  { x: 791, y: word.baseline, width: 12, length: 22 },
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
