import { type Hex, lightOf, mix, withLight } from './colour';
import {
  circle,
  ellipse,
  type Fill,
  type Point,
  polygon,
  rect,
  ribbon,
  type Shape,
  softLine,
  under,
} from './shapes';

/** The sizes of the layers (the scene block shows them across the screen, bottom aligned). */
export const sizes = {
  backdrop: { width: 1920, height: 1080 },
  midground: { width: 1920, height: 760 },
  foreground: { width: 1920, height: 420 },
} as const;
export const W = 1920;

export type Space = 'left' | 'center' | 'right';
export type Time = 'dawn' | 'day' | 'dusk' | 'night';

export interface Palette {
  primary: Hex;
  secondary: Hex;
  background: Hex;
  text: Hex;
  accent: Hex;
}

/** Everything a landscape is painted with: the colours at this time of day, and chance. */
export interface Paint {
  time: Time;
  space: Space;
  random: () => number;
  between: (from: number, to: number) => number;
  ink: Hex;
  paper: Hex;
  sky: { top: Hex; middle: Hex; low: Hex };
  sun: Hex;
  lamp: Hex;
  dark: boolean;
  colours: Palette;
  /** The colour of land as far away as this (0 at the horizon, 1 at the feet). */
  land: (near: number, hue?: Hex) => Hex;
  /** How much the land keeps down here, for the words (0 free, 1 calm). */
  calm: (x: number) => number;
}

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** The colours of the sky: only mixes of the five colours of the site. */
function skyOf(time: Time, c: Palette, ink: Hex, paper: Hex): Paint['sky'] {
  switch (time) {
    case 'night':
      return {
        top: withLight(mix(ink, c.secondary, 0.5), 0.2),
        middle: withLight(mix(c.secondary, ink, 0.25), 0.33),
        low: withLight(mix(c.secondary, c.accent, 0.5), 0.55),
      };
    case 'dusk':
      return {
        top: withLight(mix(c.secondary, c.primary, 0.3), 0.42),
        middle: withLight(mix(c.primary, c.accent, 0.4), 0.66),
        low: withLight(mix(c.accent, paper, 0.4), 0.87),
      };
    case 'dawn':
      return {
        top: withLight(mix(c.secondary, paper, 0.4), 0.77),
        middle: withLight(mix(c.primary, paper, 0.6), 0.87),
        low: withLight(mix(c.accent, paper, 0.65), 0.94),
      };
    default:
      return {
        top: withLight(mix(c.secondary, paper, 0.3), 0.75),
        middle: withLight(mix(c.secondary, paper, 0.65), 0.87),
        low: withLight(mix(c.accent, paper, 0.85), 0.95),
      };
  }
}

export function mixPaint(colours: Palette, time: Time, space: Space, random: () => number): Paint {
  const ordered = Object.values(colours).sort((a, b) => lightOf(a) - lightOf(b)) as Hex[];
  const ink = withLight(ordered[0]!, Math.min(lightOf(ordered[0]!), 0.24));
  const paper = withLight(ordered.at(-1)!, Math.max(lightOf(ordered.at(-1)!), 0.95));
  const sky = skyOf(time, colours, ink, paper);
  const dark = time === 'night';
  const floor = { night: 0.17, dusk: 0.25, dawn: 0.36, day: 0.38 }[time];
  return {
    time,
    space,
    random,
    between: (from, to) => from + (to - from) * random(),
    ink,
    paper,
    sky,
    sun: dark
      ? withLight(paper, 0.96)
      : withLight(
          mix(colours.accent, paper, time === 'day' ? 0.7 : 0.35),
          time === 'dusk' ? 0.88 : 0.97,
        ),
    lamp: withLight(mix(colours.accent, paper, 0.4), 0.86),
    dark,
    colours,
    land: (near, hue = colours.secondary) => {
      const close = withLight(mix(hue, ink, 0.3), floor + (dark ? 0.08 : 0.12) * (1 - near));
      return mix(sky.low, close, 0.22 + 0.78 * near);
    },
    calm: (x) =>
      space === 'left'
        ? 1 - smooth(W * 0.32, W * 0.6, x)
        : space === 'right'
          ? smooth(W * 0.4, W * 0.68, x)
          : 1 - Math.abs(smooth(W * 0.16, W * 0.84, x) - 0.5) * 2,
  };
}

/** The sky with its sun or moon, its stars or clouds, and birds by day. */
export function paintSky(p: Paint, horizon: number, sun = true): Shape[] {
  const { width, height } = sizes.backdrop;
  const sunX = { left: W * 0.72, center: W * 0.5, right: W * 0.28 }[p.space];
  const low = p.time === 'dawn' || p.time === 'dusk';
  const sunY = low ? horizon - 90 : p.dark ? 210 : 230;
  const sunR = low ? 120 : p.dark ? 74 : 86;
  const shapes: Shape[] = [
    {
      d: rect(0, 0, width, height),
      fill: {
        type: 'linear',
        y1: 0,
        y2: horizon + 60,
        stops: [
          { at: 0, color: p.sky.top },
          { at: 0.58, color: p.sky.middle },
          { at: 1, color: p.sky.low },
        ],
      },
    },
  ];
  if (p.dark)
    for (let index = 0; index < 150; index += 1)
      shapes.push({
        d: circle(
          p.between(0, W),
          p.between(0, horizon * 0.86),
          p.between(0.8, index % 14 ? 2 : 3.6),
        ),
        fill: p.paper,
        opacity: p.between(0.35, 0.95),
      });
  if (!sun) return shapes;
  shapes.push(glow(sunX, sunY, sunR * 6.5, p.sun, 0.4), glow(sunX, sunY, sunR * 3, p.sun, 0.5), {
    d: circle(sunX, sunY, sunR),
    fill: p.sun,
    opacity: p.dark ? 0.96 : 0.92,
  });
  if (p.dark)
    for (const [dx, dy, r] of [
      [-22, -12, 15],
      [20, 18, 21],
      [14, -30, 9],
    ] as const)
      shapes.push({
        d: circle(sunX + dx, sunY + dy, r),
        fill: mix(p.sun, p.sky.middle, 0.25),
        opacity: 0.6,
      });
  const clouds = p.dark ? 3 : 6;
  for (let index = 0; index < clouds; index += 1)
    shapes.push(cloud(p, p.between(-60, W), p.between(90, horizon * 0.62), p.between(0.7, 1.7)));
  if (!p.dark)
    for (let index = 0; index < 7; index += 1)
      shapes.push(
        bird(
          sunX + p.between(-420, 420),
          p.between(150, horizon * 0.6),
          p.between(9, 19),
          p.land(0.7),
        ),
      );
  return shapes;
}

/** A flat-bottomed cloud of a few puffs, lighter on top. */
export function cloud(p: Paint, x: number, y: number, scale: number): Shape {
  const light = p.dark ? mix(p.sky.middle, p.sky.low, 0.35) : mix(p.sky.low, p.paper, 0.6);
  const puffs = [
    [0, 0, 120, 26],
    [60, -26, 64, 42],
    [128, -12, 78, 34],
    [190, 2, 92, 22],
  ] as const;
  return {
    d: puffs
      .map(([dx, dy, rx, ry]) => ellipse(x + dx * scale, y + dy * scale, rx * scale, ry * scale))
      .join(''),
    fill: {
      type: 'linear',
      y1: y - 60 * scale,
      y2: y + 34 * scale,
      stops: [
        { at: 0, color: light, opacity: p.dark ? 0.22 : 0.85 },
        { at: 1, color: light, opacity: p.dark ? 0.05 : 0.25 },
      ],
    },
  };
}

export function bird(x: number, y: number, size: number, fill: Hex): Shape {
  const s = size;
  return {
    d: `M${x - s} ${y - s * 0.5}Q${x - s * 0.4} ${y - s * 0.6} ${x} ${y}Q${x + s * 0.4} ${y - s * 0.6} ${x + s} ${y - s * 0.5}Q${x + s * 0.4} ${y - s * 0.3} ${x} ${y + s * 0.3}Q${x - s * 0.4} ${y - s * 0.3} ${x - s} ${y - s * 0.5}Z`,
    fill,
    opacity: 0.7,
  };
}

/** The line of a ridge: a few slow waves and some quick ones, lower where the words stand. */
export function ridge(
  p: Paint,
  base: number,
  swell: number,
  {
    waves = 1.4,
    rough = 0.18,
    drop = 0.5,
    step = 40,
  }: {
    waves?: number;
    rough?: number;
    drop?: number;
    step?: number;
  } = {},
): Point[] {
  const parts = [1, 2.1, 3.7, 7.3].map((many, index) => ({
    many: many * waves,
    at: p.between(0, Math.PI * 2),
    tall: [1, 0.5, rough * 1.4, rough * 0.7][index]!,
  }));
  const points: Point[] = [];
  for (let x = -step; x <= W + step; x += step) {
    const wave = parts.reduce(
      (sum, part) => sum + Math.sin((x / W) * Math.PI * 2 * part.many + part.at) * part.tall,
      0,
    );
    const calm = p.calm(x);
    points.push({
      x,
      y: base - swell * (wave * 0.5 + 0.35) * (1 - calm * drop) + swell * calm * 0.2,
    });
  }
  return points;
}

/** The height of a line at x. */
export function heightAt(points: readonly Point[], x: number): number {
  const index = points.findIndex((point) => point.x >= x);
  if (index <= 0) return points[Math.max(0, index)]!.y;
  const [a, b] = [points[index - 1]!, points[index]!];
  return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
}

/** Land under a ridge: misty at its foot, with light along its edge. */
export function hill(
  p: Paint,
  points: readonly Point[],
  near: number,
  height: number,
  hue?: Hex,
): Shape[] {
  const color = p.land(near, hue);
  const top = Math.min(...points.map((point) => point.y));
  return [
    {
      d: under(softLine(points), W, height),
      fill: {
        type: 'linear',
        y1: top,
        y2: Math.min(height, top + 420),
        stops: [
          { at: 0, color },
          { at: 1, color: mix(color, p.sky.low, near < 0.8 ? 0.38 * (1 - near) + 0.06 : 0.02) },
        ],
      },
    },
    {
      d: ribbon(points, 5 + near * 5),
      fill: mix(color, p.sun, 0.45),
      opacity: p.dark ? 0.22 : 0.4,
    },
  ];
}

/** A band of mist across a layer. */
export function mist(p: Paint, y: number, tall: number, opacity = 0.5): Shape {
  const stops = [
    { at: 0, color: p.sky.low, opacity: 0 },
    { at: 0.55, color: p.sky.low, opacity },
    { at: 1, color: p.sky.low, opacity: 0 },
  ];
  return { d: rect(0, y, W, tall), fill: { type: 'linear', y1: y, y2: y + tall, stops } };
}

export function roundTree(
  p: Paint,
  x: number,
  y: number,
  h: number,
  near: number,
  hue?: Hex,
): Shape[] {
  const leaf = p.land(near, hue);
  return [
    { d: rect(x - h * 0.035, y - h * 0.45, h * 0.07, h * 0.47), fill: mix(leaf, p.ink, 0.4) },
    { d: ellipse(x, y - h * 0.66, h * 0.27, h * 0.34), fill: leaf },
    { d: ellipse(x - h * 0.17, y - h * 0.5, h * 0.2, h * 0.2), fill: leaf },
    { d: ellipse(x + h * 0.18, y - h * 0.48, h * 0.2, h * 0.19), fill: leaf },
    {
      d: ellipse(x - h * 0.08, y - h * 0.76, h * 0.12, h * 0.14),
      fill: mix(leaf, p.sun, 0.3),
      opacity: p.dark ? 0.3 : 0.6,
    },
  ];
}

export function cypress(p: Paint, x: number, y: number, h: number, near: number): Shape[] {
  const leaf = p.land(near);
  return [
    {
      d: `M${x} ${y - h}C${x + h * 0.2} ${y - h * 0.55} ${x + h * 0.15} ${y - h * 0.1} ${x} ${y}C${x - h * 0.15} ${y - h * 0.1} ${x - h * 0.2} ${y - h * 0.55} ${x} ${y - h}Z`,
      fill: leaf,
    },
    {
      d: `M${x} ${y - h}C${x - h * 0.03} ${y - h * 0.55} ${x - h * 0.05} ${y - h * 0.15} ${x - h * 0.03} ${y - h * 0.06}C${x - h * 0.14} ${y - h * 0.15} ${x - h * 0.18} ${y - h * 0.55} ${x} ${y - h}Z`,
      fill: mix(leaf, p.sun, 0.25),
      opacity: p.dark ? 0.25 : 0.55,
    },
  ];
}

export function pine(p: Paint, x: number, y: number, h: number, near: number, hue?: Hex): Shape[] {
  const leaf = p.land(near, hue);
  const shapes: Shape[] = [
    { d: rect(x - h * 0.03, y - h * 0.16, h * 0.06, h * 0.18), fill: mix(leaf, p.ink, 0.45) },
  ];
  for (let tier = 0; tier < 4; tier += 1) {
    const bottom = y - h * (0.1 + tier * 0.2);
    const wide = h * (0.27 - tier * 0.05);
    const top = bottom - h * 0.34;
    shapes.push({
      d: `M${x} ${top}Q${x + wide * 0.45} ${bottom - h * 0.12} ${x + wide} ${bottom}Q${x} ${bottom + h * 0.045} ${x - wide} ${bottom}Q${x - wide * 0.45} ${bottom - h * 0.12} ${x} ${top}Z`,
      fill: leaf,
    });
    shapes.push({
      d: `M${x} ${top}Q${x - wide * 0.45} ${bottom - h * 0.12} ${x - wide} ${bottom}Q${x - wide * 0.5} ${bottom + h * 0.02} ${x - wide * 0.25} ${bottom + h * 0.02}Q${x - wide * 0.2} ${bottom - h * 0.15} ${x} ${top}Z`,
      fill: mix(leaf, p.sun, 0.22),
      opacity: p.dark ? 0.25 : 0.5,
    });
  }
  return shapes;
}

/** A tuft of grass: a fan of blades. */
export function grass(p: Paint, x: number, y: number, h: number, fill: Hex): Shape {
  let d = '';
  for (let blade = -3; blade <= 3; blade += 1) {
    const lean = blade * h * 0.16 + p.between(-4, 4);
    const tall = h * (1 - Math.abs(blade) * 0.13) * p.between(0.8, 1.1);
    const root = x + blade * h * 0.05;
    d += `M${root - 3} ${y}Q${root + lean * 0.3} ${y - tall * 0.6} ${root + lean} ${y - tall}Q${root + lean * 0.45} ${y - tall * 0.5} ${root + 3} ${y}Z`;
  }
  return { d, fill };
}

export function flower(p: Paint, x: number, y: number, h: number, petal: Hex): Shape[] {
  const stem = p.land(0.9);
  const shapes: Shape[] = [{ d: rect(x - 1.5, y - h, 3, h), fill: stem }];
  for (let at = 0; at < 5; at += 1) {
    const angle = (at / 5) * Math.PI * 2 - Math.PI / 2;
    shapes.push({
      d: circle(x + Math.cos(angle) * h * 0.13, y - h + Math.sin(angle) * h * 0.13, h * 0.11),
      fill: petal,
    });
  }
  shapes.push({ d: circle(x, y - h, h * 0.08), fill: p.lamp });
  return shapes;
}

/** The grass at the feet: a near hill with tufts and flowers. */
export function meadow(p: Paint, flowers: boolean): Shape[] {
  const { height } = sizes.foreground;
  const line = ridge(p, height * 0.62, 70, { waves: 1, drop: 0.2 });
  const color = p.land(1);
  const shapes = hill(p, line, 1, height);
  for (let index = 0; index < 46; index += 1) {
    const x = p.between(0, W);
    const y = heightAt(line, x) + p.between(0, 90);
    shapes.push(grass(p, x, y + 10, p.between(34, 78), mix(color, p.sun, p.between(0.02, 0.2))));
    if (flowers && index % 2 === 0)
      shapes.push(
        ...flower(
          p,
          x + 16,
          y + 10,
          p.between(36, 66),
          [p.colours.accent, p.colours.primary, p.paper][index % 3]!,
        ),
      );
  }
  return shapes;
}

/** A soft light around a lamp or a window. */
export function glow(x: number, y: number, r: number, color: Hex, opacity = 0.5): Shape {
  const fill: Fill = {
    type: 'radial',
    x,
    y,
    r,
    stops: [
      { at: 0, color, opacity },
      { at: 1, color, opacity: 0 },
    ],
  };
  return { d: circle(x, y, r), fill };
}

export { circle, ellipse, polygon, rect };
