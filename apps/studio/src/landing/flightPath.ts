/**
 * The flight of the paper plane over the start page, in px of the screen: a smooth curve through
 * points (a Catmull–Rom spline, walked at an even speed), from the ruler beside the paint to the
 * footer, where it lands. Where the plane points is where the curve goes – down when it turns
 * down – and it banks into every turn as much as the turn is tight. On the way it climbs and
 * dives, loops once and does two barrel rolls. Pure functions, so the page can ask for the
 * plane's pose at any point of the flight.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Pose extends Point {
  /** Where the nose points, in degrees: 0 to the right, 90 down (clockwise, like the screen). */
  heading: number;
  /** How far it banks, in degrees: into the turn, plus any roll it is doing. */
  roll: number;
  /** How high above the desk: 0 lying on it, 1 at full height. */
  altitude: number;
}

/**
 * The middle of the route, as shares of the screen (the start and the end are measured on the
 * page): down and to the left, up along the left edge, across the top, down the right side, a
 * loop in the middle, a wide swing to the left and back to the right, and down to land.
 */
export const routeMiddle: readonly Point[] = [
  { x: 0.46, y: 0.44 },
  { x: 0.16, y: 0.68 },
  { x: 0.06, y: 0.42 },
  { x: 0.3, y: 0.2 },
  { x: 0.72, y: 0.18 },
  { x: 0.9, y: 0.36 },
  { x: 0.84, y: 0.64 },
  { x: 0.6, y: 0.72 },
  // The loop.
  { x: 0.4, y: 0.6 },
  { x: 0.42, y: 0.36 },
  { x: 0.6, y: 0.38 },
  { x: 0.56, y: 0.6 },
  { x: 0.3, y: 0.74 },
  { x: 0.08, y: 0.56 },
  { x: 0.2, y: 0.3 },
  { x: 0.54, y: 0.26 },
  { x: 0.86, y: 0.42 },
  { x: 0.62, y: 0.6 },
];

/** Where along the flight it rolls all the way round (shares of the flight), and which way. */
export const barrelRolls = [
  { from: 0.27, to: 0.33, turn: 360 },
  { from: 0.8, to: 0.86, turn: -360 },
] as const;

/** How many points of the curve are kept, to walk it at an even speed. */
const samplesPerStretch = 40;

/** How much it banks for how tight the turn is (degrees per radian turned per px). */
const bankPerCurve = 5200;
export const maxBank = 55;

export interface Route {
  /** Points along the curve, with how far along it each is (px) and where it heads there. */
  samples: readonly { x: number; y: number; at: number; heading: number }[];
  length: number;
}

/** A point of the Catmull–Rom curve between `b` and `c` (with `a` before and `d` after), at `t`. */
export function catmullRom(a: Point, b: Point, c: Point, d: Point, t: number): Point {
  const t2 = t * t;
  const t3 = t2 * t;
  const along = (p0: number, p1: number, p2: number, p3: number) =>
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  return { x: along(a.x, b.x, c.x, d.x), y: along(a.y, b.y, c.y, d.y) };
}

/** The same angle as `angle`, the nearest one to `near` (so headings never jump by 360°). */
export function nearestAngle(angle: number, near: number): number {
  return angle + 360 * Math.round((near - angle) / 360);
}

/** A smooth route through the points, walked at an even speed. */
export function createRoute(points: readonly Point[]): Route {
  const all = [points[0]!, ...points, points.at(-1)!];
  const raw: Point[] = [];
  for (let index = 1; index < all.length - 2; index += 1) {
    for (let step = 0; step < samplesPerStretch; step += 1) {
      raw.push(
        catmullRom(
          all[index - 1]!,
          all[index]!,
          all[index + 1]!,
          all[index + 2]!,
          step / samplesPerStretch,
        ),
      );
    }
  }
  raw.push(points.at(-1)!);

  const samples: Route['samples'][number][] = [];
  let at = 0;
  let heading = 0;
  for (let index = 0; index < raw.length; index += 1) {
    const point = raw[index]!;
    if (index > 0) at += Math.hypot(point.x - raw[index - 1]!.x, point.y - raw[index - 1]!.y);
    const from = raw[Math.max(0, index - 1)]!;
    const to = raw[Math.min(raw.length - 1, index + 1)]!;
    if (to.x !== from.x || to.y !== from.y) {
      const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
      heading = index === 0 ? angle : nearestAngle(angle, heading);
    }
    samples.push({ x: point.x, y: point.y, at, heading });
  }
  return { samples, length: at };
}

const smoothstep = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** How high the plane flies at a point of the flight: up from the ruler, down to the footer. */
export function altitudeAt(progress: number): number {
  const up = smoothstep(0, 0.05, progress);
  const down = 1 - smoothstep(0.9, 1, progress);
  return up * down * (0.82 + 0.18 * Math.sin(progress * Math.PI * 7));
}

/** The extra roll at a point of the flight: all the way round in each barrel roll, else none. */
export function rollAt(progress: number): number {
  let roll = 0;
  for (const { from, to, turn } of barrelRolls) {
    if (progress >= to) continue;
    if (progress > from) roll += turn * smoothstep(from, to, progress);
  }
  return roll;
}

/** The pose of the plane at a point of the flight, from 0 (on the ruler) to 1 (landed). */
export function poseAt(route: Route, progress: number): Pose {
  const { samples, length } = route;
  const at = Math.min(1, Math.max(0, progress)) * length;
  let low = 0;
  let high = samples.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (samples[middle]!.at <= at) low = middle;
    else high = middle;
  }
  const a = samples[low]!;
  const b = samples[high]!;
  const share = b.at === a.at ? 0 : (at - a.at) / (b.at - a.at);
  const x = a.x + (b.x - a.x) * share;
  const y = a.y + (b.y - a.y) * share;
  const heading = a.heading + (b.heading - a.heading) * share;

  // How fast the heading turns here, over a few points either side: the tighter, the more bank.
  const before = samples[Math.max(0, low - 3)]!;
  const after = samples[Math.min(samples.length - 1, high + 3)]!;
  const distance = after.at - before.at;
  const turning = distance > 0 ? ((after.heading - before.heading) * Math.PI) / 180 / distance : 0;
  const bank = Math.max(-maxBank, Math.min(maxBank, turning * bankPerCurve));
  // Lying on the ruler, and landed, it lies flat.
  const flying = smoothstep(0, 0.03, progress) * (1 - smoothstep(0.96, 1, progress));

  return {
    x,
    y,
    heading,
    roll: bank * flying + rollAt(progress),
    altitude: altitudeAt(progress),
  };
}

/** The route over a screen `width` × `height` px, from where the plane starts to where it lands. */
export function flightRoute(start: Point, end: Point, width: number, height: number): Route {
  const middle = routeMiddle.map((point) => ({ x: point.x * width, y: point.y * height }));
  // It takes off forward, to the right along the ruler and up (so it lies pointing that way)…
  const takeoff = { x: Math.min(width * 0.95, start.x + width * 0.07), y: start.y - height * 0.07 };
  // …and comes in to land from the left, low over the desk.
  const approach = { x: end.x - width * 0.22, y: end.y - height * 0.1 };
  return createRoute([start, takeoff, ...middle, approach, end]);
}

/**
 * Where the plane lands and how far the page scrolls until it does: it flies until the footer is
 * well into the screen, then lies on the footer (to the right of its middle, between its words)
 * and goes up with it. In px of the page; `size` is the plane's.
 */
export function landing(page: {
  footerTop: number;
  pageHeight: number;
  viewWidth: number;
  viewHeight: number;
  size: number;
}): { scroll: number; x: number; y: number } {
  const { footerTop, pageHeight, viewWidth, viewHeight, size } = page;
  const room = Math.max(1, pageHeight - viewHeight);
  return {
    scroll: Math.max(1, Math.min(room, footerTop - viewHeight * 0.78)),
    x: viewWidth * 0.68 - size / 2,
    y: footerTop + size * 0.05,
  };
}

/** How far along its flight the plane is when the page is scrolled `scrollY` px: 0 to 1. */
export function flightProgress(scrollY: number, landingScroll: number): number {
  if (landingScroll <= 0) return 1;
  return Math.min(1, Math.max(0, scrollY / landingScroll));
}

/** An angle moved towards another by a share of the way, the short way round. */
export function approachAngle(from: number, to: number, share: number): number {
  return from + (nearestAngle(to, from) - from) * share;
}
