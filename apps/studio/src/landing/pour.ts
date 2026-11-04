/**
 * The paint bucket of the start page, in the units of its picture (a stage 1000 × 640) and in
 * seconds from when the page opens. It tells the idea of the studio – a sketch becomes the real
 * thing: the name is sketched in pencil; a bucket of the coral paint of the studio swings in and
 * lands one big puddle in the middle of the sketch with a splash (drops fly, rings run over the
 * desk, the things on it jump); the paint flows out of the puddle into the sketched letters, which
 * wobble like jelly as they settle, shine, and sparkle. Everything is over in under five seconds.
 * The page draws it with CSS animations started at these times.
 */

export const stage = { width: 1000, height: 640 } as const;

/**
 * The name, in the type of the logo and the titles: where its middle and its baseline are, and
 * its size (its own width is about 925). High on the stage, level with the title of the sign.
 */
export const word = { text: 'Sketchy', x: 500, baseline: 316, size: 176 } as const;

/** The lines a letterer draws first: the tops of the capitals and of the small letters. */
export const guides = {
  capitals: word.baseline - Math.round(word.size * 0.75),
  small: word.baseline - Math.round(word.size * 0.575),
} as const;

/** The puddle the bucket pours: in the middle of the letters, and how big it gets. */
export const puddle = { x: 500, y: 258, radius: 150 } as const;

/** How far the paint flows from the puddle to fill the whole name. */
export const spreadRadius = 560;

/** Where the paint leaves the bucket (its lip): right above the puddle. */
export const lip = { x: puddle.x, y: 40 } as const;

/** The moments of the pour, in seconds after the page opens. */
export const pourTimes = {
  /** The name is sketched in pencil, guide lines first. */
  sketch: { start: 0.05, end: 1.05 },
  /** The bucket swings in from above the desk. */
  enter: { start: 0.3, end: 1.0 },
  /** It tips over, its lip down. */
  tilt: { start: 1.0, end: 1.32 },
  /** The paint starts to fall… */
  stream: 1.12,
  /** …and lands with a splash. */
  impact: 1.4,
  /** It becomes one big puddle. */
  puddle: { start: 1.4, end: 1.9 },
  /** The paint flows out of the puddle into the letters. */
  spread: { start: 1.75, end: 2.65 },
  /** The bucket stands up again… */
  upright: { start: 2.0, end: 2.35 },
  /** …rising off the letters as it does, and flies off to the side. */
  away: { start: 2.0, end: 2.8 },
  /** The letters wobble as they settle. */
  settle: { start: 2.6, end: 3.3 },
  /** A glint runs over the fresh paint and the sparkles come out. */
  shine: { start: 3.0, end: 4.4 },
} as const;

/** How far the bucket tips to pour, in degrees (clockwise: its right lip goes down). */
export const tiltAngle = 108;

/** When the flowing paint reaches the point `x`, `y` (seconds). */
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
export const dripSeconds = 1.4;

/** When a drip starts to run: a moment after the paint has filled its letter. */
export function dripStart(drip: Drip): number {
  return Math.max(spreadAt(drip.x, drip.y) + 0.3, pourTimes.settle.start);
}

export interface Splash {
  /** Where the drop lands, away from the letters. */
  x: number;
  y: number;
  r: number;
  /** How high it flies on its way (px above the higher of its two ends). */
  rise: number;
}

/** The drops the impact throws out of the puddle, in arcs, to where they land. */
export const splashes: readonly Splash[] = [
  { x: 96, y: 150, r: 7, rise: 120 },
  { x: 300, y: 128, r: 5, rise: 90 },
  { x: 676, y: 132, r: 6, rise: 100 },
  { x: 896, y: 156, r: 8, rise: 130 },
  { x: 150, y: 370, r: 5, rise: 70 },
  { x: 452, y: 384, r: 7, rise: 60 },
  { x: 640, y: 372, r: 4, rise: 80 },
];

/** How long a drop is in the air (seconds). */
export const splashSeconds = 0.62;

/** When everything has settled: the bucket gone, the drips run down and the glint gone over. */
export const pourDone = Math.max(
  pourTimes.away.end,
  pourTimes.shine.end,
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
