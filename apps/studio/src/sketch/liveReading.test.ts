import { registry } from '@ssb/blocks';
import { blogSketch, createRecognizer, emptySketch } from '@ssb/sketch';
import { describe, expect, it } from 'vitest';

import { drawnBox, liveReading, sureReading } from './liveReading';

const recognizer = createRecognizer();

describe('reading the drawing while it is drawn', () => {
  it('reads nothing on an empty sheet', () => {
    expect(liveReading(emptySketch(), { registry, recognizer })).toEqual([]);
    expect(drawnBox(emptySketch())).toBeNull();
  });

  it('reads the blocks of a drawn page, each with its place and how sure it is', () => {
    const readings = liveReading(blogSketch(), { registry, recognizer });
    const types = readings.map((reading) => reading.type);
    expect(types).toEqual(expect.arrayContaining(['navigation', 'image', 'button']));
    for (const reading of readings) {
      expect(reading.box.width).toBeGreaterThan(0);
      expect(reading.sure).toBe(reading.confidence >= sureReading);
    }
  });

  it('reads a ready-made shape as its block, for sure', () => {
    const sketch = {
      ...emptySketch(),
      shapes: [{ id: 'p', kind: 'image' as const, x: 100, y: 200, width: 400, height: 300 }],
    };
    expect(liveReading(sketch, { registry, recognizer })).toEqual([
      expect.objectContaining({
        type: 'image',
        sure: true,
        box: { x: 100, y: 200, width: 400, height: 300 },
      }),
    ]);
    expect(drawnBox(sketch)).toEqual({ x: 100, y: 200, width: 400, height: 300 });
  });
});
