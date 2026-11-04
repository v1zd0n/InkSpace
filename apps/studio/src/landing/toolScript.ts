/**
 * The lettering of the start page: the tools on the desk write the name of the studio and go back
 * to their places. In the units of the picture of the desk (a stage 1000 × 640) and in seconds
 * from when the page opens:
 *
 * - the lamp turns to the name and lights it;
 * - the coral pencil rules two guide lines and lies down again;
 * - the blue pencil sketches "Sketchy" in one hand, its tip on the line it leaves, and is
 *   sharpened before it lies down;
 * - the fine brush follows it and inks the letters, from the dark coral of the titles to
 *   tangerine;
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

/** The lines of the name, drawn as a hand would: the S, the rest in one stroke, the bar of the t. */
export const strokes = {
  s: 'M 197.6 182 C 204 150 158.4 138 134 160 C 109.6 182 119.6 212 149.6 232 C 183.2 254 195.2 284 173.6 312 C 149.6 342 97.2 344 80.4 318 C 71.2 304 84 290 98.8 296',
  rest: 'M 207.4 318 C 228 300 266 250 284 200 C 297 165 294.8 146 282.4 148 C 268 150 261 175 256 210 L 236 330 C 244 300 262.4 268 292.4 258 C 316 250 320.4 268 302 280 C 288.4 288 270 290 266.4 288 C 286.8 296 294.4 318 300.8 326 C 305.6 332 317.2 334 330.8 326 C 353.2 314 378.8 296 382.8 276 C 386.8 256 361.2 254 348.8 276 C 336 300 342 330 367.6 332 C 381.4 333 392.8 326 404.8 316 C 419.2 304 436 270 454 210 C 455.2 214 442 260 430 300 C 421.8 326 439.2 334 464.4 318 C 482 300 498 270 520.4 258 C 536 250 546.8 256 540.8 266 C 535.6 252 509.6 252 498 280 C 486.8 306 497.2 334 524 330 C 536.4 328 547.6 322 557.2 314 C 572 300 600 250 616 200 C 626.4 168 624.4 148 612 150 C 597.6 152 592 180 585.2 214 L 560 330 C 570 290 592.4 258 614.8 256 C 635.2 254 637.6 272 628.8 296 C 620.4 318 621.2 334 640 330 C 650.4 328 660 320 667.6 312 C 678.8 296 688 270 690.8 256 C 684 290 673.6 322 690 330 C 706.8 336 726.4 318 735.6 292 L 746.8 256 C 740 300 724 360 710 400 C 696.8 436 666.8 446 660.4 428 C 654 410 689.2 384 732.4 368 C 797.2 344 878.8 336 936 350',
  bar: 'M 419.2 254 C 435.8 251 456.2 249 474 250',
} as const;

export type StrokeName = keyof typeof strokes;

/** The guide lines of a letterer: the baseline and the top of the small letters. */
export const guides = { from: 56, to: 952, baseline: 330, small: 250 } as const;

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
export const highlight = 'M 112 374 C 260 362 470 382 640 366';

/** Where the blue pencil is sharpened: in the side of the sharpener, and in and out of it. */
const sharpening = { at: { x: 845, y: 668 }, angle: 10 } as const;
const twist = `M 845 668 L 830 668 L 845 668 L 830 668 L 845 668`;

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
    { kind: 'travel', to: ends(strokes.s).start, start: 0.7, end: 1.1 },
    { kind: 'draw', line: 'sketch', path: strokes.s, start: 1.1, end: 1.55 },
    { kind: 'travel', to: ends(strokes.rest).start, start: 1.55, end: 1.65 },
    { kind: 'draw', line: 'sketch', path: strokes.rest, start: 1.65, end: 2.75 },
    { kind: 'travel', to: ends(strokes.bar).start, start: 2.75, end: 2.83 },
    { kind: 'draw', line: 'sketch', path: strokes.bar, start: 2.83, end: 2.93 },
    {
      kind: 'travel',
      to: sharpening.at,
      start: 2.93,
      end: 3.3,
      angle: sharpening.angle,
    },
    { kind: 'draw', line: 'rub', path: twist, start: 3.3, end: 3.65, angle: sharpening.angle },
    { kind: 'travel', to: 'rest', start: 3.65, end: 4.0 },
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
    { kind: 'travel', to: ends(strokes.s).start, start: 1.6, end: 2.0 },
    { kind: 'draw', line: 'ink', path: strokes.s, start: 2.0, end: 2.4 },
    { kind: 'travel', to: ends(strokes.rest).start, start: 2.4, end: 2.5 },
    { kind: 'draw', line: 'ink', path: strokes.rest, start: 2.5, end: 3.55 },
    { kind: 'travel', to: ends(strokes.bar).start, start: 3.55, end: 3.62 },
    { kind: 'draw', line: 'ink', path: strokes.bar, start: 3.62, end: 3.72 },
    { kind: 'travel', to: 'rest', start: 3.72, end: 4.2 },
  ],
  eraser: [
    { kind: 'travel', to: ends(rubbing).start, start: 3.4, end: 3.75 },
    { kind: 'draw', line: 'rub', path: rubbing, start: 3.75, end: 4.45 },
    { kind: 'travel', to: 'rest', start: 4.45, end: 4.85 },
  ],
};

/** The lamp turns to the name for the time the tools work, and back. */
export const lamp = { start: 0, end: 4.9 } as const;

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
