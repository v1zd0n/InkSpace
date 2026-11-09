/** A point of the loading drawing, in the units of its 240 × 170 sheet. */
export type SketchPoint = readonly [number, number];
/** One stroke of the pencil: the points it goes through without lifting. */
export type SketchStroke = readonly SketchPoint[];

const rect = (x: number, y: number, width: number, height: number): SketchStroke => [
  [x, y],
  [x + width, y],
  [x + width, y + height],
  [x, y + height],
  [x, y],
];

/** The little site the pencil sketches while the studio loads, stroke by stroke. */
export const loadingStrokes: readonly SketchStroke[] = [
  // The header, its name in handwriting and the menu.
  rect(20, 18, 200, 26),
  [
    [30, 31],
    [36, 27],
    [42, 35],
    [48, 27],
    [54, 35],
    [60, 27],
    [66, 31],
  ],
  [
    [196, 26],
    [210, 26],
  ],
  [
    [196, 31],
    [210, 31],
  ],
  [
    [196, 36],
    [210, 36],
  ],
  // A picture: a box with an X.
  rect(20, 56, 120, 76),
  [
    [20, 56],
    [140, 132],
  ],
  [
    [140, 56],
    [20, 132],
  ],
  // Text beside it, and a button.
  [
    [154, 62],
    [220, 62],
  ],
  [
    [154, 74],
    [212, 74],
  ],
  [
    [154, 86],
    [220, 86],
  ],
  [
    [154, 98],
    [198, 98],
  ],
  rect(154, 112, 56, 20),
  // The footer.
  [
    [20, 148],
    [220, 148],
  ],
];

const distance = ([ax, ay]: SketchPoint, [bx, by]: SketchPoint) => Math.hypot(bx - ax, by - ay);

/** The length of a stroke. */
export function strokeLength(stroke: SketchStroke): number {
  return stroke.slice(1).reduce((sum, point, index) => sum + distance(stroke[index]!, point), 0);
}

/** An SVG path through points. */
export function pathOf(points: readonly SketchPoint[]): string {
  return points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
}

const round = (value: number) => Math.round(value * 10_000) / 10_000;

export interface SketchTimeline {
  /** When each stroke starts and ends, as shares of the whole loop. */
  strokes: { start: number; end: number }[];
  /** The pencil's path: every stroke, and the lifted moves between them. */
  pencilPath: string;
  /** Where along its path the pencil is (`keyPoints`) at which time (`keyTimes`). */
  keyPoints: string;
  keyTimes: string;
}

/**
 * When each stroke is drawn and where the pencil is meanwhile, so the line appears right under
 * its tip: the drawing takes the share `drawn` of the loop, each stroke as long as it is, a move
 * with the pencil lifted between two strokes a `lifted` part of its length (it goes faster in the
 * air). Afterwards the pencil rests where it ended.
 */
export function sketchTimeline(
  strokes: readonly SketchStroke[],
  drawn: number,
  lifted = 0.35,
): SketchTimeline {
  const steps: { kind: 'draw' | 'lift'; length: number }[] = [];
  const points: SketchPoint[] = [];
  strokes.forEach((stroke, index) => {
    const previous = points.at(-1);
    const gap = previous && index > 0 ? distance(previous, stroke[0]!) : 0;
    if (gap > 0) steps.push({ kind: 'lift', length: gap });
    steps.push({ kind: 'draw', length: strokeLength(stroke) });
    points.push(...(previous && gap === 0 ? stroke.slice(1) : stroke));
  });
  const weight = (step: (typeof steps)[number]) =>
    step.kind === 'draw' ? step.length : step.length * lifted;
  const totalWeight = steps.reduce((sum, step) => sum + weight(step), 0) || 1;
  const totalLength = steps.reduce((sum, step) => sum + step.length, 0) || 1;

  const times = [0];
  const places = [0];
  const timeline: SketchTimeline['strokes'] = [];
  let time = 0;
  let place = 0;
  for (const step of steps) {
    const start = time;
    time += (weight(step) / totalWeight) * drawn;
    place += step.length / totalLength;
    if (step.kind === 'draw') timeline.push({ start: round(start), end: round(time) });
    times.push(round(time));
    places.push(round(place));
  }
  times.push(1);
  places.push(1);
  return {
    strokes: timeline,
    pencilPath: pathOf(points),
    keyPoints: places.join(';'),
    keyTimes: times.join(';'),
  };
}
