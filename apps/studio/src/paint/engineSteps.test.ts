import type { PaintOp } from '@ssb/paint';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installFakeCanvas } from '../test/fakeCanvas';
import { changedBox, pixelBox, unionBox } from './changedBox';
import { PaintEngine, type PaintOptions, type PaintStep } from './PaintEngine';

const options: PaintOptions = {
  tool: 'brush',
  brush: 'pen',
  line: 'straight',
  shape: 'rect',
  filled: true,
  paint: { color: '#d9412f', size: 4, opacity: 1 },
  symmetry: false,
  font: 'sans-serif',
};

let uninstall: () => void = () => undefined;
beforeEach(() => {
  uninstall = installFakeCanvas();
});
afterEach(() => uninstall());

function image(width: number, height: number, painted: [number, number][] = []): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (const [x, y] of painted) data[(y * width + x) * 4 + 3] = 255;
  return { data, width, height, colorSpace: 'srgb' } as ImageData;
}

describe('changedBox', () => {
  it('finds the box around the pixels that differ', () => {
    expect(changedBox(image(10, 10), image(10, 10))).toBeNull();
    expect(
      changedBox(
        image(10, 10),
        image(10, 10, [
          [2, 3],
          [7, 5],
        ]),
      ),
    ).toEqual({ x: 2, y: 3, width: 6, height: 3 });
    expect(changedBox(image(4, 4), image(6, 3))).toEqual({ x: 0, y: 0, width: 6, height: 4 });
  });

  it('joins boxes and makes them whole pixels inside the painting', () => {
    expect(unionBox(null, null)).toBeNull();
    const a = { x: 0, y: 0, width: 2, height: 2 };
    expect(unionBox(a, null)).toBe(a);
    expect(unionBox(a, { x: 5, y: 1, width: 1, height: 4 })).toEqual({
      x: 0,
      y: 0,
      width: 6,
      height: 5,
    });
    expect(pixelBox({ x: 1.5, y: 2.2, width: 3, height: 3 }, 2, 6, 6)).toEqual({
      x: 0,
      y: 0,
      width: 6,
      height: 6,
    });
    expect(pixelBox({ x: 20, y: 20, width: 3, height: 3 }, 0, 6, 6)).toBeNull();
  });
});

describe('a painting followed by a room', () => {
  function followed() {
    const engine = new PaintEngine(60, 40, 'transparent', options, {
      change: () => undefined,
      pick: () => undefined,
      askText: () => undefined,
      floating: () => undefined,
    });
    const steps: PaintStep[] = [];
    const live: { ops?: PaintOp[]; cursor?: unknown }[] = [];
    engine.listen({ step: (step) => steps.push(step), drawing: (update) => live.push(update) });
    return { engine, steps, live };
  }

  it('gives a stroke as its drawing instructions, and shows it while it is painted', () => {
    const { engine, steps, live } = followed();
    engine.press({ x: 5, y: 5 });
    engine.move({ x: 20, y: 10 });
    expect(live.some((update) => update.ops?.length)).toBe(true);
    expect(live).toContainEqual({ cursor: { x: 20, y: 10 } });
    engine.release({ x: 20, y: 10 });
    expect(steps).toHaveLength(1);
    expect(steps[0]?.kind).toBe('ops');
    const ops = steps[0]?.kind === 'ops' ? steps[0].ops : [];
    expect(ops.length).toBeGreaterThan(0);
    // The mirror is painted too, with the symmetry on.
    const opsOf = (step: PaintStep | undefined) => (step?.kind === 'ops' ? step.ops : []);
    engine.press({ x: 5, y: 5 });
    engine.release({ x: 5, y: 5 });
    engine.setOptions({ ...options, symmetry: true });
    engine.press({ x: 5, y: 5 });
    engine.release({ x: 5, y: 5 });
    expect(opsOf(steps[2])).toHaveLength(opsOf(steps[1]).length * 2);
  });

  it('gives the box of what changed otherwise: the bucket, undo, a piece moved', () => {
    const { engine, steps } = followed();
    engine.press({ x: 10, y: 10 });
    engine.release({ x: 10, y: 10 });
    engine.undo();
    expect(steps[1]).toMatchObject({ kind: 'box' });
    const box = steps[1]?.kind === 'box' ? steps[1].box : null;
    expect(box && box.x <= 10 && box.x + box.width >= 10).toBe(true);
    engine.redo();
    expect(steps[2]).toMatchObject({ kind: 'box' });

    engine.setOptions({ ...options, tool: 'fill' });
    engine.press({ x: 50, y: 30 });
    expect(steps.at(-1)).toMatchObject({ kind: 'box' });
    // Undo with nothing that changed the pixels (the fill undone, then redone) is still a box.
    engine.undo();
    expect(steps.at(-1)).toMatchObject({ kind: 'box' });
  });

  it('says when everything is taken away, and nothing for a new start', () => {
    const { engine, steps } = followed();
    engine.press({ x: 10, y: 10 });
    engine.release({ x: 10, y: 10 });
    engine.clear();
    expect(steps.at(-1)).toEqual({ kind: 'clear' });
    const count = steps.length;
    engine.load(null, [], 60, 40);
    expect(steps).toHaveLength(count);
    engine.listen(null);
    engine.press({ x: 1, y: 1 });
    engine.release({ x: 1, y: 1 });
    expect(steps).toHaveLength(count);
  });

  it('shows the others’ layers with its own, and keeps them in what goes on the site', () => {
    const { engine } = followed();
    const other = document.createElement('canvas');
    other.width = 60;
    other.height = 40;
    other.getContext('2d')!.fillRect(30, 20, 2, 2);
    expect(engine.bandPixels(0, 40).data[(20 * 60 + 30) * 4 + 3]).toBe(0);
    engine.setCompanions({ below: [other], above: [] });
    expect(engine.bandPixels(0, 40).data[(20 * 60 + 30) * 4 + 3]).toBe(255);
    // The picture of a box is this layer's alone.
    expect(engine.boxPicture({ x: 30, y: 20, width: 2, height: 2 }).width).toBe(2);
  });
});
