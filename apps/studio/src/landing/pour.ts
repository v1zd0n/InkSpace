/**
 * The paint bucket of the start page, in the units of its picture (a stage 1000 × 640) and in
 * seconds from when the page opens: the bucket swings in over the middle of the desk, tips over
 * and pours one big puddle of the coral paint of the studio; the puddle spreads out and the name
 * forms out of it as a graffiti piece, while the bucket stands up and flies off to the side and
 * the paint runs down in a few drips. The page draws it with CSS animations started at these
 * times.
 */

export const stage = { width: 1000, height: 640 } as const;

/**
 * The name, sprayed as graffiti: where its middle and its baseline are, and its size (its own
 * width is about 820, so it is never squeezed). High on the stage, level with the title of the
 * sign beside it.
 */
export const word = { text: 'Sketchy', x: 500, baseline: 316, size: 260 } as const;

/** The puddle the bucket pours: in the middle of the letters, and how far it spreads at first. */
export const puddle = { x: 500, y: 214, radius: 150 } as const;

/** How far the paint spreads from the puddle to form the whole name. */
export const spreadRadius = 600;

/** Where the paint leaves the bucket (its lip): right above the puddle. */
export const lip = { x: puddle.x, y: 52 } as const;

/** The moments of the pour, in seconds after the page opens. */
export const pourTimes = {
  /** The bucket swings in from above the desk. */
  enter: { start: 0.2, end: 0.95 },
  /** It tips over, its lip down. */
  tilt: { start: 0.95, end: 1.35 },
  /** The paint starts to fall. */
  stream: 1.2,
  /** It lands and becomes one big puddle. */
  puddle: { start: 1.45, end: 2.05 },
  /** The puddle spreads out and the name forms out of it. */
  spread: { start: 1.85, end: 2.85 },
  /** The bucket stands up again… */
  upright: { start: 2.2, end: 2.55 },
  /** …and flies off to the side. */
  away: { start: 2.55, end: 3.25 },
} as const;

/** How far the bucket tips to pour, in degrees (clockwise: its right lip goes down). */
export const tiltAngle = 108;

/** When the spreading paint reaches the point `x`, `y` (seconds). */
export function spreadAt(x: number, y: number): number {
  const { start, end } = pourTimes.spread;
  const share = Math.min(1, Math.hypot(x - puddle.x, y - puddle.y) / spreadRadius);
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

/** The few drips of paint, from the feet of the letters, left to right. */
export const drips: readonly Drip[] = [
  { x: 262, y: 300, width: 13, length: 44 },
  { x: 584, y: 306, width: 15, length: 62 },
  { x: 706, y: 304, width: 11, length: 30 },
];

/** How long a drip takes to run its length (paint is thick: slowly). */
export const dripSeconds = 1.6;

/** When a drip starts to run: a moment after the paint has reached its letter. */
export function dripStart(drip: Drip): number {
  return spreadAt(drip.x, drip.y) + 0.35;
}

/** When everything has settled: the bucket gone and the last drip run down. */
export const pourDone = Math.max(
  pourTimes.away.end,
  ...drips.map((drip) => dripStart(drip) + dripSeconds),
);

/**
 * A splash of paint as an SVG path round 0 0: `lobes` rounded bulges about `radius` out, with
 * dips between them `dent` of the way in, each a little different (from `seed`, so it is the same
 * on every visit).
 */
export function splatPath(radius: number, lobes: number, seed: number, dent = 0.2): string {
  let state = seed * 9301 + 49297;
  const random = () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
  const points: [number, number][] = [];
  for (let index = 0; index < lobes * 2; index += 1) {
    const angle = (index * Math.PI) / lobes;
    const wobble = random() * 0.12 - 0.06;
    const out = index % 2 === 0 ? 1 + wobble : 1 - dent + wobble / 2;
    points.push([Math.cos(angle) * radius * out, Math.sin(angle) * radius * out]);
  }
  // A smooth closed curve through the points (Catmull–Rom as cubic Béziers).
  const at = (index: number) => points[(index + points.length) % points.length]!;
  const round = (value: number) => Math.round(value * 10) / 10;
  let path = `M${round(points[0]![0])} ${round(points[0]![1])}`;
  for (let index = 0; index < points.length; index += 1) {
    const [a, b, c, d] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
    const first = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6] as const;
    const second = [c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6] as const;
    path += ` C${round(first[0])} ${round(first[1])} ${round(second[0])} ${round(second[1])} ${round(c[0])} ${round(c[1])}`;
  }
  return `${path} Z`;
}
