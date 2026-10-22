/**
 * One web page sketched by hand, as the studio's sketch language has it: a short thick line for a
 * heading, a box with an X for a picture, zigzags for text, a small box for a button. In a page of
 * 300 × 400; each stroke in the order a hand draws it, with when it starts and how long it takes
 * (seconds), so a pencil can follow it.
 */
export interface SketchStroke {
  kind: 'heading' | 'image' | 'text' | 'button';
  d: string;
  /** Where the stroke starts, for the pencil to move there. */
  from: readonly [number, number];
  start: number;
  duration: number;
  thick?: boolean;
}

const zigzag = (x: number, y: number, teeth: number) =>
  `M${x} ${y}${' l11 -8 l11 8'.repeat(teeth)}`;

export const sketchStrokes: readonly SketchStroke[] = [
  {
    kind: 'heading',
    d: 'M34 58 C90 53 160 61 214 55',
    from: [34, 58],
    start: 1.5,
    duration: 0.55,
    thick: true,
  },
  {
    kind: 'image',
    d: 'M34 88 L266 86 L268 204 L36 207 Z',
    from: [34, 88],
    start: 2.15,
    duration: 0.9,
  },
  { kind: 'image', d: 'M42 95 L258 198', from: [42, 95], start: 3.15, duration: 0.35 },
  { kind: 'image', d: 'M258 94 L44 199', from: [258, 94], start: 3.55, duration: 0.35 },
  { kind: 'text', d: zigzag(34, 246, 10), from: [34, 246], start: 4.0, duration: 0.6 },
  { kind: 'text', d: zigzag(34, 274, 7), from: [34, 274], start: 4.7, duration: 0.45 },
  {
    kind: 'button',
    d: 'M34 314 L146 312 L148 350 L33 352 Z',
    from: [34, 314],
    start: 5.25,
    duration: 0.6,
  },
];

/** Where the pencil rests once the page is drawn. */
export const pencilRest: readonly [number, number] = [248, 352];

/** When the whole sketch is drawn. */
export const sketchDone = Math.max(
  ...sketchStrokes.map((stroke) => stroke.start + stroke.duration),
);

/** The labels the studio puts on what it recognized, where they stand on the page. */
export const sketchLabels = [
  { kind: 'heading', x: 222, y: 60 },
  { kind: 'image', x: 150, y: 80 },
  { kind: 'text', x: 210, y: 268 },
  { kind: 'button', x: 158, y: 340 },
] as const;
