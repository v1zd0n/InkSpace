import type { Point } from '../geometry.js';
import {
  checkPaths,
  circlePaths,
  crossPaths,
  hamburgerPaths,
  linePaths,
  rectanglePaths,
  trianglePaths,
  zigzagPaths,
} from '../synthetic.js';
import type { Box } from '../types.js';
import { type CloudPoint, toCloud } from './dollarP.js';

/** The shapes the recognizer knows. */
export const primitiveKinds = [
  'rectangle',
  'circle',
  'line',
  'triangle',
  'x',
  'zigzag',
  'check',
  'hamburger',
] as const;
export type PrimitiveKind = (typeof primitiveKinds)[number];

/** One example of a shape, as a $P cloud. */
export interface Template {
  kind: PrimitiveKind;
  cloud: CloudPoint[];
}

export function makeTemplate(
  kind: PrimitiveKind,
  strokes: readonly (readonly Point[])[],
): Template {
  return { kind, cloud: toCloud(strokes) };
}

const box = (width: number, height: number): Box => ({ x: 0, y: 0, width, height });

/**
 * Starting templates, drawn by the program itself: each shape in the proportions people use
 * (a square image and a wide navigation bar are both rectangles; $P keeps proportions, so it
 * needs both). The template recorder in the studio (dev only) adds real drawings to these.
 */
export function defaultTemplates(): Template[] {
  const templates: Template[] = [];
  const add = (kind: PrimitiveKind, paths: Point[][]) => templates.push(makeTemplate(kind, paths));

  for (const [width, height] of [
    [100, 100],
    [200, 100],
    [400, 100],
    [800, 100],
    [100, 200],
    [300, 200],
  ] as const) {
    add('rectangle', rectanglePaths(box(width, height)));
  }
  for (const [width, height] of [
    [100, 100],
    [160, 100],
    [100, 160],
  ] as const) {
    add('circle', circlePaths(box(width, height)));
  }
  add('line', linePaths({ x: 0, y: 0 }, { x: 300, y: 0 }));
  add('line', linePaths({ x: 0, y: 0 }, { x: 0, y: 300 }));
  add('line', linePaths({ x: 0, y: 0 }, { x: 300, y: 40 }));
  add('triangle', trianglePaths(box(100, 110)));
  add('triangle', trianglePaths(box(140, 100)));
  add('triangle', [
    [
      { x: 50, y: 0 },
      { x: 100, y: 90 },
      { x: 0, y: 90 },
      { x: 50, y: 0 },
    ],
  ]);
  add('x', crossPaths(box(100, 100)));
  add('x', crossPaths(box(200, 100)));
  add('x', crossPaths(box(100, 180)));
  for (const [width, height, teeth] of [
    [300, 30, 10],
    [200, 40, 6],
    [400, 24, 16],
  ] as const) {
    add('zigzag', zigzagPaths(box(width, height), teeth));
  }
  add('check', checkPaths(box(100, 80)));
  add('check', checkPaths(box(80, 100)));
  add('hamburger', hamburgerPaths(box(60, 40)));
  add('hamburger', hamburgerPaths(box(100, 50)));
  return templates;
}
