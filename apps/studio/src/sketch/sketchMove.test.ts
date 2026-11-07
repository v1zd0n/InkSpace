import type { Sketch, Stroke } from '@ssb/sketch';
import { describe, expect, it } from 'vitest';

import { moveStroke, strokeAt } from './sketchMove';

const line = (id: string, y: number): Stroke => ({
  id,
  pointer: 'mouse',
  points: [
    [0, y, 10, 0.5],
    [100, y, 20, 0.5],
  ],
});

const sketch = {
  width: 1280,
  height: 1800,
  strokes: [line('a', 50), line('b', 52), line('c', 300)],
  shapes: [],
} as unknown as Sketch;

describe('moving a line of the sketch', () => {
  it('takes hold of the line at a point, the one on top where two are close', () => {
    expect(strokeAt(sketch, { x: 40, y: 51 }, 6)?.id).toBe('b');
    expect(strokeAt(sketch, { x: 40, y: 298 }, 6)?.id).toBe('c');
    expect(strokeAt(sketch, { x: 40, y: 150 }, 6)).toBeNull();
  });

  it('moves the line from where it was taken, keeping the time and pressure of its points', () => {
    const from = sketch.strokes[2]!;
    const once = moveStroke(sketch, from, 10, -20);
    // Dragging on: still measured from where it was taken, so it never drifts.
    const twice = moveStroke(once, from, 30, 5);
    expect(twice.strokes[2]!.points).toEqual([
      [30, 305, 10, 0.5],
      [130, 305, 20, 0.5],
    ]);
    expect(twice.strokes[0]).toBe(sketch.strokes[0]);
    expect(twice.shapes).toBe(sketch.shapes);
  });
});
