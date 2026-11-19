import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { drawingOrder, lineArt, simplify } from './lineArt.js';

const svg = (body: string, width = 400, height = 300) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`,
    ),
  )
    .png()
    .toBuffer();

const pointsOf = (stroke: { points: string }) =>
  stroke.points.split(' ').map((pair) => pair.split(',').map(Number) as [number, number]);

describe('the sketch lines of a picture', () => {
  it('finds the outlines of shapes, on a 0–100 grid of the picture', async () => {
    const picture = await svg(
      '<rect width="100%" height="100%" fill="#fff"/><rect x="60" y="50" width="120" height="90" fill="#c2352b"/><circle cx="290" cy="190" r="60" fill="#1e5a46"/>',
    );
    const strokes = await lineArt(picture);
    expect(strokes.length).toBeGreaterThan(0);
    for (const stroke of strokes) {
      expect(stroke).toMatchObject({ brush: 'pencil', width: 0.6 });
      for (const [x, y] of pointsOf(stroke)) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(100);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(100);
      }
    }
    // Both shapes are drawn: lines on the left (the box) and on the right (the circle).
    const xs = strokes.flatMap((stroke) => pointsOf(stroke).map(([x]) => x));
    expect(Math.min(...xs)).toBeLessThan(30);
    expect(Math.max(...xs)).toBeGreaterThan(70);
  });

  it('draws the silhouette of a cut-out from its transparency', async () => {
    const cutout = await svg('<circle cx="150" cy="150" r="100" fill="#ffd45a"/>', 300, 300);
    const strokes = await lineArt(cutout);
    const points = strokes.flatMap(pointsOf);
    expect(points.length).toBeGreaterThan(8);
    // The outline lies on the circle: about a third of the box from its middle.
    for (const [x, y] of points) {
      expect(Math.abs(Math.hypot(x - 50, y - 50) - 33.3)).toBeLessThan(6);
    }
  });

  it('has nothing to draw on a plain picture, and keeps within the limits', async () => {
    expect(await lineArt(await svg('<rect width="100%" height="100%" fill="#f4efe6"/>'))).toEqual(
      [],
    );
    const busy = await svg(
      Array.from(
        { length: 60 },
        (_, index) =>
          `<circle cx="${(index * 37) % 400}" cy="${(index * 53) % 300}" r="${6 + (index % 5)}" fill="#222"/>`,
      ).join(''),
    );
    const strokes = await lineArt(busy, { maxStrokes: 12, maxPoints: 10 });
    expect(strokes.length).toBeLessThanOrEqual(12);
    for (const stroke of strokes) expect(pointsOf(stroke).length).toBeLessThanOrEqual(10);
  });
});

describe('simplifying and ordering lines', () => {
  it('keeps the corners of a line and drops the points along its straight parts', () => {
    const line = [
      ...Array.from({ length: 10 }, (_, x) => ({ x, y: 0 })),
      ...Array.from({ length: 10 }, (_, y) => ({ x: 9, y: y + 1 })),
    ];
    expect(simplify(line, 0.5)).toEqual([
      { x: 0, y: 0 },
      { x: 9, y: 0 },
      { x: 9, y: 10 },
    ]);
  });

  it('starts at the top left and goes on with the nearest line, turned to its nearer end', () => {
    const far = [
      { x: 90, y: 90 },
      { x: 80, y: 80 },
    ];
    const near = [
      { x: 1, y: 1 },
      { x: 10, y: 10 },
    ];
    const middle = [
      { x: 60, y: 60 },
      { x: 12, y: 12 },
    ];
    expect(drawingOrder([far, middle, near])).toEqual([
      near,
      [...middle].reverse(),
      [...far].reverse(),
    ]);
  });
});
