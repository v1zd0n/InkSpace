import { describe, expect, it } from 'vitest';

import { brushSegment, brushStyles, burstOps, eraserSegment, pressureSize } from './brushes.js';
import { clampSize, fitScale, nextPaintZoom } from './canvasSize.js';
import { colorFamily, hexToRgb, rgba, rgbToHex, seededRandom, voiceTint } from './color.js';
import { floodFill, pixelAt } from './fill.js';
import { pushSnapshot, redoSnapshot, startSnapshots, undoSnapshot } from './history.js';
import { moveCursor, regionOf } from './keyboard.js';
import { dominantColors } from './palette.js';
import { applyOps, mirrorOps, type PaintContext } from './render.js';
import { clampBox, dragBox, grabAt, handlesOf, placePasted } from './selection.js';
import { boxBetween, lineKinds, lineOps, shapeKinds, shapeOps, shapePoints } from './shapes.js';
import { summarize, textOps, textSize } from './summary.js';
import type { PaintOp, Pixels } from './types.js';

const paint = { color: '#ff5a5a', size: 10, opacity: 1 };
const a = { x: 10, y: 20 };
const b = { x: 110, y: 70 };

/** A blank painting of `width` × `height` (all transparent). */
const blank = (width: number, height: number): Pixels => ({
  data: new Uint8ClampedArray(width * height * 4),
  width,
  height,
});

function setPixel(pixels: Pixels, x: number, y: number, [r, g, bl, al]: number[]) {
  const offset = (y * pixels.width + x) * 4;
  pixels.data.set([r!, g!, bl!, al!], offset);
}

describe('colours', () => {
  it('reads and writes #rrggbb and #rgb', () => {
    expect(hexToRgb('#ff5a5a')).toEqual({ r: 255, g: 90, b: 90 });
    expect(hexToRgb('#0f0')).toEqual({ r: 0, g: 255, b: 0 });
    expect(hexToRgb('nonsense')).toEqual({ r: 0, g: 0, b: 0 });
    expect(rgbToHex({ r: 255, g: 90.4, b: -3 })).toBe('#ff5a00');
    expect(rgba('#2a2522', 0.5)).toBe('rgba(42, 37, 34, 0.5)');
    expect(rgba({ r: 1, g: 2, b: 3 }, 7)).toBe('rgba(1, 2, 3, 1)');
  });

  it('warms a voice with bass and cools it with treble', () => {
    const warm = voiceTint('#808080', { bass: 1, treble: 0 });
    const cool = voiceTint('#808080', { bass: 0, treble: 1 });
    expect(warm.r).toBeGreaterThan(cool.r);
    expect(cool.b).toBeGreaterThan(warm.b);
    expect(voiceTint('#808080', { bass: 0.5, treble: 0.5 })).toEqual({ r: 128, g: 128, b: 128 });
  });

  it('names the family of a colour for a description', () => {
    expect(colorFamily('#000000')).toBe('black');
    expect(colorFamily('#2a2522')).toBe('black');
    expect(colorFamily('#3d3d3d')).toBe('grey');
    expect(colorFamily('#ffffff')).toBe('white');
    expect(colorFamily('#808080')).toBe('grey');
    expect(colorFamily('#ff5a5a')).toBe('red');
    expect(colorFamily('#ff8b5a')).toBe('orange');
    expect(colorFamily('#ffd45a')).toBe('yellow');
    expect(colorFamily('#1e5a46')).toBe('green');
    expect(colorFamily('#2f5bc4')).toBe('blue');
    expect(colorFamily('#8a4ae0')).toBe('purple');
    expect(colorFamily('#ffb3c7')).toBe('pink');
    expect(colorFamily('#8a5a3a')).toBe('brown');
    expect(colorFamily('#20b2aa')).toBe('teal');
  });

  it('gives the same random numbers for the same seed', () => {
    const first = seededRandom(7);
    const second = seededRandom(7);
    const numbers = [first(), first(), first()];
    expect([second(), second(), second()]).toEqual(numbers);
    expect(numbers.every((value) => value >= 0 && value < 1)).toBe(true);
  });
});

describe('brushes', () => {
  it('has seven, each leaving paint between two points', () => {
    expect(brushStyles).toHaveLength(7);
    for (const style of brushStyles) {
      const ops = brushSegment(style, a, b, paint, seededRandom(1));
      expect(ops.length, style).toBeGreaterThan(0);
    }
  });

  it('draws the soft brush and the pen as lines of their own width', () => {
    const [brush] = brushSegment('brush', a, b, paint, seededRandom(1));
    expect(brush).toMatchObject({ kind: 'stroke', width: 10, cap: 'round', points: [a, b] });
    const [pen] = brushSegment('pen', a, b, { ...paint, opacity: 0.2 }, seededRandom(1));
    // A pen is always well inked, also at a low opacity.
    expect(pen).toMatchObject({ kind: 'stroke', width: 4.5, color: 'rgba(255, 90, 90, 0.82)' });
  });

  it('lets the marker darken where it overlaps and the neon glow', () => {
    expect(brushSegment('marker', a, b, paint, seededRandom(1))[0]).toMatchObject({
      composite: 'multiply',
      cap: 'square',
    });
    const neon = brushSegment('neon', a, b, paint, seededRandom(1));
    expect(neon).toHaveLength(3);
    expect(neon[0]).toHaveProperty('glow');
  });

  it('makes the calligraphy nib wide across 45° and thin along it', () => {
    const across = brushSegment(
      'calligraphy',
      { x: 0, y: 0 },
      { x: 10, y: -10 },
      paint,
      seededRandom(1),
    )[0];
    const along = brushSegment(
      'calligraphy',
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      paint,
      seededRandom(1),
    )[0];
    expect(across?.kind === 'stroke' && along?.kind === 'stroke').toBe(true);
    if (across?.kind === 'stroke' && along?.kind === 'stroke')
      expect(across.width).toBeGreaterThan(along.width * 3);
  });

  it('scatters the spray and the pencil grain around the stroke', () => {
    const spray = brushSegment('spray', a, b, paint, seededRandom(3));
    expect(spray).toHaveLength(8);
    expect(brushSegment('spray', a, b, { ...paint, size: 80 }, seededRandom(3))).toHaveLength(40);
    for (const op of spray) {
      expect(op.kind).toBe('dot');
      if (op.kind === 'dot') expect(Math.hypot(op.x - b.x, op.y - b.y)).toBeLessThanOrEqual(13);
    }
    const pencil = brushSegment('pencil', a, b, paint, seededRandom(3));
    expect(pencil.length).toBeGreaterThan(50);
  });

  it('takes the pen pressure into the size, and the eraser and the burst', () => {
    expect(pressureSize(10, 0.5)).toBe(10);
    expect(pressureSize(10, 1)).toBe(15);
    expect(pressureSize(10, 0)).toBe(5);
    expect(eraserSegment(a, b, 10)[0]).toMatchObject({ composite: 'destination-out', width: 20 });
    const burst = burstOps(a, paint, seededRandom(2));
    expect(burst).toHaveLength(60);
    expect(burst.every((op) => op.kind === 'dot' && Math.hypot(op.x - a.x, op.y - a.y) <= 50)).toBe(
      true,
    );
  });
});

describe('lines and shapes', () => {
  it('draws every kind of line from the first point to the second', () => {
    for (const kind of lineKinds) {
      const ops = lineOps(kind, a, b, paint);
      const first = ops[0];
      expect(first?.kind, kind).toBe('stroke');
      if (first?.kind === 'stroke') {
        expect(first.points[0], kind).toEqual(a);
        expect(first.points.at(-1)!.x, kind).toBeCloseTo(b.x, 3);
        expect(first.points.at(-1)!.y, kind).toBeCloseTo(b.y, 3);
      }
    }
    expect(lineOps('dashed', a, b, paint)[0]).toHaveProperty('dash');
    expect(lineOps('arrow', a, b, paint)).toHaveLength(2);
  });

  it('keeps every shape inside the box between the two points', () => {
    for (const kind of shapeKinds) {
      if (kind === 'arrow') continue;
      const points = shapePoints(kind, b, a);
      for (const point of points) {
        expect(point.x, kind).toBeGreaterThanOrEqual(a.x - 0.01);
        expect(point.x, kind).toBeLessThanOrEqual(b.x + 0.01);
        expect(point.y, kind).toBeGreaterThanOrEqual(a.y - 0.01);
        expect(point.y, kind).toBeLessThanOrEqual(b.y + 0.01);
      }
    }
    expect(shapePoints('rect', a, b)).toHaveLength(4);
    expect(shapePoints('star', a, b)).toHaveLength(10);
    expect(shapePoints('hexagon', a, b)).toHaveLength(6);
    expect(boxBetween(b, a)).toEqual({ x: 10, y: 20, width: 100, height: 50 });
  });

  it('points the arrow from the first point to the second', () => {
    const points = shapePoints('arrow', { x: 0, y: 50 }, { x: 100, y: 50 });
    const tip = points.reduce((far, point) => (point.x > far.x ? point : far));
    expect(tip.x).toBeCloseTo(100);
    expect(tip.y).toBeCloseTo(50);
  });

  it('outlines a shape, or fills it', () => {
    expect(shapeOps('circle', a, b, paint, false)[0]).toMatchObject({
      kind: 'stroke',
      closed: true,
      width: 4,
    });
    expect(shapeOps('heart', a, b, paint, true)[0]).toMatchObject({ kind: 'fill' });
  });
});

describe('the paint bucket', () => {
  it('fills the area joined to the point, and stops at a line', () => {
    const pixels = blank(10, 10);
    for (let y = 0; y < 10; y += 1) setPixel(pixels, 5, y, [0, 0, 0, 255]);
    const filled = floodFill(pixels, 2, 2, { r: 255, g: 0, b: 0 });
    expect(filled).toBe(50);
    expect(pixelAt(pixels, 0, 0)).toEqual({ r: 255, g: 0, b: 0, a: 255 });
    expect(pixelAt(pixels, 5, 5)).toEqual({ r: 0, g: 0, b: 0, a: 255 });
    expect(pixelAt(pixels, 8, 8)).toEqual({ r: 0, g: 0, b: 0, a: 0 });
  });

  it('fills under the soft edge of a line, so no seam shows', () => {
    const pixels = blank(6, 1);
    setPixel(pixels, 3, 0, [0, 0, 0, 128]);
    setPixel(pixels, 4, 0, [0, 0, 0, 255]);
    floodFill(pixels, 0, 0, { r: 255, g: 0, b: 0 });
    // The half-transparent pixel now has red under it: fully covered.
    expect(pixelAt(pixels, 3, 0)?.a).toBe(255);
    expect(pixelAt(pixels, 3, 0)?.r).toBeGreaterThan(100);
  });

  it('does nothing outside the painting or on the same colour', () => {
    const pixels = blank(4, 4);
    expect(floodFill(pixels, -1, 2, { r: 0, g: 0, b: 0 })).toBe(0);
    floodFill(pixels, 1, 1, { r: 9, g: 9, b: 9 });
    expect(floodFill(pixels, 1, 1, { r: 9, g: 9, b: 9 })).toBe(0);
    expect(pixelAt(pixels, 9, 9)).toBeUndefined();
  });
});

describe('lifted pieces', () => {
  const box = { x: 100, y: 100, width: 200, height: 100 };

  it('finds the handle or the piece under the pointer', () => {
    expect(handlesOf(box).se).toEqual({ x: 300, y: 200 });
    expect(grabAt(box, { x: 302, y: 198 }, 8)).toBe('se');
    expect(grabAt(box, { x: 200, y: 150 }, 8)).toBe('move');
    expect(grabAt(box, { x: 50, y: 50 }, 8)).toBeNull();
  });

  it('moves and resizes, never below the smallest size', () => {
    expect(dragBox(box, 'move', 10, -5)).toEqual({ x: 110, y: 95, width: 200, height: 100 });
    expect(dragBox(box, 'se', 20, 30)).toEqual({ x: 100, y: 100, width: 220, height: 130 });
    expect(dragBox(box, 'nw', 20, 30)).toEqual({ x: 120, y: 130, width: 180, height: 70 });
    expect(dragBox(box, 'w', 500, 0)).toEqual({ x: 292, y: 100, width: 8, height: 100 });
  });

  it('keeps a lifted area on the painting and fits a pasted picture', () => {
    expect(clampBox({ x: -10.5, y: 5.2, width: 50, height: 2000 }, 100, 100)).toEqual({
      x: 0,
      y: 5,
      width: 40,
      height: 95,
    });
    expect(placePasted({ width: 4000, height: 2000 }, { width: 1000, height: 1000 })).toEqual({
      x: 100,
      y: 300,
      width: 800,
      height: 400,
    });
    expect(placePasted({ width: 100, height: 50 }, { width: 1000, height: 1000 })).toMatchObject({
      width: 100,
    });
  });
});

describe('undo and redo', () => {
  it('goes back and forward through the snapshots', () => {
    let history = startSnapshots('a');
    history = pushSnapshot(history, 'b', () => 1, 100);
    history = pushSnapshot(history, 'c', () => 1, 100);
    history = undoSnapshot(history);
    expect(history.present).toBe('b');
    history = redoSnapshot(history);
    expect(history.present).toBe('c');
    history = undoSnapshot(undoSnapshot(history));
    expect(history.present).toBe('a');
    expect(undoSnapshot(history)).toBe(history);
    // A new change after undo drops what was undone.
    history = pushSnapshot(history, 'd', () => 1, 100);
    expect(history.future).toEqual([]);
    expect(redoSnapshot(history)).toBe(history);
  });

  it('keeps only as many steps back as fit in the budget, at least one', () => {
    let history = startSnapshots(0);
    for (let step = 1; step <= 10; step += 1) history = pushSnapshot(history, step, () => 10, 35);
    expect(history.past).toEqual([8, 9]);
    let big = startSnapshots(0);
    big = pushSnapshot(big, 1, () => 1000, 10);
    expect(big.past).toEqual([0]);
  });
});

describe('the main colours', () => {
  it('ranks the colours by how much they cover, skipping transparent pixels', () => {
    const pixels = blank(10, 10);
    for (let index = 0; index < 60; index += 1)
      setPixel(pixels, index % 10, Math.floor(index / 10), [255, 90, 90, 255]);
    for (let index = 60; index < 80; index += 1)
      setPixel(pixels, index % 10, Math.floor(index / 10), [30, 90, 70, 255]);
    expect(dominantColors(pixels, 3, { step: 1 })).toEqual(['#ff5a5a', '#1e5a46']);
  });

  it('merges near colours into the bigger one', () => {
    const pixels = blank(4, 1);
    setPixel(pixels, 0, 0, [200, 0, 0, 255]);
    setPixel(pixels, 1, 0, [200, 0, 0, 255]);
    setPixel(pixels, 2, 0, [210, 5, 0, 255]);
    setPixel(pixels, 3, 0, [0, 0, 200, 255]);
    expect(dominantColors(pixels, 5, { step: 1 })).toEqual(['#c80000', '#0000c8']);
  });
});

describe('drawing on a canvas', () => {
  function recorder() {
    const calls: string[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get(target, key: string) {
        if (key in target) return target[key];
        return (...args: unknown[]) => calls.push(`${key}(${args.join(',')})`);
      },
      set(target, key: string, value) {
        calls.push(`${key}=${String(value)}`);
        target[key] = value;
        return true;
      },
    }) as unknown as PaintContext;
    return { ctx, calls };
  }

  it('draws each kind of paint in its own saved state', () => {
    const { ctx, calls } = recorder();
    const ops: PaintOp[] = [
      { kind: 'stroke', points: [a, b], width: 3, color: 'red', cap: 'round', dash: [4, 2] },
      { kind: 'fill', points: [a, b, { x: 0, y: 0 }], color: 'blue', composite: 'multiply' },
      { kind: 'dot', x: 5, y: 6, radius: 2, color: 'green' },
      { kind: 'text', x: 1, y: 2, text: 'Здравей', size: 22, color: 'black', font: 'Manrope' },
    ];
    applyOps(ctx, ops);
    expect(calls.filter((call) => call === 'save()')).toHaveLength(4);
    expect(calls.filter((call) => call === 'restore()')).toHaveLength(4);
    expect(calls).toContain('setLineDash(4,2)');
    expect(calls).toContain('globalCompositeOperation=multiply');
    expect(calls).toContain('arc(5,6,2,0,6.283185307179586)');
    expect(calls).toContain('font=22px Manrope');
    expect(calls).toContain('fillText(Здравей,1,2)');
  });

  it('mirrors paint across the middle for the symmetry mode', () => {
    const [stroke, dot] = mirrorOps(
      [
        { kind: 'stroke', points: [a], width: 1, color: 'red', cap: 'round' },
        { kind: 'dot', x: 30, y: 4, radius: 1, color: 'red' },
      ],
      200,
    );
    expect(stroke).toMatchObject({ points: [{ x: 190, y: 20 }] });
    expect(dot).toMatchObject({ x: 170, y: 4 });
  });
});

describe('sizes, zoom and the keyboard cursor', () => {
  it('keeps sizes within the limits and fits a painting in the view', () => {
    expect(clampSize(10, 99999)).toEqual({ width: 64, height: 2400 });
    expect(fitScale({ width: 1064, height: 564 }, { width: 2000, height: 1000 })).toBe(0.5);
    expect(fitScale({ width: 3000, height: 3000 }, { width: 100, height: 100 })).toBe(1);
    expect(nextPaintZoom(1, 'in')).toBe(1.5);
    expect(nextPaintZoom(1, 'out')).toBe(0.75);
    expect(nextPaintZoom(4, 'in')).toBe(4);
  });

  it('moves the cursor with the arrow keys and keeps it on the painting', () => {
    const size = { width: 100, height: 100 };
    const none = { shiftKey: false, altKey: false };
    expect(moveCursor({ x: 50, y: 50 }, 'ArrowRight', none, size)).toEqual({ x: 60, y: 50 });
    expect(
      moveCursor({ x: 50, y: 50 }, 'ArrowUp', { shiftKey: true, altKey: false }, size),
    ).toEqual({ x: 50, y: 0 });
    expect(
      moveCursor({ x: 50, y: 50 }, 'ArrowLeft', { shiftKey: false, altKey: true }, size),
    ).toEqual({ x: 49, y: 50 });
    expect(moveCursor({ x: 95, y: 50 }, 'ArrowRight', none, size)).toEqual({ x: 100, y: 50 });
    expect(moveCursor({ x: 50, y: 50 }, 'Enter', none, size)).toBeNull();
    expect(regionOf({ x: 10, y: 90 }, size)).toEqual({ row: 'bottom', column: 'left' });
    expect(regionOf({ x: 100, y: 50 }, size)).toEqual({ row: 'middle', column: 'right' });
  });
});

describe('what is on the painting', () => {
  it('counts the actions and ranks the colours', () => {
    const summary = summarize([
      { tool: 'brush', style: 'pen', color: '#000000' },
      { tool: 'brush', style: 'spray', color: '#ff0000' },
      { tool: 'shape', kind: 'star', color: '#ff0000', filled: true },
      { tool: 'shape', kind: 'star', color: '#ff0000', filled: false },
      { tool: 'text', text: 'Добре дошли', color: '#000000' },
      { tool: 'erase' },
      { tool: 'picture' },
    ]);
    expect(summary).toMatchObject({
      strokes: 2,
      shapes: { star: 2 },
      texts: ['Добре дошли'],
      erased: 1,
      pictures: 1,
    });
    expect(summary.colors).toEqual(['#ff0000', '#000000']);
  });

  it('writes text a little larger than the tool size, and nothing for empty text', () => {
    expect(textSize(10)).toBe(40);
    expect(textSize(2)).toBe(16);
    expect(textOps(a, '  ', paint, 'Manrope')).toEqual([]);
    expect(textOps(a, ' Здравей ', paint, 'Manrope')[0]).toMatchObject({
      text: 'Здравей',
      size: 40,
    });
  });
});
