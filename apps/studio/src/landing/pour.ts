/**
 * The paint bucket of the start page, in the units of its picture (a stage 1000 × 640) and in
 * seconds from when the page opens. Drawn flat, in the lines and colours of the rest of the desk:
 * the outlines of the name are drawn in graphite; a bucket of the coral of the studio swings in
 * and pours into them, and the paint rises inside the letters until they are full; then the
 * letters snap onto their hard shadow like the buttons of the page, the coral stroke of the titles
 * is drawn under them and two stars come out. Everything is over in under five seconds. The page
 * draws it with CSS animations started at these times.
 */

export const stage = { width: 1000, height: 640 } as const;

/**
 * The name, in the type of the logo and the titles: where its middle and its baseline are, and
 * its size (its own width is about 925). High on the stage, level with the title of the sign.
 */
export const word = { text: 'Sketchy', x: 500, baseline: 316, size: 176 } as const;

/** How tall the capitals are (the top of the S, the k and the h). */
export const capitals = Math.round(word.size * 0.75);

/** The surface of the paint inside the letters: from under their feet to over their tops. */
export const level = { from: word.baseline + 64, to: word.baseline - capitals - 26 } as const;

/** Where the paint leaves the bucket (its lip): over the middle of the name. */
export const lip = { x: word.x, y: 40 } as const;

/** Where the stream falls into the letters (on the t). */
export const landing = { x: lip.x, y: word.baseline - 24 } as const;

/** The moments of the pour, in seconds after the page opens. */
export const pourTimes = {
  /** The outlines of the letters are drawn. */
  outline: { start: 0.1, end: 1.2 },
  /** The bucket swings in from above the desk. */
  enter: { start: 0.5, end: 1.2 },
  /** It tips over, its lip down. */
  tilt: { start: 1.2, end: 1.5 },
  /** The paint starts to fall. */
  stream: 1.4,
  /** It rises inside the letters until they are full. */
  fill: { start: 1.62, end: 2.9 },
  /** The bucket stands up again, rising off the letters, and flies off to the side. */
  upright: { start: 2.9, end: 3.2 },
  away: { start: 2.9, end: 3.6 },
  /** The full letters snap onto their shadow, and the things on the desk jump. */
  snap: { start: 2.95, end: 3.55 },
  /** The stroke of the titles is drawn under the name. */
  stroke: { start: 3.15, end: 3.65 },
  /** The stars come out. */
  stars: 3.35,
} as const;

/** How far the bucket tips to pour, in degrees (clockwise: its right lip goes down). */
export const tiltAngle = 108;

/** When everything has settled. */
export const pourDone = Math.max(pourTimes.away.end, pourTimes.snap.end, pourTimes.stars + 0.6);

/**
 * The surface of the paint as the top of a closed shape: waves `amplitude` high and `period`
 * long from `from` to `to` at y 0, and straight down to `depth` below it. Slid along by one
 * period, it looks the same, so it can flow sideways while it rises.
 */
export function wavePath(
  from: number,
  to: number,
  period: number,
  amplitude: number,
  depth: number,
) {
  const half = period / 2;
  let path = `M${from} ${depth} L${from} 0`;
  for (let x = from, crest = true; x < to; x += half, crest = !crest) {
    path += ` Q${x + half / 2} ${crest ? -amplitude : amplitude} ${x + half} 0`;
  }
  const end = from + Math.ceil((to - from) / half) * half;
  return `${path} L${end} ${depth} Z`;
}
