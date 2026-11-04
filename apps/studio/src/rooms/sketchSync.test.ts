import type { PlacedShape, Sketch, Stroke } from '@ssb/sketch';
import { describe, expect, it } from 'vitest';

import {
  fitStroke,
  maxSentPoints,
  mergeSketch,
  minePart,
  sameDrawing,
  sketchSteps,
  withoutIds,
  withPart,
} from './sketchSync';

const stroke = (id: string, start: number, points = 2): Stroke => ({
  id,
  pointer: 'mouse',
  points: Array.from({ length: points }, (_value, index) => [index, index, start + index, 0.5]),
});
const shape = (id: string, x = 0): PlacedShape => ({
  id,
  kind: 'box',
  x,
  y: 0,
  width: 10,
  height: 10,
});
const sketch = (strokes: Stroke[] = [], shapes: PlacedShape[] = []): Sketch => ({
  width: 1280,
  height: 1800,
  strokes,
  shapes,
});

describe('sketchSteps', () => {
  it('says what was taken away, drawn and placed', () => {
    const kept = stroke('s1', 1);
    const box = shape('b1');
    const before = sketch([kept, stroke('s2', 2)], [box, shape('b2')]);
    const after = sketch([kept, stroke('s3', 3)], [{ ...box, x: 40 }, shape('b3')]);
    expect(sketchSteps(before, after)).toEqual([
      { kind: 'sketch-remove', ids: ['s2', 'b2'] },
      { kind: 'sketch-add', strokes: [stroke('s3', 3)] },
      { kind: 'sketch-shapes', shapes: [{ ...box, x: 40 }, shape('b3')] },
    ]);
    expect(sketchSteps(after, after)).toEqual([]);
  });

  it('sends many strokes in steps small enough for a message', () => {
    const many = Array.from({ length: 450 }, (_value, index) => stroke(`s${index}`, index));
    const steps = sketchSteps(sketch(), sketch(many));
    expect(steps.map((step) => (step.kind === 'sketch-add' ? step.strokes.length : 0))).toEqual([
      200, 200, 50,
    ]);
    const long = Array.from({ length: 3 }, (_value, index) => stroke(`l${index}`, index, 3000));
    for (const step of sketchSteps(sketch(), sketch(long))) {
      expect(JSON.stringify(step).length).toBeLessThan(200_000);
    }
  });
});

describe('fitStroke', () => {
  it('keeps a usual stroke, and thins a very long one keeping its end', () => {
    const usual = stroke('s', 0, 10);
    expect(fitStroke(usual)).toBe(usual);
    const long = stroke('l', 0, 9001);
    const fitted = fitStroke(long);
    expect(fitted.points.length).toBeLessThanOrEqual(maxSentPoints);
    expect(fitted.points.at(-1)).toBe(long.points.at(-1));
    expect(fitted.points[0]).toBe(long.points[0]);
  });
});

describe('the sketch of a room', () => {
  it('shows mine with the others’ in the order drawn, and gives back only mine', () => {
    const mine = sketch([stroke('m1', 10)], [shape('mb')]);
    const merged = mergeSketch(mine, { strokes: [stroke('o1', 5)], shapes: [shape('ob')] });
    expect(merged.strokes.map((item) => item.id)).toEqual(['o1', 'm1']);
    expect(merged.shapes.map((item) => item.id)).toEqual(['mb', 'ob']);
    expect(mergeSketch(mine, { strokes: [], shapes: [] })).toBe(mine);

    const back = minePart(merged, new Set(['o1', 'ob']));
    expect(sameDrawing(back, mine)).toBe(true);
    expect(sameDrawing(back, sketch([stroke('m1', 10)], [shape('mb')]))).toBe(false);
  });

  it('takes some strokes and shapes away, and brings them back without twins', () => {
    const start = sketch([stroke('a', 1), stroke('b', 2)], [shape('c')]);
    const less = withoutIds(start, new Set(['a', 'c']));
    expect(less.strokes.map((item) => item.id)).toEqual(['b']);
    expect(less.shapes).toEqual([]);
    const more = withPart(less, { strokes: start.strokes, shapes: start.shapes });
    expect(more.strokes.map((item) => item.id)).toEqual(['b', 'a']);
    expect(more.shapes.map((item) => item.id)).toEqual(['c']);
  });
});
