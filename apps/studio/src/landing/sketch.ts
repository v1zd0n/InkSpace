/**
 * One web page sketched by hand, as the studio's sketch language has it: a short thick line for a
 * heading, a box with an X for a picture, zigzags for text, a small box for a button. In a page of
 * 300 × 400, each stroke in the order a hand draws it.
 */
export interface SketchStroke {
  kind: 'heading' | 'image' | 'text' | 'button';
  d: string;
  thick?: boolean;
}

const zigzag = (x: number, y: number, teeth: number) =>
  `M${x} ${y}${' l11 -8 l11 8'.repeat(teeth)}`;

export const sketchStrokes: readonly SketchStroke[] = [
  { kind: 'heading', d: 'M34 58 C90 53 160 61 214 55', thick: true },
  { kind: 'image', d: 'M34 88 L266 86 L268 204 L36 207 Z' },
  { kind: 'image', d: 'M42 95 L258 198' },
  { kind: 'image', d: 'M258 94 L44 199' },
  { kind: 'text', d: zigzag(34, 246, 10) },
  { kind: 'text', d: zigzag(34, 274, 7) },
  { kind: 'button', d: 'M34 314 L146 312 L148 350 L33 352 Z' },
];
