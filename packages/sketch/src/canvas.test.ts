import { describe, expect, it } from 'vitest';

import {
  averagePoints,
  boundsOf,
  boxContainsPoint,
  clampZoom,
  commit,
  distanceToSegment,
  emptySketch,
  eraseAt,
  fitBox,
  historyLimit,
  minShapeSize,
  moveShape,
  nextZoom,
  outlineToPath,
  overlapArea,
  placeShape,
  redo,
  regionOf,
  resizeShape,
  shapeKinds,
  shapeParts,
  type Sketch,
  sketchSchema,
  sketchSummary,
  startHistory,
  type Stroke,
  strokeHit,
  strokeLength,
  strokeOutline,
  undo,
  unionBox,
  viewScale,
} from './index.js';

/** A straight stroke from (x1, y1) to (x2, y2) with `count` points, 10 ms apart. */
function line(id: string, x1: number, y1: number, x2: number, y2: number, count = 5): Stroke {
  return {
    id,
    pointer: 'mouse',
    points: Array.from({ length: count }, (_, i) => {
      const share = count === 1 ? 0 : i / (count - 1);
      return [x1 + (x2 - x1) * share, y1 + (y2 - y1) * share, 1_000 + i * 10, 0.5] as const;
    }),
  };
}

describe('geometry', () => {
  it('measures the distance to a segment, also past its ends', () => {
    expect(distanceToSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(3);
    expect(distanceToSegment({ x: -3, y: 4 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
    expect(distanceToSegment({ x: 2, y: 2 }, { x: 1, y: 1 }, { x: 1, y: 1 })).toBeCloseTo(
      Math.SQRT2,
    );
  });

  it('finds bounds, unions, overlaps and points inside boxes', () => {
    expect(
      boundsOf([
        { x: 3, y: 9 },
        { x: -1, y: 4 },
      ]),
    ).toEqual({ x: -1, y: 4, width: 4, height: 5 });
    expect(boundsOf([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
    const a = { x: 0, y: 0, width: 10, height: 10 };
    const b = { x: 5, y: 5, width: 10, height: 10 };
    expect(unionBox(a, b)).toEqual({ x: 0, y: 0, width: 15, height: 15 });
    expect(overlapArea(a, b)).toBe(25);
    expect(overlapArea(a, { x: 20, y: 0, width: 5, height: 5 })).toBe(0);
    expect(boxContainsPoint(a, { x: 12, y: 5 })).toBe(false);
    expect(boxContainsPoint(a, { x: 12, y: 5 }, 2)).toBe(true);
  });
});

describe('strokes and the eraser', () => {
  it('measures a stroke and knows when a point touches it', () => {
    const stroke = line('a', 0, 0, 100, 0);
    expect(strokeLength(stroke)).toBe(100);
    expect(strokeHit(stroke, { x: 50, y: 4 }, 5)).toBe(true);
    expect(strokeHit(stroke, { x: 50, y: 8 }, 5)).toBe(false);
    expect(strokeHit(line('dot', 10, 10, 10, 10, 1), { x: 12, y: 10 }, 3)).toBe(true);
  });

  it('erases only the strokes and shapes it touches, and changes nothing elsewhere', () => {
    const sketch: Sketch = {
      ...emptySketch(),
      strokes: [line('a', 0, 0, 100, 0), line('b', 0, 200, 100, 200)],
      shapes: [{ id: 's', kind: 'button', x: 300, y: 300, width: 100, height: 40 }],
    };
    expect(eraseAt(sketch, { x: 50, y: 2 }, 6).strokes.map((stroke) => stroke.id)).toEqual(['b']);
    expect(eraseAt(sketch, { x: 350, y: 320 }, 6).shapes).toEqual([]);
    expect(eraseAt(sketch, { x: 600, y: 600 }, 6)).toBe(sketch);
  });
});

describe('stroke rendering', () => {
  it('draws an outline polygon around the stroke, smoother with tremor tolerance', () => {
    const shaky: Stroke = {
      id: 'shaky',
      pointer: 'mouse',
      points: Array.from(
        { length: 30 },
        (_, i) => [i * 10, i % 2 === 0 ? 0 : 8, i * 16, 0.5] as const,
      ),
    };
    const plain = strokeOutline(shaky);
    const steady = strokeOutline(shaky, { tremor: true });
    expect(plain.length).toBeGreaterThan(4);
    const height = (outline: number[][]) => {
      const ys = outline.map(([, y]) => y!);
      return Math.max(...ys) - Math.min(...ys);
    };
    expect(height(steady)).toBeLessThan(height(plain));
  });

  it('averages points with their neighbours but keeps both ends', () => {
    const zigzag = [0, 8, 0, 8, 0].map((y, i) => [i * 10, y, i, 0.5] as const);
    const averaged = averagePoints(zigzag, 1);
    expect(averaged[0]).toEqual(zigzag[0]);
    expect(averaged[4]).toEqual(zigzag[4]);
    expect(averaged[2]).toEqual([20, 16 / 3, 2, 0.5]);
    expect(averagePoints(zigzag, 0)).toEqual(zigzag);
  });

  it('writes SVG path data with smooth curves, and nothing for too few points', () => {
    expect(
      outlineToPath([
        [0, 0],
        [10, 0],
        [10, 10],
      ]),
    ).toBe('M0 0 Q0 0 5 0 Q10 0 10 5 Q10 10 5 5 Z');
    expect(outlineToPath([[1, 1]])).toBe('');
  });
});

describe('shape palette', () => {
  it('places a new shape under everything drawn so far', () => {
    const first = placeShape(emptySketch(), 'heading', 's1');
    expect(first).toMatchObject({
      id: 's1',
      kind: 'heading',
      x: 50,
      y: 50,
      width: 600,
      height: 40,
    });
    const sketch: Sketch = {
      ...emptySketch(),
      shapes: [first],
      strokes: [line('a', 0, 300, 50, 300)],
    };
    expect(placeShape(sketch, 'button', 's2')).toMatchObject({ x: 50, y: 340 });
  });

  it('keeps shapes inside the sheet and never smaller than the minimum', () => {
    const sketch = emptySketch();
    expect(fitBox({ x: -20, y: 1790, width: 2, height: 100 }, sketch)).toEqual({
      x: 0,
      y: 1700,
      width: minShapeSize,
      height: 100,
    });
    const shape = { id: 's', kind: 'box' as const, x: 1000, y: 10, width: 200, height: 100 };
    expect(moveShape(shape, 500, -50, sketch)).toMatchObject({ x: 1080, y: 0 });
    expect(resizeShape(shape, 500, -500, sketch)).toMatchObject({
      width: 280,
      height: minShapeSize,
    });
  });

  it('draws every kind of shape as its legend symbol', () => {
    const parts = (kind: (typeof shapeKinds)[number], width = 400, height = 200) =>
      shapeParts({ id: 's', kind, x: 0, y: 0, width, height });
    expect(parts('box').map((part) => part.type)).toEqual(['rect']);
    expect(parts('image').map((part) => part.type)).toEqual(['rect', 'line', 'line']);
    expect(parts('video')[1]).toMatchObject({ type: 'line', closed: true });
    expect(parts('circle').map((part) => part.type)).toEqual(['ellipse']);
    expect(parts('menu')).toHaveLength(3);
    expect(parts('text', 400, 120)).toHaveLength(3);
    expect(parts('heading', 400, 40)).toHaveLength(1);
    for (const kind of shapeKinds) expect(parts(kind).length).toBeGreaterThan(0);
  });
});

describe('history', () => {
  const a = emptySketch();
  const b = { ...a, strokes: [line('1', 0, 0, 10, 0)] };
  const c = { ...b, strokes: [...b.strokes, line('2', 0, 10, 10, 10)] };

  it('undoes and redoes, and a new change drops the redo steps', () => {
    let history = commit(commit(startHistory(a), b), c);
    history = undo(history);
    expect(history.present).toBe(b);
    history = redo(history);
    expect(history.present).toBe(c);
    history = commit(undo(undo(history)), c);
    expect(history.future).toEqual([]);
    expect(undo(startHistory(a))).toEqual(startHistory(a));
    expect(redo(startHistory(a))).toEqual(startHistory(a));
  });

  it('keeps changes of one group as one step, and at most the limit of steps', () => {
    let history = commit(startHistory(a), b, 'move-s');
    history = commit(history, c, 'move-s');
    expect(history.past).toEqual([a]);
    expect(commit(history, c)).toBe(history);

    let long = startHistory(a);
    for (let i = 0; i < historyLimit + 20; i++) long = commit(long, { ...a, width: 1000 + i });
    expect(long.past).toHaveLength(historyLimit);
  });
});

describe('zoom', () => {
  it('steps in and out between fixed levels and stays inside them', () => {
    expect(nextZoom(1, 'in')).toBe(1.25);
    expect(nextZoom(1, 'out')).toBe(0.75);
    expect(nextZoom(1.1, 'in')).toBe(1.25);
    expect(nextZoom(4, 'in')).toBe(4);
    expect(nextZoom(0.5, 'out')).toBe(0.5);
    expect(clampZoom(9)).toBe(4);
    expect(viewScale(640, 1280, 2)).toBe(1);
    expect(viewScale(0, 1280, 1)).toBeGreaterThan(0);
  });
});

describe('sketchSummary', () => {
  it('lists shapes in reading order with where each one is', () => {
    const sketch: Sketch = {
      ...emptySketch(),
      strokes: [line('a', 0, 0, 100, 0)],
      shapes: [
        { id: 'b', kind: 'button', x: 900, y: 900, width: 200, height: 60 },
        { id: 'h', kind: 'heading', x: 40, y: 20, width: 300, height: 40 },
      ],
    };
    const summary = sketchSummary(sketch);
    expect(summary.strokes).toBe(1);
    expect(summary.shapes.map(({ kind, row, column }) => `${kind} ${row} ${column}`)).toEqual([
      'heading top left',
      'button bottom right',
    ]);
    expect(regionOf({ x: 600, y: 450, width: 80, height: 100 }, 1280, 0, 1000)).toEqual({
      row: 'middle',
      column: 'centre',
    });
    expect(sketchSummary(emptySketch())).toEqual({ strokes: 0, shapes: [] });
  });
});

describe('sketchSchema', () => {
  it('accepts sketches and refuses broken ones', () => {
    const sketch: Sketch = {
      ...emptySketch(),
      strokes: [line('a', 0, 0, 10, 0)],
      shapes: [{ id: 's', kind: 'image', x: 0, y: 0, width: 100, height: 80 }],
    };
    expect(sketchSchema.safeParse(sketch).success).toBe(true);
    expect(
      sketchSchema.safeParse({ ...sketch, shapes: [{ ...sketch.shapes[0], kind: 'cat' }] }).success,
    ).toBe(false);
    expect(
      sketchSchema.safeParse({
        ...sketch,
        strokes: [{ id: 'x', pointer: 'pen', points: [[0, 0, 0, 2]] }],
      }).success,
    ).toBe(false);
    expect(sketchSchema.safeParse({ strokes: [] }).success).toBe(false);
  });
});
