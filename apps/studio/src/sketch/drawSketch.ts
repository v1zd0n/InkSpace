import {
  outlineToPath,
  type PlacedShape,
  shapeParts,
  type Sketch,
  type Stroke,
  strokeOutline,
} from '@ssb/sketch';

/** Ink of the sketch: the warm ink of the studio, 17:1 on the white sheet. */
export const inkColour = '#2a1205';

/** What part of the sheet the canvas shows, and how. */
export interface SketchView {
  /** Screen pixels per sketch unit. */
  scale: number;
  /** How far the board is scrolled, in screen pixels. */
  scrollLeft: number;
  scrollTop: number;
  /** Device pixels per CSS pixel, for sharp lines on high-density screens. */
  pixelRatio: number;
  /** Tremor tolerance: steadier lines (see strokeOutline). */
  tremor: boolean;
  /**
   * Debug view of the grouping (A11): a colour for each stroke id. Strokes missing from the map
   * were dropped as noise and are drawn faintly.
   */
  strokeColours?: ReadonlyMap<string, string>;
}

/**
 * Colours of the groups in the debug view: different hues, each at least 3:1 on the white sheet
 * (WCAG 1.4.11). The grouping is also said in words in the summary.
 */
export const groupColours = [
  '#c0362c',
  '#1d6fb8',
  '#2e7d32',
  '#8e24aa',
  '#b25a00',
  '#00838f',
  '#6d4c41',
];
/** Strokes the cleanup dropped as noise. */
export const droppedColour = '#cdbfb4';

/** The debug colours: one per glyph, in the order the glyphs were drawn. */
export function colourByGlyph(
  glyphs: readonly { strokes: readonly { id: string }[] }[],
): Map<string, string> {
  const colours = new Map<string, string>();
  glyphs.forEach((glyph, index) => {
    for (const stroke of glyph.strokes)
      colours.set(stroke.id, groupColours[index % groupColours.length]!);
  });
  return colours;
}

/** The parts of the canvas API the drawing needs, so tests can pass a recorder. */
export interface DrawTarget {
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  clearRect(x: number, y: number, width: number, height: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  closePath(): void;
  ellipse(
    x: number,
    y: number,
    radiusX: number,
    radiusY: number,
    rotation: number,
    startAngle: number,
    endAngle: number,
  ): void;
  rect(x: number, y: number, width: number, height: number): void;
  stroke(): void;
  fill(path: Path2D): void;
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
}

/** Turns SVG path data into a Path2D; tests replace it (happy-dom has no Path2D). */
export type PathMaker = (data: string) => Path2D;
const makePath: PathMaker = (data) => new Path2D(data);

/** Line width of palette shapes in sketch units, about the width of a drawn line. */
const shapeLineWidth = 4;

function drawShape(target: DrawTarget, shape: PlacedShape) {
  for (const part of shapeParts(shape)) {
    target.beginPath();
    if (part.type === 'rect') {
      target.rect(part.box.x, part.box.y, part.box.width, part.box.height);
    } else if (part.type === 'ellipse') {
      const { x, y, width, height } = part.box;
      target.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
    } else {
      const [first, ...rest] = part.points;
      if (!first) continue;
      target.moveTo(first.x, first.y);
      for (const point of rest) target.lineTo(point.x, point.y);
      if (part.closed) target.closePath();
    }
    target.stroke();
  }
}

/**
 * Draws the sheet's strokes and shapes, plus the stroke being drawn right now, for the part of
 * the sheet the board shows. The canvas covers only the visible area, so it stays small at any
 * zoom; the view moves and scales the drawing into it.
 */
export function drawSketch(
  target: DrawTarget,
  sketch: Sketch,
  current: Stroke | null,
  view: SketchView,
  size: { width: number; height: number },
  path: PathMaker = makePath,
): void {
  const { scale, scrollLeft, scrollTop, pixelRatio } = view;
  target.setTransform(1, 0, 0, 1, 0, 0);
  target.clearRect(0, 0, size.width * pixelRatio, size.height * pixelRatio);
  target.setTransform(
    scale * pixelRatio,
    0,
    0,
    scale * pixelRatio,
    -scrollLeft * pixelRatio,
    -scrollTop * pixelRatio,
  );

  for (const stroke of current ? [...sketch.strokes, current] : sketch.strokes) {
    const data = outlineToPath(strokeOutline(stroke, { tremor: view.tremor }));
    if (!data) continue;
    target.fillStyle =
      view.strokeColours && stroke !== current
        ? (view.strokeColours.get(stroke.id) ?? droppedColour)
        : inkColour;
    target.fill(path(data));
  }

  target.strokeStyle = inkColour;
  target.lineWidth = shapeLineWidth;
  target.lineCap = 'round';
  target.lineJoin = 'round';
  for (const shape of sketch.shapes) drawShape(target, shape);
}

/** Where a pointer is on the sheet, in sketch units, from its place on the board's content. */
export function toSketchPoint(
  clientX: number,
  clientY: number,
  content: { left: number; top: number },
  scale: number,
): { x: number; y: number } {
  return { x: (clientX - content.left) / scale, y: (clientY - content.top) / scale };
}
