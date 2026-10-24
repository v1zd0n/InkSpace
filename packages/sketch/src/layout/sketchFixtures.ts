import type { Point } from '../geometry.js';
import {
  crossPaths,
  hamburgerPaths,
  handDrawn,
  linePaths,
  rectanglePaths,
  zigzagPaths,
} from '../synthetic.js';
import { emptySketch, type Sketch, type Stroke } from '../types.js';

/**
 * Sketches for the layout tests, drawn by the synthetic hand: every symbol a minute after the
 * previous one (so each is its own glyph), with a little shake.
 */

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

/** How the synthetic hand draws a fixture: how much it shakes, its seed and where it starts. */
export interface FixtureHand {
  noise?: number;
  seed?: number;
  /** Moves the whole drawing, like someone starting a little elsewhere on the sheet. */
  shift?: { x: number; y: number };
}

function draw(
  symbols: readonly Point[][][],
  { noise = 2, seed = 0, shift = { x: 0, y: 0 } }: FixtureHand = {},
): Stroke[] {
  return symbols.flatMap((paths, index) =>
    // A minute apart: even a long stroke drawn slowly ends before the next symbol starts.
    handDrawn(
      paths.map((path) => path.map((point) => ({ x: point.x + shift.x, y: point.y + shift.y }))),
      { noise, seed: seed + index + 1, start: 1_000_000 + index * 60_000 },
    ).map((stroke, part) => ({ ...stroke, id: `s${index}-${part}` })),
  );
}

const image = (x: number, y: number, width: number, height: number) => [
  rectanglePaths(box(x, y, width, height)),
  crossPaths(box(x + 20, y + 20, width - 40, height - 40)),
];

/** A blog home page: menu and title, a picture with text and a button, three cards, a footer. */
export function blogSketch(hand?: FixtureHand): Sketch {
  return {
    ...emptySketch(),
    strokes: draw(
      [
        hamburgerPaths(box(1120, 40, 60, 40)),
        linePaths({ x: 60, y: 60 }, { x: 460, y: 60 }),
        ...image(60, 140, 560, 360),
        zigzagPaths(box(680, 170, 520, 30)),
        rectanglePaths(box(680, 300, 220, 64)),
        ...[60, 460, 860].flatMap((x) => [
          rectanglePaths(box(x, 600, 360, 420)),
          ...image(x + 30, 630, 300, 200),
          zigzagPaths(box(x + 30, 880, 300, 30)),
        ]),
        rectanglePaths(box(40, 1500, 1200, 140)),
        linePaths({ x: 100, y: 1570 }, { x: 600, y: 1570 }),
      ],
      hand,
    ),
  };
}

/** Made with the keyboard palette only: a title, a picture, text and a button under each other. */
export function paletteSketch(): Sketch {
  return {
    ...emptySketch(),
    shapes: [
      { id: 'p1', kind: 'heading', x: 50, y: 50, width: 600, height: 40 },
      { id: 'p2', kind: 'image', x: 50, y: 130, width: 560, height: 360 },
      { id: 'p3', kind: 'text', x: 50, y: 530, width: 560, height: 120 },
      { id: 'p4', kind: 'button', x: 50, y: 690, width: 220, height: 64 },
    ],
  };
}

/** Two halves side by side: text on the left, a picture on the right, a centred title above. */
export function twoColumnSketch(hand?: FixtureHand): Sketch {
  return {
    ...emptySketch(),
    strokes: draw(
      [
        linePaths({ x: 440, y: 80 }, { x: 840, y: 80 }),
        zigzagPaths(box(60, 200, 520, 30)),
        ...image(700, 180, 520, 340),
      ],
      hand,
    ),
  };
}
