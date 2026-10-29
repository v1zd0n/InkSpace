import { describe, expect, it } from 'vitest';

import {
  canvasToGrid,
  type Drawing,
  drawingBounds,
  drawingBrush,
  drawingOps,
  drawingPen,
  gridToCanvas,
  hitDrawing,
  lineLength,
  lineStart,
  minDrawingSide,
  moveDrawing,
  parsePoints,
  placeBox,
  recolorDrawing,
  restyleDrawing,
  rotateDrawing,
  scaleDrawing,
  strokeLine,
  strokeWidth,
} from './drawings.js';

/** A small rocket: a filled body and a window. */
const rocket: Drawing = {
  id: 'rocket-1',
  name: 'Ракета',
  style: { kind: 'illustration' },
  box: { x: 100, y: 200, width: 200, height: 200 },
  rotation: 0,
  strokes: [
    {
      points: parsePoints('50,5 70,40 70,80 30,80 30,40'),
      brush: 'pen',
      color: '#2a2522',
      width: 2,
      fill: '#ff5a5a',
      closed: true,
    },
    {
      points: parsePoints('45,45 55,45 55,55 45,55'),
      brush: 'pen',
      color: '#2a2522',
      width: 1,
      closed: true,
    },
  ],
};

describe('parsePoints', () => {
  it('reads pairs of the grid, keeps them on it and leaves out what is no number', () => {
    expect(parsePoints(' 12,40  15,38\n120,-5 x,3 7 ')).toEqual([
      { x: 12, y: 40 },
      { x: 15, y: 38 },
      { x: 100, y: 0 },
    ]);
  });
});

describe('drawingBrush', () => {
  it('keeps the brushes of the paint mode and makes anything else the pen', () => {
    expect(drawingBrush('pencil')).toBe('pencil');
    expect(drawingBrush('crayon')).toBe('pen');
  });
});

describe('grid and painting', () => {
  it('puts the grid in the box and back', () => {
    expect(gridToCanvas(rocket, { x: 50, y: 50 })).toEqual({ x: 200, y: 300 });
    expect(canvasToGrid(rocket, { x: 100, y: 400 })).toEqual({ x: 0, y: 100 });
  });

  it('turns around the middle of the box, and back again', () => {
    const turned = rotateDrawing(rocket, 90);
    const corner = gridToCanvas(turned, { x: 0, y: 0 });
    expect(corner.x).toBeCloseTo(300);
    expect(corner.y).toBeCloseTo(200);
    const back = canvasToGrid(turned, corner);
    expect(back.x).toBeCloseTo(0);
    expect(back.y).toBeCloseTo(0);
  });

  it('rounds the corners of a line and closes a closed one', () => {
    const line = strokeLine(rocket, rocket.strokes[0]!);
    expect(line.length).toBeGreaterThan(5);
    expect(line[0]).toEqual(gridToCanvas(rocket, { x: 50, y: 5 }));
    expect(line[line.length - 1]).toEqual(line[0]);
  });

  it('gives a width from grid units, never thinner than a hair', () => {
    expect(strokeWidth(rocket, rocket.strokes[0]!)).toBe(4);
    expect(strokeWidth(scaleDrawing(rocket, 0.01), rocket.strokes[1]!)).toBe(0.75);
  });
});

describe('lines', () => {
  const line = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ];

  it('measures a line and cuts its first part', () => {
    expect(lineLength(line)).toBe(20);
    expect(lineStart(line, 0.75)).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 5 },
    ]);
    expect(lineStart(line, 1)).toEqual(line);
  });
});

describe('drawingOps', () => {
  it('draws every stroke, fills first and the same way every time', () => {
    const ops = drawingOps(rocket);
    expect(ops[0]).toMatchObject({ kind: 'fill', color: 'rgba(255, 90, 90, 1)' });
    expect(ops.slice(1).every((op) => op.kind === 'stroke')).toBe(true);
    expect(drawingOps(rocket)).toEqual(ops);
  });

  it('draws part of a stroke while it is drawn, its fill only once it is done', () => {
    const half = drawingOps(rocket, 0.5);
    expect(half.some((op) => op.kind === 'fill')).toBe(false);
    expect(half.length).toBeGreaterThan(0);
    expect(half.length).toBeLessThan(drawingOps(rocket, 1).length);
    expect(drawingOps(rocket, 0)).toEqual([]);
  });

  it('puts the pen at the end of what is drawn', () => {
    expect(drawingPen(rocket, 0)).toBeNull();
    expect(drawingPen(rocket, 1)).toEqual(gridToCanvas(rocket, { x: 50, y: 5 }));
    const pen = drawingPen(rocket, 0.5)!;
    expect(pen).not.toEqual(gridToCanvas(rocket, { x: 50, y: 5 }));
  });
});

describe('changing a drawing', () => {
  it('moves and keeps the rest', () => {
    const moved = moveDrawing(rocket, -40, 10);
    expect(moved.box).toEqual({ x: 60, y: 210, width: 200, height: 200 });
    expect(moved.strokes).toBe(rocket.strokes);
  });

  it('sizes around its middle, never below the smallest side', () => {
    expect(scaleDrawing(rocket, 1.5).box).toEqual({ x: 50, y: 150, width: 300, height: 300 });
    expect(scaleDrawing(rocket, 0).box.width).toBe(minDrawingSide);
  });

  it('turns and keeps the angle between 0 and 360', () => {
    expect(rotateDrawing(rocket, -30).rotation).toBe(330);
    expect(rotateDrawing(rotateDrawing(rocket, 300), 90).rotation).toBe(30);
  });

  it('recolours lines and gives fills a light tint of the colour', () => {
    const blue = recolorDrawing(rocket, '#0000ff');
    expect(blue.strokes.map((stroke) => stroke.color)).toEqual(['#0000ff', '#0000ff']);
    expect(blue.strokes[0]!.fill).toBe('#8c8cff');
    expect(blue.strokes[1]!.fill).toBeUndefined();
  });

  it('draws the same strokes in another style', () => {
    const outline = restyleDrawing(rocket, { kind: 'outline' });
    expect(outline.strokes.every((stroke) => stroke.brush === 'pen' && !stroke.fill)).toBe(true);
    const sketch = restyleDrawing(rocket, { kind: 'sketch' });
    expect(sketch.strokes.every((stroke) => stroke.brush === 'pencil')).toBe(true);
    const custom = restyleDrawing(rocket, { kind: 'custom', description: 'пастели' });
    expect(custom.strokes).toBe(rocket.strokes);
    expect(custom.style.description).toBe('пастели');
  });
});

describe('finding and placing drawings', () => {
  it('finds the topmost drawing under a point, also when turned', () => {
    const other = { ...moveDrawing(rocket, 100, 0), id: 'other' };
    expect(hitDrawing([rocket, other], { x: 250, y: 300 })?.id).toBe('other');
    expect(hitDrawing([rocket, other], { x: 120, y: 300 })?.id).toBe('rocket-1');
    expect(hitDrawing([rocket], { x: 50, y: 50 })).toBeNull();
    const turned = rotateDrawing(rocket, 45);
    expect(hitDrawing([turned], { x: 105, y: 205 })).toBeNull();
  });

  it('gives the box of a turned drawing', () => {
    expect(drawingBounds(rocket)).toEqual(rocket.box);
    const bounds = drawingBounds(rotateDrawing(rocket, 45));
    expect(bounds.width).toBeCloseTo(200 * Math.SQRT2);
  });

  it('places a new drawing where it is asked, a margin from the edges', () => {
    const size = { width: 1000, height: 600 };
    expect(placeBox('center', size)).toEqual({ x: 395, y: 195, width: 210, height: 210 });
    expect(placeBox('top-left', size)).toEqual({ x: 36, y: 36, width: 210, height: 210 });
    expect(placeBox('bottom-right', size, 0.5)).toEqual({
      x: 664,
      y: 264,
      width: 300,
      height: 300,
    });
    const view = { x: 0, y: 1000, width: 1000, height: 600 };
    expect(placeBox('top', { width: 1000, height: 3000 }, 0.35, view).y).toBe(1036);
  });
});
