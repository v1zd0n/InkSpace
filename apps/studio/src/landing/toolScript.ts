/**
 * The lettering of the start page: the tools on the desk write the name of the studio and go back
 * to their places. In the units of the picture of the desk (a stage 1000 × 640) and in seconds
 * from when the page opens:
 *
 * - the lamp turns to the name and lights it;
 * - the coral pencil rules two guide lines and lies down again;
 * - the blue pencil sketches the axes of the letters of "InkSpace", its tip on the line it leaves,
 *   and is sharpened before it lies down;
 * - the fine brush follows it, and where it passes the letters show, in the type and the dark
 *   coral of the titles;
 * - the flat brush lays a broad gold stroke under them;
 * - the tangerine pencil draws the stars of the titles round the name;
 * - the eraser rubs the guide lines out.
 *
 * Everything is over in under five seconds. The page draws the lines and moves the tools along
 * the same paths on the same clock (SVG animations), so a tip is always where its line ends.
 */

export const stage = { width: 1000, height: 640 } as const;

export interface Point {
  x: number;
  y: number;
}

/**
 * The name, in the type of the logo and the titles (Unbounded, its boldest): where its middle and
 * its baseline are, and its size. Its own width is about 875.
 */
export const word = { text: 'InkSpace', x: 500, baseline: 330, size: 150 } as const;

/**
 * The axes of its letters, one stroke each, in the order a hand would draw them: the I; the stem
 * and the arch of the n; the stem, the arm and the leg of the k; the S; the stem and the bowl of
 * the p; the a (its stem, round the bowl, down again); the c; the e. The pencil sketches them, and
 * the brush goes along them, showing the letters where it passes.
 */
export const axes: readonly string[] = [
  'M 90 218 L 90 330',
  'M 141 244 L 141 330',
  'M 141 290 C 141 266 156 257 176 257 C 198 257 211 268 211 290 L 211 330',
  'M 257 215 L 257 330',
  'M 327 246 L 262 294',
  'M 284 280 L 330 330',
  'M 446 244 C 438 232 424 228 408 228 C 384 228 367 238 367 252 C 367 268 386 272 408 273 C 432 274 450 282 450 298 C 450 312 432 319 408 319 C 388 319 372 313 366 300',
  'M 494 244 L 494 355',
  'M 494 270 C 500 260 514 256 532 256 C 556 256 571 270 571 287 C 571 304 556 318 532 318 C 514 318 500 312 494 302',
  'M 693 244 L 693 287 C 693 268 674 256 652 256 C 628 256 612 270 612 287 C 612 304 628 318 652 318 C 674 318 693 306 693 300 L 693 330',
  'M 807 270 C 798 260 786 254 771 254 C 748 254 734 268 734 287 C 734 306 748 320 771 320 C 786 320 798 314 807 302',
  'M 848 288 L 915 288 C 915 266 900 253 881 253 C 860 253 844 268 844 287 C 844 306 860 319 881 319 C 897 319 910 314 920 304',
];

/** The guide lines of a letterer: the baseline and the top of the small letters. */
export const guides = { from: 56, to: 952, baseline: word.baseline, small: 244 } as const;

/** How long a path is, near enough (its curves walked in short straight steps). */
export function pathLength(path: string): number {
  const parts = path.match(/[MLC][^MLC]*/g) ?? [];
  let length = 0;
  let at: Point = { x: 0, y: 0 };
  for (const part of parts) {
    const numbers = part.slice(1).trim().split(/\s+/).map(Number);
    if (part[0] === 'M') {
      at = { x: numbers[0]!, y: numbers[1]! };
    } else if (part[0] === 'L') {
      const to = { x: numbers[0]!, y: numbers[1]! };
      length += Math.hypot(to.x - at.x, to.y - at.y);
      at = to;
    } else {
      const [x1, y1, x2, y2, x, y] = numbers as [number, number, number, number, number, number];
      let last = at;
      for (let step = 1; step <= 16; step += 1) {
        const t = step / 16;
        const u = 1 - t;
        const point = {
          x: u * u * u * at.x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x,
          y: u * u * u * at.y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y,
        };
        length += Math.hypot(point.x - last.x, point.y - last.y);
        last = point;
      }
      at = { x, y };
    }
  }
  return length;
}

/** Where a path starts and ends (its first and its last point). */
export function ends(path: string): { start: Point; end: Point } {
  const numbers = path.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  return {
    start: { x: numbers[0]!, y: numbers[1]! },
    end: { x: numbers.at(-2)!, y: numbers.at(-1)! },
  };
}

/** A path moved by `dx`, `dy` (every command of it absolute, its numbers in x y pairs). */
export function shiftPath(path: string, dx: number, dy: number): string {
  let index = 0;
  return path.replace(/-?\d+(?:\.\d+)?/g, (number) => {
    const moved = Number(number) + (index % 2 === 0 ? dx : dy);
    index += 1;
    return String(Math.round(moved * 10) / 10);
  });
}

export type ToolName =
  | 'coralPencil'
  | 'bluePencil'
  | 'tangerinePencil'
  | 'brush'
  | 'paintBrush'
  | 'eraser'
  | 'sharpener';

export interface Tool {
  /** Its picture, its size there in px, and where its tip is in it. */
  picture: { width: number; height: number; tip: Point };
  /** How wide it lies on the stage. */
  width: number;
  /** Where the middle of its picture lies on the desk, and how it is turned (degrees). */
  rest: Point & { angle: number };
  /** How it is turned while it works. */
  working: number;
}

/**
 * The tools, where they lie on the desk (where the page laid their pictures before) and how they
 * are held. The pencils and the brush are held with the tip down and to the left.
 */
export const tools: Record<ToolName, Tool> = {
  coralPencil: {
    picture: { width: 347, height: 61, tip: { x: 326, y: 29 } },
    width: 378,
    rest: { x: 59, y: 697, angle: -28 },
    working: 135,
  },
  bluePencil: {
    picture: { width: 347, height: 62, tip: { x: 325, y: 30 } },
    width: 336,
    rest: { x: 408, y: 738, angle: 5 },
    working: 135,
  },
  brush: {
    picture: { width: 504, height: 520, tip: { x: 473, y: 32 } },
    width: 230,
    rest: { x: 905, y: 500, angle: 0 },
    working: 181,
  },
  eraser: {
    picture: { width: 126, height: 61, tip: { x: 63, y: 30 } },
    width: 105,
    rest: { x: 688, y: 717, angle: -14 },
    working: -6,
  },
  tangerinePencil: {
    picture: { width: 347, height: 62, tip: { x: 326, y: 30 } },
    width: 300,
    rest: { x: 360, y: 52, angle: -4 },
    working: 135,
  },
  paintBrush: {
    picture: { width: 492, height: 481, tip: { x: 404, y: 110 } },
    width: 170,
    rest: { x: 560, y: 30, angle: 0 },
    working: 177,
  },
  sharpener: {
    picture: { width: 148, height: 95, tip: { x: 74, y: 47 } },
    width: 126,
    rest: { x: 897, y: 677, angle: 10 },
    working: 10,
  },
};

/** Where the tip of a tool is while it lies on the desk. */
export function restingTip(tool: Tool): Point {
  const scale = tool.width / tool.picture.width;
  const x = (tool.picture.tip.x - tool.picture.width / 2) * scale;
  const y = (tool.picture.tip.y - tool.picture.height / 2) * scale;
  const turn = (tool.rest.angle * Math.PI) / 180;
  return {
    x: tool.rest.x + x * Math.cos(turn) - y * Math.sin(turn),
    y: tool.rest.y + x * Math.sin(turn) + y * Math.cos(turn),
  };
}

/**
 * A move of a tool: through the air to a point, or along a path on the desk – drawing a guide
 * line, the sketch or the ink, or rubbing (the eraser).
 */
export type Step =
  | { kind: 'travel'; to: Point | 'rest'; start: number; end: number; angle?: number }
  | {
      kind: 'draw';
      path: string;
      line: 'guide' | 'sketch' | 'ink' | 'highlight' | 'star' | 'rub';
      start: number;
      end: number;
      /** How the tool is turned for it, if not as it works (`Tool.working`). */
      angle?: number;
    };

const line = (from: Point, to: Point) => `M ${from.x} ${from.y} L ${to.x} ${to.y}`;

/** The rubbing of the eraser, to and fro over the guide lines from left to right. */
export const rubbing = (() => {
  let path = `M ${guides.from} 290`;
  for (let x = guides.from + 32, up = true; x <= guides.to; x += 32, up = !up) {
    path += ` L ${x} ${up ? guides.small + 10 : guides.baseline - 10}`;
  }
  return path;
})();

/** A four-pointed star like the ones round the kickers of the chapters, as a closed line. */
export function starPath(x: number, y: number, size: number): string {
  const corner = size * 0.24;
  const points: [number, number][] = [
    [0, -size],
    [corner, -corner],
    [size, 0],
    [corner, corner],
    [0, size],
    [-corner, corner],
    [-size, 0],
    [-corner, -corner],
    [0, -size],
  ];
  return points
    .map(([dx, dy], index) => `${index === 0 ? 'M' : 'L'} ${x + dx} ${y + dy}`)
    .join(' ');
}

/** The stars round the finished name. */
export const stars = [
  starPath(58, 150, 26),
  starPath(690, 118, 18),
  starPath(976, 296, 22),
] as const;

/** The broad gold stroke of the flat brush under the name, like the stroke under the titles. */
export const highlight = 'M 92 374 C 300 362 560 382 790 366';

/** Where the blue pencil is sharpened: in the side of the sharpener, and in and out of it. */
const sharpening = { at: { x: 845, y: 668 }, angle: 10 } as const;
const twist = `M 845 668 L 830 668 L 845 668 L 830 668 L 845 668`;

/**
 * A tool going along `paths` one after another between `start` and `end` (seconds): a short hop
 * through the air to each next one, and along each in a time as long as it is.
 */
export function trace(
  paths: readonly string[],
  line: 'sketch' | 'ink',
  start: number,
  end: number,
  hop = 0.05,
): Step[] {
  const lengths = paths.map(pathLength);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const drawing = end - start - hop * (paths.length - 1);
  const steps: Step[] = [];
  let at = start;
  paths.forEach((path, index) => {
    if (index > 0) {
      steps.push({ kind: 'travel', to: ends(path).start, start: at, end: at + hop });
      at += hop;
    }
    const until = index === paths.length - 1 ? end : at + (drawing * lengths[index]!) / total;
    steps.push({ kind: 'draw', line, path, start: at, end: until });
    at = until;
  });
  return steps;
}

/** What each tool does, when. */
export const script: Record<Exclude<ToolName, 'sharpener'>, readonly Step[]> = {
  coralPencil: [
    { kind: 'travel', to: { x: guides.from, y: guides.baseline }, start: 0.25, end: 0.65 },
    {
      kind: 'draw',
      line: 'guide',
      path: line({ x: guides.from, y: guides.baseline }, { x: guides.to, y: guides.baseline }),
      start: 0.65,
      end: 1.05,
    },
    { kind: 'travel', to: { x: guides.to, y: guides.small }, start: 1.05, end: 1.13 },
    {
      kind: 'draw',
      line: 'guide',
      path: line({ x: guides.to, y: guides.small }, { x: guides.from, y: guides.small }),
      start: 1.13,
      end: 1.5,
    },
    { kind: 'travel', to: 'rest', start: 1.5, end: 1.95 },
  ],
  bluePencil: [
    { kind: 'travel', to: ends(axes[0]!).start, start: 0.7, end: 1.1 },
    ...trace(axes, 'sketch', 1.1, 2.85),
    {
      kind: 'travel',
      to: sharpening.at,
      start: 2.85,
      end: 3.2,
      angle: sharpening.angle,
    },
    { kind: 'draw', line: 'rub', path: twist, start: 3.2, end: 3.55, angle: sharpening.angle },
    { kind: 'travel', to: 'rest', start: 3.55, end: 3.9 },
  ],
  paintBrush: [
    { kind: 'travel', to: ends(highlight).start, start: 2.75, end: 3.1 },
    { kind: 'draw', line: 'highlight', path: highlight, start: 3.1, end: 3.8 },
    { kind: 'travel', to: 'rest', start: 3.8, end: 4.25 },
  ],
  tangerinePencil: [
    { kind: 'travel', to: ends(stars[0]).start, start: 3.4, end: 3.7 },
    { kind: 'draw', line: 'star', path: stars[0], start: 3.7, end: 3.9 },
    { kind: 'travel', to: ends(stars[1]).start, start: 3.9, end: 4.0 },
    { kind: 'draw', line: 'star', path: stars[1], start: 4.0, end: 4.15 },
    { kind: 'travel', to: ends(stars[2]).start, start: 4.15, end: 4.3 },
    { kind: 'draw', line: 'star', path: stars[2], start: 4.3, end: 4.48 },
    { kind: 'travel', to: 'rest', start: 4.48, end: 4.9 },
  ],
  brush: [
    { kind: 'travel', to: ends(axes[0]!).start, start: 1.6, end: 2.0 },
    ...trace(axes, 'ink', 2.0, 3.6),
    { kind: 'travel', to: 'rest', start: 3.6, end: 4.05 },
  ],
  eraser: [
    { kind: 'travel', to: ends(rubbing).start, start: 3.4, end: 3.75 },
    { kind: 'draw', line: 'rub', path: rubbing, start: 3.75, end: 4.45 },
    { kind: 'travel', to: 'rest', start: 4.45, end: 4.85 },
  ],
};

/** The lamp turns to the name for the time the tools work, and back. */
export const lamp = { start: 0, end: 4.9 } as const;

/** When the brush has gone along the last axis: from then on the whole name shows. */
export const inked = script.brush.filter((step) => step.kind === 'draw').at(-1)!.end;

/** When the eraser starts and stops rubbing out the guide lines. */
export const erasing = script.eraser[1]!;

/** When everything is back in its place. */
export const sceneDone = Math.max(
  lamp.end,
  ...Object.values(script).map((steps) => steps.at(-1)!.end),
);

/**
 * The moves of a tool as paths of its tip, from where it lies: each travel from where the last
 * move ended, each line along itself.
 */
export function movesOf(
  tool: Tool,
  steps: readonly Step[],
): { path: string; start: number; end: number; travel: boolean }[] {
  const home = restingTip(tool);
  let at = home;
  return steps.map((step) => {
    if (step.kind === 'travel') {
      const to = step.to === 'rest' ? home : step.to;
      const path = line(at, to);
      at = to;
      return { path, start: step.start, end: step.end, travel: true };
    }
    at = ends(step.path).end;
    return { path: step.path, start: step.start, end: step.end, travel: false };
  });
}

/**
 * How a tool is turned through its moves: as it lies, then at the end of each move as that move
 * holds it (home again: as it lies), with the share of the time from its first move when it is so.
 */
export function turnsOf(
  tool: Tool,
  steps: readonly Step[],
): { values: number[]; keyTimes: number[] } {
  const first = steps[0]!.start;
  const total = steps.at(-1)!.end - first;
  const values = [tool.rest.angle];
  const keyTimes = [0];
  for (const step of steps) {
    const home = step.kind === 'travel' && step.to === 'rest';
    values.push(home ? tool.rest.angle : (step.angle ?? tool.working));
    keyTimes.push(Math.round(((step.end - first) / total) * 1000) / 1000);
  }
  return { values, keyTimes };
}
